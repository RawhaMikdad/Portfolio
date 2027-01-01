// Page behaviour: game panels, progress trail, smooth scroll, 3D start-up.
import { pickQuality, STOPS } from './config.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const page = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let world = null;

// ---- Games: the text panel of each chapter shows what its game says (js/games.js) ----
const panels = Object.fromEntries($$('[data-game]').map((el) => [el.dataset.game, el]));
function say(name, { text, code, picks, off = [], on, button, range, done }) {
  const el = panels[name];
  if (!el) return;
  el.classList.toggle('won', !!done);
  el.querySelector('.task em').textContent = done ? 'Solved' : 'Your turn';
  const line = el.querySelector('.say');
  if (line.textContent !== text) line.textContent = text;
  const pre = el.querySelector('code');
  if (pre && code !== undefined) { pre.textContent = code; pre.hidden = !code; }
  const row = el.querySelector('.picks');
  if (row && picks) {
    if (row.dataset.now !== picks.join()) {
      row.dataset.now = picks.join();
      row.classList.toggle('three', picks.length === 3);
      row.replaceChildren(...picks.map((p) => {
        const b = document.createElement('button');
        b.textContent = p;
        b.addEventListener('click', () => world?.pick(name, p));
        return b;
      }));
    }
    [...row.children].forEach((b) => {
      b.setAttribute('aria-disabled', off.includes(b.textContent));
      if (on) b.setAttribute('aria-pressed', b.textContent === on);
    });
    row.hidden = !picks.length;
  }
  const act = el.querySelector('.play');
  act.hidden = !button;
  if (button && act.textContent !== button) act.textContent = button;
  const input = el.querySelector('input');
  if (input && range !== undefined) {
    input.value = range * 100;
    input.style.setProperty('--v', `${range * 100}%`);
  }
}
$$('[data-act]').forEach((b) => b.addEventListener('click', () => world?.act(b.dataset.act)));
$$('[data-range]').forEach((r) => r.addEventListener('input', () => world?.act(r.dataset.range, r.value / 100)));

Object.values(panels).forEach((el) => ['click', 'input'].forEach((e) => el.addEventListener(e, () => el.classList.add('played'))));

// ---- WhatsApp button: the number is kept out of the page text, so simple address collectors do not find it ----
const CHAT = 'zp7ghhl';
$$('[data-chat]').forEach((b) => {
  b.hidden = false;
  b.addEventListener('click', () => open('https://wa.me/' + parseInt([...CHAT].reverse().join(''), 36), '_blank', 'noopener'));
});

// ---- Progress trail ----
const trail = $$('.trail a');
function arrive(name) {
  if (page.classList.contains('static')) return;
  // The key numbers of a chapter count up the first time you reach it.
  const section = document.getElementById(name);
  if (!section.classList.contains('here')) {
    section.classList.add('here');
    section.querySelectorAll('.facts li').forEach(countUp);
  }
  trail.forEach((a) => (a.hash === `#${name}` ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
}

// The trail steps aside once the reader leaves the journey.
new IntersectionObserver(([e]) => page.classList.toggle('past', e.boundingClientRect.top < innerHeight))
  .observe($('#record'));

// Without 3D, each section still takes its own sky colour.
STOPS.forEach((s) => $(`[data-stop="${s.name}"]`).style.setProperty('--sky', s.sky));

// ---- Project cards: the drawings play when seen and on hover; buttons filter by category ----
const pics = new IntersectionObserver((list) => list.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('seen'); pics.unobserve(e.target); }
}), { threshold: 0.6 });
const cards = $$('.projects article');
cards.forEach((card) => {
  const pic = card.querySelector('.pic');
  pics.observe(pic);
  card.addEventListener('pointerenter', (e) => {
    if (still || e.pointerType !== 'mouse') return;
    pic.classList.remove('seen');
    pic.getBoundingClientRect(); // restart from the first frame
    pic.classList.add('seen');
  });
});
const filters = $$('[data-filter]');
filters.forEach((b) => b.addEventListener('click', () => {
  filters.forEach((f) => f.setAttribute('aria-pressed', f === b));
  cards.forEach((card) => {
    card.hidden = b.dataset.filter !== 'all' && !card.dataset.kind.split(' ').includes(b.dataset.filter);
    card.classList.remove('enter');
    card.getBoundingClientRect();
    card.classList.add('enter');
  });
}));

// ---- Results: numbers count up and drawings appear when seen; cards tilt a little towards the pointer ----
function countUp(card) {
  const el = card.querySelector('.big');
  if (!el) return;
  const text = el.dataset.text ??= el.textContent;
  const m = text.match(/^(.*?)(\d+(?:\.\d+)?)(\D*)$/);
  if (still || !m) return;
  const from = +(el.dataset.from || 0);
  const digits = (m[2].split('.')[1] || '').length;
  const t0 = performance.now();
  const id = el.dataset.run = `${t0}`;
  const step = (t) => {
    if (el.dataset.run !== id) return;
    const p = Math.min(1, Math.max(0, (t - t0) / 1100));
    el.textContent = p < 1 ? m[1] + (from + (m[2] - from) * (1 - (1 - p) ** 3)).toFixed(digits) + m[3] : text;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function show(card) {
  card.classList.remove('seen');
  card.getBoundingClientRect();
  card.classList.add('seen');
  countUp(card);
}
const facts = new IntersectionObserver((list) => list.forEach((e) => {
  if (e.isIntersecting) { show(e.target); facts.unobserve(e.target); }
}), { threshold: 0.5 });
facts.observe($('.venture'));
$$('.results dl div').forEach((card) => {
  facts.observe(card);
  const tilt = (x, y) => { card.style.setProperty('--ry', x); card.style.setProperty('--rx', y); };
  card.addEventListener('click', () => show(card));
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(card); });
  card.addEventListener('pointermove', (e) => {
    if (still || e.pointerType !== 'mouse') return;
    const r = card.getBoundingClientRect();
    tilt(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  });
  card.addEventListener('pointerleave', () => tilt(0, 0));
});

// ---- Intro: "I am a ..." with one word at a time ----
const words = $('.words');
if (!still) {
  const list = [...words.children];
  let i = 0;
  words.classList.add('turning');
  list[0].classList.add('on');
  setInterval(() => {
    if (document.hidden || scrollY > innerHeight) return;
    list.forEach((w) => w.classList.remove('off'));
    list[i].classList.replace('on', 'off');
    i = (i + 1) % list.length;
    list[i].classList.add('on');
  }, 2200);
}

// ---- The CV opens on the page; the PDF itself can be downloaded where the site has it ----
const cv = $('dialog.cv');
$$('[data-cv]').forEach((a) => a.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  cv.querySelectorAll('[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  cv.showModal();
  cv.scrollTop = 0;
  const pdf = cv.querySelector('a');
  if (pdf.hidden) fetch(pdf.href, { method: 'HEAD' }).then((x) => { pdf.hidden = !x.ok; }).catch(() => {});
}));
cv.addEventListener('click', (e) => { if (e.target === cv || e.target.closest('button')) cv.close(); });

// ---- The way back to the top shows once you have left it ----
const top = () => page.classList.toggle('away', scrollY > innerHeight * 0.6);
addEventListener('scroll', top, { passive: true });
top();

// ---- Photo cards open the full picture ----
const box = $('.lightbox');
$$('[data-photo]').forEach((b) => b.addEventListener('click', () => {
  const from = b.querySelector('img');
  const to = box.querySelector('img');
  to.src = from.src; to.alt = from.alt;
  box.querySelector('p').textContent = b.parentElement.querySelector('b').textContent;
  box.showModal();
}));
box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('button')) box.close(); });

// ---- Smooth scrolling (off for reduced motion; touch keeps native scroll) ----
if (!still) {
  import('../vendor/lenis.js').then(({ default: Lenis }) => {
    const lenis = new Lenis({ lerp: 0.09, anchors: true });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }).catch(() => {});
}

// ---- 3D view, with plain coloured sections as the fallback ----
function canRun3D() {
  if (navigator.connection?.saveData) return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
const progress = (v) => { $('#loading b').style.transform = `scaleX(${v})`; };
const fallback = () => { page.classList.remove('ready'); page.classList.add('static'); };

async function start() {
  if (!canRun3D()) throw new Error('3D not available');
  progress(0.15);
  const { createScene } = await import('./scene.js');
  world = await createScene({
    canvas: $('#canvas'), quality: pickQuality(), still,
    onProgress: progress, onStop: arrive, onSay: say,
  });
  page.classList.add('ready');
  window.journey = world;
}
start().catch((err) => { console.info('Showing the page without 3D:', err.message); fallback(); });
$('#canvas').addEventListener('webglcontextlost', fallback);
