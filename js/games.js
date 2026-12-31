// The eight chapters after the portrait: each has a model and a small game.
//
// Every builder gets the kit from stops.js and returns some of these:
//   group                 the model
//   update(t, dt, still)  runs each frame; still = reduced motion, so jump to the end
//   act(value)            the button (or slider) in the text; it also makes each game work by keyboard
//   pick(label)           an answer button in the text
//   grab / drag / drop / tap / over (view)   the pointer on the model
//   light, sky            optional weather for this chapter
//   demo(p)               where the guiding hand is, p from 0 to 1, until the visitor plays
// k.say(name, {...}) writes to the text panel: text, code, picks, off, button, range.
import * as T from '../vendor/three.js';
import { FIND, MATCH, HELLO } from './config.js';

const { damp, clamp, lerp } = T.MathUtils;
const ease = (t) => t * t * (3 - 2 * t);
const TOP = 0.12; // upper surface of the base slab
const FONT = '"Montserrat", Arial, sans-serif';
const LIT = '#b9d6f2';

// ---- Pick up and place, shared by three games ----------------------------
// items: { obj, home() -> Vector3, r }   slots: { pos, r }   Positions are in the group's space.
// Drag a piece to its place, or tap the piece and then the place.
function carry({ group, items, slots, plane, lift = 0.25, test, placed, missed }) {
  const state = { held: null, hover: null };
  let dragging = false;
  const at = new T.Vector3();
  const v = new T.Vector3();
  items.forEach((i) => { i.slot = null; i.off = new T.Vector3(); i.obj.position.copy(i.home()); });
  const goal = (i) => (state.held === i ? at : i.slot ? i.slot.pos : i.home());
  // Changing goal keeps the piece where it is; the gap then closes smoothly.
  const change = (fn, list = items) => {
    fn();
    list.forEach((i) => i.off.copy(i.obj.position).sub(goal(i)));
  };
  const nearest = (view, list, pos, min) => {
    let best = null;
    let d0 = 1e9;
    list.forEach((e) => {
      const p = group.localToWorld(v.copy(pos(e)));
      const reach = Math.max(min, e.r * view.unit(p));
      const s = view.toScreen(p);
      const d = Math.hypot(s.x - view.x, s.y - view.y);
      if (d < reach && d < d0) { best = e; d0 = d; }
    });
    return best;
  };
  const free = () => items.filter((i) => !i.slot);
  const open = () => slots.filter((s) => !s.item && (!s.live || s.live()));
  const piece = (view) => nearest(view, free(), (i) => i.obj.position, 24);
  const place = (view) => nearest(view, open(), (s) => s.pos, 30);
  const put = (item, slot) => {
    change(() => { item.slot = slot; slot.item = item; state.held = state.hover = null; dragging = false; });
    placed(item, slot);
  };
  const tryPut = (item, slot) => {
    const why = test(item, slot);
    if (why === true) return put(item, slot);
    change(() => { state.held = state.hover = null; });
    missed(why);
  };
  return Object.assign(state, {
    over: (view) => !!piece(view) || (!!state.held && !!place(view)),
    grab(view) {
      if (state.held) { const s = place(view); if (s) { tryPut(state.held, s); return true; } }
      const item = piece(view);
      if (!item) { if (state.held) change(() => { state.held = null; }); return false; }
      change(() => { state.held = item; at.copy(item.obj.position); at.y += lift; });
      dragging = true;
      return true;
    },
    drag(view) {
      if (!dragging || !state.held) return;
      state.hover = place(view);
      if (state.hover) { at.copy(state.hover.pos); at.y += lift * 0.3; return; }
      const p = view.onPlane(group, plane);
      if (p) at.copy(p);
    },
    drop(moved) {
      if (!dragging) return;
      dragging = false;
      if (!moved) return; // a tap: the piece stays lifted until a place is tapped
      if (state.hover) tryPut(state.held, state.hover);
      else change(() => { state.held = null; });
    },
    // Does one right move, for the button and the keyboard.
    help() {
      change(() => { state.held = state.hover = null; });
      for (const s of open()) for (const i of free()) if (test(i, s) === true) return put(i, s);
    },
    reset() { change(() => { items.forEach((i) => { i.slot = null; }); slots.forEach((s) => { s.item = null; }); state.held = null; }); },
    update(dt, still) {
      items.forEach((i) => {
        const l = still ? 0 : Math.exp(-(state.held === i ? 18 : 7) * dt);
        i.off.multiplyScalar(l);
        i.obj.position.copy(goal(i)).add(i.off);
      });
    },
  });
}

// ---- Club: find me among 500 seats ----------------------------------------
function club(k) {
  const group = new T.Group();
  k.plinth(group, 8.6, 6.9, 0, -0.6);
  const ROWS = 9;
  const ARC = Math.PI * 1.1;
  const RISE = 0.14;
  const seats = [];
  const radius = (r) => 1.35 + r * 0.31;
  const total = Array.from({ length: ROWS - 1 }, (_, r) => radius(r + 1)).reduce((a, b) => a + b);
  let left = 478;
  for (let r = 0; r < ROWS; r++) {
    // 22 board seats in front, then 478 for the other members.
    const n = r === 0 ? 22 : r === ROWS - 1 ? left : Math.round((478 * radius(r)) / total);
    if (r) left -= n;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 - ARC / 2 + ((i + 0.5) / n) * ARC;
      seats.push({ x: Math.cos(a) * radius(r), z: Math.sin(a) * radius(r), y: TOP + (r + 1) * RISE, a, r });
    }
    const s = new T.Shape(); // one curved step per row
    const a0 = Math.PI / 2 - ARC / 2 - 0.03;
    const a1 = Math.PI / 2 + ARC / 2 + 0.03;
    s.absarc(0, 0, radius(ROWS - 1) + 0.18, a0, a1, false);
    s.absarc(0, 0, radius(r) - 0.155, a1, a0, true);
    k.put(group, new T.ExtrudeGeometry(s, { depth: RISE, bevelEnabled: false, curveSegments: 64 }), k.mat.base, 0, TOP + r * RISE, 0).rotation.x = -Math.PI / 2;
  }
  let wave = -1;
  const place = (o, i) => {
    const s = seats[i];
    const hit = wave < 0 ? 0 : Math.max(0, 1 - Math.abs(wave - (s.a + ARC) * 0.9 - s.r * 0.05) * 3.2);
    o.position.set(s.x, s.y + ease(hit) * 0.22, s.z);
    o.rotation.y = -s.a - Math.PI / 2;
  };
  const cloth = k.mat.seat.clone();
  cloth.color.set('#ffffff');
  const chairs = k.many(group, k.chair, cloth, seats.length, place);
  const plain = seats.map((s) => new T.Color(s.r ? '#b5afa5' : '#8fadcc'));
  const paint = (i, c) => { chairs.setColorAt(i, c); chairs.instanceColor.needsUpdate = true; };
  k.box(group, 2.6, 0.1, 1.2, k.mat.body, 0, TOP, 1.85);
  k.sign(group, 'bucc', 0.85, 0, TOP + 0.83, 1.85, k.mat.paper, 0.13);

  // The portrait that stands up when the seat is found.
  const pin = new T.Group();
  pin.visible = false;
  pin.rotation.y = 0.18;
  group.add(pin);
  k.box(pin, 0.03, 0.55, 0.03, k.mat.accent, 0, 0, 0, false);
  k.box(pin, 0.98, 1.2, 0.04, k.mat.accent, 0, 0.5, 0, false);
  const photo = k.put(pin, k.portraitPlane(0.92, 1.14), new T.MeshBasicMaterial({ toneMapped: false }), 0, 1.1, 0.024);
  photo.castShadow = false;
  k.loads.push(k.portrait().then((t) => { photo.material.map = t; photo.material.needsUpdate = true; }).catch(() => {}));
  pin.traverse((o) => { o.userData.skip = true; });

  const COLD = new T.Color('#36597f');
  const MILD = new T.Color('#cfd9e6');
  const HOT = new T.Color('#ff7d55');
  let me = 0;
  let tries = 0;
  let hints = 0;
  let found = false;
  let grow = 0;
  const say = (text) => k.say('club', { text, button: found ? 'Hide me again' : 'Give me a hint', done: found });
  const hide = () => {
    me = 60 + Math.floor(Math.random() * 400);
    tries = hints = 0;
    found = pin.visible = false;
    seats.forEach((_, i) => paint(i, plain[i]));
    say(FIND.start);
  };
  const win = () => {
    found = pin.visible = true;
    grow = 0;
    wave = 0;
    const s = seats[me];
    pin.position.set(s.x, s.y, s.z);
    paint(me, HOT.clone().multiplyScalar(1.6));
    say(tries ? `Found me in ${tries} ${tries === 1 ? 'try' : 'tries'}. ${FIND.end}` : FIND.end);
  };
  const near = (view, reach) => {
    let best = -1;
    let d0 = reach;
    const v = new T.Vector3();
    seats.forEach((s, i) => {
      const p = view.toScreen(group.localToWorld(v.set(s.x, s.y + 0.1, s.z)));
      const d = Math.hypot(p.x - view.x, p.y - view.y);
      if (d < d0) { best = i; d0 = d; }
    });
    return best;
  };
  hide();
  return {
    group,
    parts: { get items() { return [{ obj: { position: new T.Vector3(seats[me].x, seats[me].y + 0.1, seats[me].z) } }]; } },
    demo: () => new T.Vector3(seats[150].x, seats[150].y + 0.1, seats[150].z),
    over: (view) => !found && near(view, 16) >= 0,
    tap(view) {
      const i = found ? -1 : near(view, 30);
      if (i < 0) return;
      tries++;
      const s = seats[i];
      const m = seats[me];
      const d = Math.hypot(s.x - m.x, s.z - m.z);
      const mine = view.toScreen(group.localToWorld(new T.Vector3(m.x, m.y + 0.1, m.z)));
      if (i === me || Math.hypot(mine.x - view.x, mine.y - view.y) < 11) return win();
      const heat = clamp(1 - d / 4.2, 0, 1);
      paint(i, (heat < 0.6 ? COLD.clone().lerp(MILD, heat / 0.6) : MILD.clone().lerp(HOT, (heat - 0.6) / 0.4)).multiplyScalar(1.5));
      say(d < 0.6 ? 'Very hot. I am only a seat or two away.' : d < 1.3 ? 'Hot. You are close.' : d < 2.4 ? 'Warm. Keep going.' : d < 4 ? 'Cool. Try another part of the hall.' : 'Cold. I am on the other side.');
    },
    act() {
      if (found) return hide();
      hints++;
      const m = seats[me];
      if (hints === 3) return win();
      seats.forEach((s, i) => {
        const on = s.r === m.r && (hints === 1 || Math.abs(s.a - m.a) < 0.3);
        paint(i, on ? new T.Color(LIT).multiplyScalar(1.5) : plain[i]);
      });
      say(hints === 1 ? 'I am in this row.' : 'I am in this part of the row.');
    },
    update(t, dt, still) {
      grow = still ? 1 : damp(grow, 1, 6, dt);
      pin.scale.setScalar(Math.max(grow, 0.001));
      if (wave < 0 || still) return;
      wave += dt * 1.7;
      if (wave > 5.2) wave = -1;
      seats.forEach((_, i) => chairs.userData.place(i, place));
      chairs.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---- Software: which language says hello? ----------------------------------
function software(k) {
  const group = new T.Group();
  k.plinth(group, 6.5, 4.6, 0, 0.35);
  const g = new T.Group();
  g.position.set(0, TOP, 0.4);
  group.add(g);
  k.box(g, 5.2, 0.1, 3.4, k.mat.body, 0, 0, 0.35);
  k.box(g, 1.7, 0.006, 1.0, k.mat.dark, 0, 0.1, 1.42);
  k.box(g, 4.76, 0.004, 1.76, k.mat.dark, 0, 0.1, -0.05);
  const lid = new T.Group();
  lid.position.set(0, 0.1, -1.33);
  lid.rotation.x = -0.24;
  g.add(lid);
  k.box(lid, 5.2, 3.4, 0.06, k.mat.body, 0, 0, 0);
  k.box(lid, 5.04, 3.2, 0.01, k.mat.dark, 0, 0.12, 0.032);
  const COLS = 14;
  let press = -1;
  const keyAt = (o, i) => o.position.set((i % COLS - (COLS - 1) / 2) * 0.335, i === press ? 0.1 : 0.122, -0.75 + Math.floor(i / COLS) * 0.35);
  const keys = k.many(g, new T.BoxGeometry(0.29, 0.03, 0.3), k.outlined(k.mat.body), COLS * 5, keyAt);
  k.sign(lid, 'no-borders-white', 1.3, 1.6, 0.42, 0.02);

  const names = HELLO.map((h) => h.language);
  let round = 0;
  let typed = 0;
  let right = false;
  let off = [];
  const MONO = 'ui-monospace, Consolas, Menlo, monospace';
  const screen = k.text(lid, 4.8, 2.4, 0, 1.98, 0.045, (c, W) => {
    const done = round >= HELLO.length;
    const h = HELLO[Math.min(round, HELLO.length - 1)];
    c.textAlign = 'left';
    c.fillStyle = '#8f8b92';
    c.font = `500 40px ${FONT}`;
    c.fillText(done ? 'All done' : right ? `hello.${h.file}` : 'Which language is this?', 40, 70);
    c.textAlign = 'right';
    c.fillText(`${Math.min(round + 1, HELLO.length)} / ${HELLO.length}`, W - 40, 70);
    c.textAlign = 'left';
    const code = done ? 'Hello, recruiter' : h.code.slice(0, Math.floor(typed));
    c.fillStyle = '#f1edea';
    let size = 58;
    do c.font = `500 ${size -= 2}px ${MONO}`; while (c.measureText(done ? code : h.code).width > W - 90);
    c.fillText(code, 40, 220);
    if (!right && !done) { c.fillStyle = LIT; c.fillRect(46 + c.measureText(code).width, 175, 6, 58); }
    if (right) { c.fillStyle = LIT; c.font = `500 50px ${MONO}`; c.fillText('> Hello, world', 40, 330); }
  }, 200);
  const say = (text) => {
    const done = round >= HELLO.length;
    k.say('software', { text, code: done ? '' : HELLO[round].code, picks: done ? [] : names, off, button: done ? 'Play again' : '', done });
  };
  const begin = () => { typed = 0; right = false; off = []; screen.redraw(); };
  const START = 'Read the line, then pick the language.';
  say(START);
  let next = 0;
  return {
    group,
    pick(name) {
      if (right || round >= HELLO.length) return;
      typed = 99;
      if (name !== HELLO[round].language) {
        off = [...off, name];
        say(`Not ${name}. Look again.`);
        return screen.redraw();
      }
      right = true;
      say(`Yes, that is ${name}.`);
      screen.redraw();
      k.after(1300, () => { round++; begin(); say(round < HELLO.length ? 'And this one?' : `All ${HELLO.length} right. You read code faster than most.`); });
    },
    act() { round = 0; begin(); say(START); },
    arrive() { if (!right && round < HELLO.length) typed = 0; },
    update(t, dt, still) {
      const full = round < HELLO.length ? HELLO[round].code.length : 0;
      const was = Math.floor(typed);
      if (still) typed = Math.max(typed, full);
      if (typed < full) {
        typed = Math.min(full, typed + dt * 16);
        if (t > next) { press = Math.floor(Math.random() * COLS * 5); next = t + 0.09; }
      } else press = -1;
      if (Math.floor(typed) !== was) screen.redraw();
      for (let i = 0; i < COLS * 5; i++) keys.userData.place(i, keyAt);
      keys.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---- Startup: connect each job with the right person ------------------------
const ICONS = {
  design: 'M12 22a10 10 0 1 1 10-10c0 2-1.500 3-3.500 3H16a2 2 0 0 0-1.500 3.300c.8 1.100.2 3.700-2.500 3.700zM7.500 11h.01M12 7.500h.01M16.500 11h.01',
  code: 'm8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  camera: 'M14.500 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 16a3 3 0 1 0 0-6a3 3 0 1 0 0 6',
  mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
};
function startup(k) {
  const group = new T.Group();
  k.plinth(group, 8, 3.4, 0, 0.1);
  const { mat } = k;
  const flat = (color) => new T.MeshBasicMaterial({ color, toneMapped: false });
  const N = MATCH.length;
  const wing = (side) => {
    const g = new T.Group();
    g.position.set(side * 2.95, TOP, 0.4);
    g.rotation.y = -side * 0.5;
    group.add(g);
    k.box(g, 2.3, 3.2, 0.05, mat.glass, 0, 0.12, 0);
    k.box(g, 2.3, 0.12, 0.3, mat.body, 0, 0, 0);
    g.updateMatrix();
    return g;
  };
  const people = wing(-1);
  const firms = wing(1);
  const rowY = (i) => 2.82 - i * 0.74;
  // The person at place i stands on the left, the job at place i on the right.
  const JOBS = MATCH.map((_, i) => (i * 3 + 2) % N);
  const card = (parent, i, title, icon, on) => k.text(parent, 2.1, 0.64, 0, rowY(i), 0.032, (c, W, H) => {
    const s = on();
    c.fillStyle = s === 2 ? '#24303d' : '#26272e';
    c.strokeStyle = s ? LIT : '#55555f';
    c.lineWidth = s === 1 ? 8 : 4;
    c.beginPath(); c.roundRect(5, 5, W - 10, H - 10, 14); c.fill(); c.stroke();
    let x = 34;
    if (icon) {
      c.save(); c.translate(26, H / 2 - 36); c.scale(3, 3);
      c.strokeStyle = LIT; c.lineWidth = 1.7; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(ICONS[icon])); c.restore();
      x = 116;
    }
    c.fillStyle = '#f1edea'; c.textAlign = 'left'; c.textBaseline = 'middle';
    let size = 42;
    do c.font = `600 ${size -= 1}px ${FONT}`; while (c.measureText(title).width > W - x - 20);
    c.fillText(title, x, H / 2 + 2);
  }, 200);
  let round = 0;
  let off = [];
  const matched = (i) => JOBS.indexOf(i) < round; // person i has a job
  const faces = MATCH.map((m, i) => card(people, i, m.person, m.icon, () => (matched(i) ? 2 : 0)));
  const jobs = JOBS.map((j, i) => card(firms, i, MATCH[j].job, null, () => (i < round ? 2 : i === round ? 1 : 0)));

  const W = 3.1;
  const screen = new T.Group();
  screen.position.set(0, TOP, -0.45);
  group.add(screen);
  k.box(screen, 1.5, 0.05, 0.9, mat.body, 0, 0, 0);
  k.box(screen, 0.28, 0.6, 0.1, mat.body, 0, 0.05, -0.05);
  k.box(screen, W, 3.35, 0.1, mat.body, 0, 0.6, 0);
  k.box(screen, W - 0.14, 3.21, 0.01, mat.dark, 0, 0.67, 0.05, false);
  k.put(screen, new T.PlaneGeometry(W - 0.14, 0.72), flat('#f3efe8'), 0, 3.52, 0.058).castShadow = false;
  k.sign(screen, 'instantkaj', 1.75, 0, 3.52, 0.035);

  const thread = (a, b) => {
    const mid = a.clone().lerp(b, 0.5);
    mid.z += 0.4;
    const curve = new T.CatmullRomCurve3([a, mid, b]);
    const mesh = k.put(group, new T.TubeGeometry(curve, 48, 0.014, 6), flat('#9fbad6'));
    mesh.castShadow = false;
    return { curve, mesh, n: mesh.geometry.index.count };
  };
  const rows = JOBS.map((p, i) => {
    const y = 2.79 - i * 0.6;
    const face = k.text(screen, W - 0.34, 0.52, 0, y, 0.066, (c, w, h) => {
      const on = i < round;
      c.fillStyle = on ? '#24303d' : '#1c1c22';
      c.beginPath(); c.roundRect(3, 3, w - 6, h - 6, 12); c.fill();
      if (!on) return;
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillStyle = '#f1edea'; c.font = `600 34px ${FONT}`; c.fillText(MATCH[p].person, 28, h * 0.33);
      c.fillStyle = '#aebccb'; c.font = `500 28px ${FONT}`; c.fillText(MATCH[p].job, 28, h * 0.72);
      c.strokeStyle = LIT; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(w - 78, h / 2); c.lineTo(w - 62, h / 2 + 15); c.lineTo(w - 34, h / 2 - 17); c.stroke();
    }, 200);
    const edge = (g, x, yy) => new T.Vector3(x, yy, 0.05).applyMatrix4(g.matrix);
    return {
      face, p: 0,
      a: thread(edge(people, 1.06, rowY(p)), new T.Vector3(-1.38, y + TOP, -0.36)),
      b: thread(new T.Vector3(1.38, y + TOP, -0.36), edge(firms, -1.06, rowY(i))),
    };
  });
  const redraw = () => [...faces, ...jobs, ...rows.map((r) => r.face)].forEach((m) => m.redraw());
  const say = (text) => {
    const done = round >= N;
    k.say('startup', { text, code: '', picks: done ? [] : MATCH.map((m) => m.person), off: [...off, ...MATCH.filter((_, i) => matched(i)).map((m) => m.person)], button: done ? 'Play again' : '', done });
  };
  const ask = () => `Job ${round + 1} of ${N}: “${MATCH[JOBS[round]].job}”. Who do you choose?`;
  redraw();
  say(ask());
  const pick = (name) => {
    if (round >= N) return;
    const i = MATCH.findIndex((m) => m.person === name);
    if (matched(i)) return;
    if (i !== JOBS[round]) { off.push(name); return say(`Not the best match. ${ask()}`); }
    rows[round].p = 0.001;
    round++;
    off = [];
    redraw();
    say(round < N ? `Matched. ${ask()}` : 'All matched. That is what Instantkaj did for 800 professionals and 120 employers.');
  };
  const hit = (view) => faces.findIndex((f) => view.hits(f));
  return {
    group, pick,
    over: (view) => { const i = hit(view); return i >= 0 && !matched(i); },
    tap(view) { const i = hit(view); if (i >= 0) pick(MATCH[i].person); },
    act() { round = 0; off = []; rows.forEach((r) => { r.p = 0; }); redraw(); say(ask()); },
    update(t, dt, still) {
      rows.forEach((r) => {
        if (r.p > 0) r.p = still ? 1 : Math.min(1, r.p + dt * 0.9);
        [[r.a, r.p * 2], [r.b, r.p * 2 - 1]].forEach(([l, p]) => {
          p = ease(clamp(p, 0, 1));
          l.mesh.visible = p > 0;
          l.mesh.geometry.setDrawRange(0, Math.floor((l.n * p) / 36) * 36);
        });
      });
    },
  };
}

// ---- Safety and sustainability: move the sun, the panels follow ------------
function safety(k) {
  const group = new T.Group();
  k.plinth(group, 8, 6, 0.1, 0.05);
  const { mat } = k;
  const hall = new T.Group();
  hall.position.set(-0.55, TOP, -1.3);
  group.add(hall);
  const BAYS = 4;
  const w = 1.4;
  const saw = new T.Shape();
  saw.moveTo(0, 0);
  for (let i = 0; i < BAYS; i++) { saw.lineTo(i * w, 1.25); saw.lineTo((i + 0.1) * w, 1.85); saw.lineTo((i + 1) * w, 1.25); }
  saw.lineTo(BAYS * w, 0);
  saw.closePath();
  k.put(hall, new T.ExtrudeGeometry(saw, { depth: 2.8, bevelEnabled: false }), mat.body, (-BAYS * w) / 2, 0, -1.4);
  const panels = [];
  for (let i = 0; i < BAYS; i++) {
    for (let j = 0; j < 4; j++) {
      const p = new T.Group();
      p.position.set((-BAYS * w) / 2 + (i + 0.54) * w, 2.05, -1.02 + j * 0.68);
      hall.add(p);
      k.box(hall, 0.04, 0.6, 0.04, mat.body, p.position.x, 1.45, p.position.z, false);
      k.box(p, 1.12, 0.025, 0.6, mat.glass, 0, 0, 0, false);
      const rim = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.12, 0.025, 0.6)), k.accentInk);
      rim.position.y = 0.0125;
      p.add(rim);
      panels.push(p);
    }
  }
  const HOURS = 9; // one window for each part of the day
  const lamps = Array.from({ length: HOURS }, (_, i) => {
    const m = k.lamp();
    k.box(hall, 0.44, 0.5, 0.02, m, -1.45 + i * 0.44, 0.35, 1.405);
    return m;
  });
  k.sign(hall, 'bat-white', 0.72, -2.2, 0.66, 1.4);

  // Water treatment: three tanks and two clarifiers with a turning bridge.
  [[-2.3, 0.95], [-1.3, 0.95], [-0.3, 0.95]].forEach(([z, h]) => k.cyl(group, 0.38, h, mat.body, 3.35, TOP, z));
  const arms = [0.35, 2.35].map((x) => {
    k.cyl(group, 0.82, 0.16, mat.body, x, TOP, 2.05);
    k.cyl(group, 0.74, 0.01, mat.glass, x, TOP + 0.16, 2.05);
    const arm = new T.Group();
    arm.position.set(x, TOP + 0.2, 2.05);
    group.add(arm);
    k.box(arm, 1.62, 0.035, 0.06, mat.accent);
    return arm;
  });
  // The marked safe walkway from the gate to the door.
  [-0.16, 0.16].forEach((d) => k.box(group, 0.025, 0.006, 3.0, mat.accent, -2.4 + d, TOP, 1.72, false));

  // The sun on its arc, from morning (0) to evening (1).
  const arc = (s, v = new T.Vector3()) => {
    const a = Math.PI * (0.1 + 0.8 * s);
    return v.set(-0.3 - Math.cos(a) * 4.1, 1.35 + Math.sin(a) * 3.0, -1.3);
  };
  const path = new T.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => arc(i / 24)));
  k.put(group, new T.TubeGeometry(path, 80, 0.012, 5), new T.MeshBasicMaterial({ color: '#7f9dbd', toneMapped: false })).castShadow = false;
  const sun = new T.Group();
  group.add(sun);
  k.put(sun, new T.SphereGeometry(0.3, 32, 20), new T.MeshBasicMaterial({ color: '#ffe6bd', toneMapped: false })).castShadow = false;
  const halo = k.put(sun, new T.TorusGeometry(0.44, 0.012, 8, 48), new T.MeshBasicMaterial({ color: '#ffe6bd', toneMapped: false }));
  halo.castShadow = false;

  let s = 0;
  let goal = 0;
  let auto = false;
  let held = false;
  const seen = new Set();
  const light = { pos: new T.Vector3(), color: new T.Color('#ffe9cc'), power: 1.35 };
  const tell = () => {
    const n = seen.size;
    const text = n >= HOURS ? 'A full day of sun, and every window is lit. The real project was 3.2 MW.'
      : n < 2 ? 'Drag the sun across the sky. The panels follow it and light the windows.' : `${n} of ${HOURS} windows lit. Keep going.`;
    k.say('safety', { text, range: goal, button: n >= HOURS ? 'Start a new day' : 'Run the whole day', done: n >= HOURS });
  };
  const move = (v) => {
    goal = clamp(v, 0, 1);
    seen.add(Math.min(HOURS - 1, Math.floor(goal * HOURS)));
    tell();
  };
  const reach = (view) => { const p = sun.getWorldPosition(new T.Vector3()); const q = view.toScreen(p); return Math.hypot(q.x - view.x, q.y - view.y) < Math.max(34, 0.5 * view.unit(p)); };
  move(0);
  return {
    group, light, parts: { items: [{ obj: sun }] }, demo: (p) => arc(p * 0.6), over: reach,
    grab(view) { held = reach(view); if (held) auto = false; return held; },
    drag(view) {
      if (!held) return;
      let best = 0;
      let d0 = 1e9;
      const v = new T.Vector3();
      for (let i = 0; i <= 60; i++) {
        const q = view.toScreen(group.localToWorld(arc(i / 60, v)));
        const d = Math.hypot(q.x - view.x, q.y - view.y);
        if (d < d0) { d0 = d; best = i / 60; }
      }
      // Passing over a part of the day counts, even on a fast drag.
      const from = goal;
      for (let i = 1; i <= 8; i++) seen.add(Math.min(HOURS - 1, Math.floor(lerp(from, best, i / 8) * HOURS)));
      move(best);
    },
    drop() { held = false; },
    act(v) {
      if (v !== undefined) { auto = false; return move(v); }
      if (seen.size >= HOURS) seen.clear();
      goal = s = 0;
      auto = true;
      move(0);
    },
    update(t, dt, still) {
      if (auto) {
        if (still) for (let i = 0; i < HOURS; i++) seen.add(i);
        const next = still ? 1 : goal + dt * 0.22;
        move(next);
        if (next >= 1) auto = false;
      }
      s = still ? goal : damp(s, goal, 9, dt);
      arc(s, sun.position);
      halo.scale.setScalar(still ? 1 : 1 + Math.sin(t * 2.2) * 0.06);
      const x = sun.position.x - hall.position.x;
      const turn = clamp(-Math.atan2(x, sun.position.y - 1.2), -0.72, 0.72);
      panels.forEach((p) => { p.rotation.z = still ? turn : damp(p.rotation.z, turn, 5, dt); });
      light.pos.set(sun.position.x * 2.6, 4 + sun.position.y * 1.5, 7);
      lamps.forEach((m, i) => { m.emissiveIntensity = damp(m.emissiveIntensity, seen.has(i) ? 0.95 : 0, still ? 1e6 : 6, dt); });
      arms.forEach((a, i) => { a.rotation.y = t * 0.25 + i * 1.1; });
    },
  };
}

// ---- Operations: take boxes off the line, fill the empty shelves -----------
function operations(k) {
  const group = new T.Group();
  k.plinth(group, 8.2, 5, 0, -0.75);
  const { mat } = k;
  const L = 7.4;
  k.box(group, L, 0.1, 0.8, mat.body, 0, TOP + 0.62, 0.7);
  [0.32, 1.08].forEach((z) => k.box(group, L, 0.03, 0.03, mat.accent, 0, TOP + 0.74, z, false));
  for (let i = 0; i < 7; i++) [0.36, 1.04].forEach((z) => k.box(group, 0.05, 0.62, 0.05, mat.body, -3.54 + i * 1.18, TOP, z));
  // One machine the boxes come out of.
  k.box(group, 1.5, 1.7, 1.5, mat.body, -3.0, TOP, 0.45);
  k.box(group, 1.1, 0.36, 0.01, mat.glass, -3.0, TOP + 1.02, 1.205);
  k.sign(group, 'bat-white', 0.46, -3.0, TOP + 0.6, 1.2);
  // Warehouse racks behind, with six empty places.
  const EMPTY = ['0-3-1', '0-2-3', '1-3-2', '1-2-0', '2-3-0', '2-2-2'];
  const goods = [];
  const slots = [];
  for (let i = 0; i < 3; i++) {
    const x = -2.5 + i * 2.5;
    for (let s = 0; s < 4; s++) {
      k.box(group, 2.2, 0.04, 0.7, mat.body, x, TOP + 0.08 + s * 0.68, -2.5);
      for (let b = 0; b < 4; b++) {
        const p = new T.Vector3(x - 0.78 + b * 0.52, TOP + 0.12 + s * 0.68 + 0.2, -2.5);
        if (EMPTY.includes(`${i}-${s}-${b}`)) slots.push({ pos: p, r: 0.42 }); else goods.push(p);
      }
    }
    [-1.12, 1.12].forEach((d) => [-0.33, 0.33].forEach((z) => k.box(group, 0.04, 2.75, 0.04, mat.body, x + d, TOP, -2.5 + z)));
  }
  k.many(group, new T.BoxGeometry(0.42, 0.4, 0.5), k.outlined(mat.body), goods.length, (o, i) => o.position.copy(goods[i]));
  slots.forEach((s) => { s.mark = k.frame(group, 0.42, 0.42, 0.5, s.pos); });
  const N = 8;
  let travel = 0;
  let speed = 1;
  const skin = k.outlined(mat.accent);
  const cube = new T.BoxGeometry(0.42, 0.38, 0.44);
  const items = Array.from({ length: N }, (_, i) => {
    const v = new T.Vector3();
    const u = () => (i / N + travel) % 1;
    return { obj: k.put(group, cube, skin, 0, 0, 0, false), r: 0.42, u, home: () => v.set(-2.6 + u() * 6.1, TOP + 0.91, 0.7) };
  });
  const full = () => slots.every((s) => s.item);
  const say = (text) => k.say('operations', { text, button: full() ? 'Empty the shelves' : 'Store one for me', done: full() });
  const START = 'Drag a box from the line to an empty shelf. You can also tap the box, then the shelf.';
  const game = carry({
    group, items, slots, plane: (cam) => ({ point: new T.Vector3(0, 1.7, -0.9), normal: cam }), test: () => true, missed() {},
    placed() {
      const n = slots.filter((s) => s.item).length;
      say(full() ? 'Every shelf is full and the line runs faster. That is good flow.' : `${n} of ${slots.length} boxes stored.`);
    },
  });
  say(START);
  return {
    group,
    parts: { items, slots }, demo: (p) => new T.Vector3(-0.2, TOP + 0.9, 0.7).lerp(slots[2].pos, p), over: game.over, grab: game.grab, drag: game.drag, drop: game.drop,
    act() { if (full()) { game.reset(); say(START); } else game.help(); },
    update(t, dt, still) {
      speed = damp(speed, game.held ? 0.25 : full() ? 3 : 1, 3, dt);
      if (!still) travel += dt * 0.045 * speed;
      game.update(dt, still);
      items.forEach((i) => {
        const u = i.u();
        const edge = i.slot || game.held === i ? 1 : clamp(Math.min(u, 1 - u) * 14, 0.001, 1);
        i.obj.scale.setScalar(edge * (game.held === i ? 1.12 : 1));
      });
      slots.forEach((s) => k.glow(s.mark, !s.item, game.hover === s, game.held, t, still));
    },
  };
}

// ---- Maintenance: fit the shaft and the gears, and OEE climbs to 75% --------
function maintenance(k) {
  const group = new T.Group();
  k.plinth(group, 7.8, 4.2, 0, 0.1);
  const { mat } = k;
  const dial = new T.Group();
  dial.position.set(0, TOP + 0.42, -0.5);
  group.add(dial);
  const angle = (v) => Math.PI * (1 - v / 100);
  const sector = (r0, r1, v0, v1, depth, material, z, lines) => {
    const s = new T.Shape();
    s.absarc(0, 0, r1, angle(v0), angle(v1), true);
    s.absarc(0, 0, r0, angle(v1), angle(v0), false);
    s.closePath();
    return k.put(dial, new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 96 }), material, 0, 0, z, lines);
  };
  sector(0.001, 3.2, 0, 100, 0.12, mat.base, -0.12);
  sector(2.86, 2.9, 0, 100, 0.02, mat.seat, 0, false);
  sector(2.72, 2.9, 68, 75, 0.05, mat.accent, 0, false);
  k.box(group, 6.8, 0.34, 0.7, mat.body, 0, TOP, -0.5);
  k.sign(group, 'bat-white', 0.6, 2.9, TOP + 0.17, -0.14);
  k.many(dial, new T.PlaneGeometry(0.014, 0.2), new T.MeshBasicMaterial({ color: '#cfc8bc' }), 51, (o, i) => {
    const a = angle(i * 2);
    const long = i % 5 === 0;
    o.position.set(Math.cos(a) * (long ? 2.62 : 2.67), Math.sin(a) * (long ? 2.62 : 2.67), 0.01);
    o.rotation.z = a - Math.PI / 2;
    o.scale.y = long ? 1 : 0.5;
  }).castShadow = false;
  const needle = new T.Group();
  needle.position.z = 0.36;
  dial.add(needle);
  k.box(needle, 0.028, 2.5, 0.02, mat.accent, 0, 0, 0, false);

  // Gears: the number of teeth follows the radius, so the right ones mesh.
  const gearShape = (r, teeth, worn) => {
    const s = new T.Shape();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      const top = worn && i % 3 ? r - 0.05 : r + 0.055;
      [[-0.27, r - 0.065], [-0.15, top], [0.15, top], [0.27, r - 0.065]].forEach(([o, q], n) => {
        const x = Math.cos(a + o * step) * q;
        const y = Math.sin(a + o * step) * q;
        if (i + n) s.lineTo(x, y); else s.moveTo(x, y);
      });
    }
    s.closePath();
    const hole = new T.Path();
    hole.absarc(0, 0, 0.085, 0, Math.PI * 2, true);
    s.holes.push(hole);
    return new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 12 });
  };
  const gear = (parent, r, material, worn) => {
    const g = new T.Group();
    parent.add(g);
    const wheel = new T.Group();
    g.add(wheel);
    k.put(wheel, gearShape(r, Math.round(r * 20), worn), material);
    if (r > 0.42) k.put(wheel, new T.TorusGeometry(r * 0.62, 0.02, 6, 40), mat.body, 0, 0, 0.16, false);
    k.box(wheel, 0.035, r * 0.42, 0.01, mat.seat, 0, r * 0.24, 0.16, false); // a mark, so turning shows
    return Object.assign(g, { wheel, teeth: Math.round(r * 20), radius: r });
  };
  const C = { motor: [-1.9, 0.62], big: [-1.0, 1.25], small: [0.109, 0.944], hub: [0, 0] };
  const Z = 0.06;
  const spot = ([x, y], z = Z) => new T.Vector3(x, y, z).add(dial.position);
  const shaftGeo = new T.CylinderGeometry(0.075, 0.075, 0.34, 24).rotateX(Math.PI / 2);
  const motor = gear(dial, 0.4, mat.body);
  motor.position.set(...C.motor, Z);
  const hub = gear(dial, 0.5, mat.body);
  hub.position.set(...C.hub, Z);
  [C.motor, C.big, C.hub].forEach((c) => k.put(dial, shaftGeo, mat.accent, c[0], c[1], 0.15, false));
  k.put(dial, new T.TorusGeometry(0.1, 0.018, 8, 32), mat.accent, ...C.small, 0.01, false);

  const label = k.text(dial, 1.5, 0.76, 1.72, 0.5, 0.03, (c, W) => {
    c.textAlign = 'center';
    c.fillStyle = '#f1edea';
    c.font = `600 104px ${FONT}`;
    c.fillText(`${shown}%`, W / 2, 92);
    c.fillStyle = '#aea7a6';
    c.font = `500 34px ${FONT}`;
    c.fillText('OEE', W / 2, 138);
  }, 200);

  const loose = (x) => { const v = new T.Vector3(x, TOP + 0.14, 1.15); return () => v; };
  const rod = new T.Group();
  k.put(rod, shaftGeo, mat.accent, 0, 0, 0.09, false);
  group.add(rod);
  const items = [
    { kind: 'big', obj: gear(group, 0.7, mat.accent), home: loose(-2.75), r: 0.7 },
    { kind: 'shaft', obj: rod, home: loose(-1.3), r: 0.4 },
    { kind: 'worn', obj: gear(group, 0.58, mat.body, true), home: loose(0.15), r: 0.58 },
    { kind: 'small', obj: gear(group, 0.45, mat.accent), home: loose(1.75), r: 0.5 },
  ];
  const slots = [
    { kind: 'shaft', pos: spot(C.small, 0.06), r: 0.45 },
    { kind: 'big', pos: spot(C.big), r: 0.7 },
    { kind: 'small', pos: spot(C.small), r: 0.5, live: () => slots[0].item },
  ];
  slots.forEach((s) => {
    s.mark = k.put(group, new T.TorusGeometry(s.kind === 'shaft' ? 0.16 : s.kind === 'big' ? 0.7 : 0.45, 0.014, 8, 56), k.glowMaterial(), s.pos.x, s.pos.y, s.pos.z + 0.02);
    s.mark.castShadow = false;
  });
  const has = (kind) => slots.some((s) => s.item?.kind === kind);
  const STEPS = [68, 70, 72, 75];
  let value = 68;
  let shown = 68;
  let turn = 0;
  const count = () => slots.filter((s) => s.item).length;
  const say = (text) => k.say('maintenance', { text, button: count() === 3 ? 'Take it apart' : 'Fit one for me', done: count() === 3 });
  const START = 'The machine runs at 68% OEE. Drag the shaft and the right gears into place.';
  const game = carry({
    group, items, slots, lift: 0.35, plane: (cam) => ({ point: new T.Vector3(0, 1.4, 0.2), normal: cam }),
    test(item, slot) {
      if (item.kind === slot.kind) return true;
      if (item.kind === 'worn') return 'That gear is worn and would slip. Leave it out.';
      if (slot.kind === 'shaft') return 'This place needs the shaft first.';
      if (item.kind === 'shaft') return 'There is a shaft here already.';
      return item.kind === 'big' ? 'Too large. It would jam.' : 'Too small. It would not touch the next gear.';
    },
    missed: (why) => say(why),
    placed: () => say(count() === 3 ? 'It runs at 75% OEE. That is how far my team and I took it, from 68%.' : `${3 - count()} ${count() === 2 ? 'part' : 'parts'} to go. OEE is climbing.`),
  });
  say(START);
  // Turns gear b so that its teeth sit in the gaps of gear a.
  const mesh = (a, ca, b, cb) => {
    const f = Math.atan2(cb[1] - ca[1], cb[0] - ca[0]);
    b.wheel.rotation.z = f + Math.PI - Math.PI / b.teeth + ((f - a.wheel.rotation.z) * a.teeth) / b.teeth;
  };
  return {
    group,
    parts: { items, slots }, demo: (p) => items[1].home().clone().lerp(slots[0].pos, p), over: game.over, grab: game.grab, drag: game.drag, drop: game.drop,
    act() { if (count() === 3) { game.reset(); say(START); } else game.help(); },
    arrive() { value = 68; },
    update(t, dt, still) {
      game.update(dt, still);
      const goal = STEPS[count()];
      value = still ? goal : damp(value, goal, 1.8, dt);
      if (!still) turn += dt * lerp(0.9, 2.2, (value - 68) / 7);
      motor.wheel.rotation.z = -turn;
      const [big, , , small] = items;
      const seated = (i) => i.slot && i.off.length() < 0.05;
      if (seated(big)) mesh(motor, C.motor, big.obj, C.big);
      if (seated(big) && seated(small)) { mesh(big.obj, C.big, small.obj, C.small); mesh(small.obj, C.small, hub, C.hub); }
      // Loose parts lie on the bench and stand up when lifted.
      items.forEach((i) => {
        const flat = i.slot || game.held === i ? 0 : -1.2;
        i.obj.rotation.x = still ? flat : damp(i.obj.rotation.x, flat, 9, dt);
      });
      slots.forEach((s) => k.glow(s.mark, !s.item && (!s.live || !!s.live()), game.hover === s, game.held, t, still));
      needle.rotation.z = angle(value) - Math.PI / 2;
      const v = Math.round(value);
      if (v !== shown) { shown = v; label.redraw(); }
    },
  };
}

// ---- Relocation: every machine has its own footprint and its own floor mark --
function relocation(k) {
  const group = new T.Group();
  const { mat } = k;
  const X = 3.35;
  k.plinth(group, 5, 4.8, -X, -0.35);
  k.plinth(group, 5, 4.8, X, -0.35);
  [0.2, 0.9].forEach((z) => k.box(group, 1.7, 0.02, 0.025, mat.accent, 0, TOP - 0.02, z, false));
  const factory = (x) => {
    const s = new T.Shape();
    s.moveTo(0, 0);
    for (let i = 0; i < 3; i++) { s.lineTo(i * 1.4, 1.5); s.lineTo(i * 1.4 + 0.1, 2.05); s.lineTo((i + 1) * 1.4, 1.5); }
    s.lineTo(4.2, 0);
    s.closePath();
    k.put(group, new T.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: false }), mat.body, x - 2.1, TOP, -2.5);
    k.sign(group, 'bat-white', 0.6, x, TOP + 1.22, -1.4);
    return Array.from({ length: 6 }, (_, i) => {
      const m = k.lamp();
      k.box(group, 0.56, 0.5, 0.02, m, x - 1.5 + i * 0.6, TOP + 0.35, -1.39);
      return m;
    });
  };
  const old = factory(-X);
  const next = factory(X);
  const spot = (x, i) => new T.Vector3(x + (i % 3 - 1) * 1.45, TOP, -0.35 + Math.floor(i / 3) * 1.35);

  // Footprints seen from above. A shape's y points away from the viewer.
  const poly = (...p) => { const s = new T.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const rect = (w, d) => poly([-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]);
  const disc = new T.Shape();
  disc.absarc(0, 0, 0.46, 0, Math.PI * 2, false);
  const FOOT = {
    long: rect(1.36, 0.46),
    square: rect(0.8, 0.8),
    round: disc,
    ell: poly([-0.56, -0.5], [0.56, -0.5], [0.56, -0.08], [-0.12, -0.08], [-0.12, 0.5], [-0.56, 0.5]),
    six: poly(...Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.6, Math.sin((i * Math.PI) / 3) * 0.6])),
    tee: poly([-0.6, 0.5], [0.6, 0.5], [0.6, 0.1], [0.2, 0.1], [0.2, -0.5], [-0.2, -0.5], [-0.2, 0.1], [-0.6, 0.1]),
  };
  const NAME = { long: 'the long line', square: 'the square packer', round: 'the round tank', ell: 'the L-shaped machine', six: 'the six-sided station', tee: 'the T-shaped machine' };
  const slab = (kind, h) => new T.ExtrudeGeometry(FOOT[kind], { depth: h, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2);
  // Each machine: its body on its footprint, and the parts that give it its own look.
  const MACHINES = {
    long(m) {
      k.box(m, 0.42, 0.38, 0.36, mat.body, -0.42, 0.42, 0);
      for (let i = 0; i < 4; i++) k.cyl(m, 0.05, 0.36, mat.seat, 0.02 + i * 0.17, 0.42, 0, 0.05, 20).rotation.x = Math.PI / 2;
      return 0.36;
    },
    square(m) {
      k.box(m, 0.44, 0.24, 0.44, mat.body, 0, 0.92, 0);
      k.box(m, 0.4, 0.44, 0.01, mat.paper, 0, 0.28, 0.37, false);
      return 0.86;
    },
    round(m) {
      k.cyl(m, 0.42, 0.24, mat.body, 0, 1.06, 0, 0.14);
      k.cyl(m, 0.05, 0.2, mat.accent, 0, 1.3, 0, 0.05, 20);
      return 1.0;
    },
    ell(m) {
      k.box(m, 0.38, 0.56, 0.36, mat.body, -0.34, 0.44, 0.27);
      k.box(m, 0.46, 0.04, 0.26, mat.glass, 0.24, 0.44, 0.29);
      return 0.38;
    },
    six(m) {
      k.cyl(m, 0.34, 0.16, mat.seat, 0, 0.52, 0);
      k.cyl(m, 0.1, 0.42, mat.body, 0, 0.68, 0);
      return 0.46;
    },
    tee(m) {
      k.box(m, 1.02, 0.36, 0.3, mat.body, 0, 0.5, -0.3);
      k.box(m, 0.6, 0.16, 0.01, mat.paper, 0, 0.6, -0.145, false);
      return 0.44;
    },
  };
  const slots = ['six', 'long', 'ell', 'square', 'tee', 'round'].map((kind, i) => {
    const pos = spot(X, i);
    return { kind, pos, r: 0.75, mark: k.mark(group, slab(kind, 0.02), pos.clone().setY(TOP + 0.004)) };
  });
  const items = ['long', 'square', 'round', 'ell', 'six', 'tee'].map((kind, i) => {
    const m = new T.Group();
    group.add(m);
    k.put(m, slab(kind, 0.06), mat.accent, 0, 0, 0, false);
    const h = MACHINES[kind](m);
    k.put(m, slab(kind, h), mat.body, 0, 0.06, 0).scale.set(0.9, 1, 0.9);
    const home = spot(-X, i);
    return { kind, obj: m, home: () => home, r: 0.7 };
  });
  const count = () => slots.filter((s) => s.item).length;
  const say = (text) => k.say('relocation', { text, button: count() === 6 ? 'Move them back' : 'Move one for me', done: count() === 6 });
  const START = 'Every machine has its own footprint. Drag each one to the floor mark it fits in the new factory.';
  const game = carry({
    group, items, slots, lift: 0.5, plane: () => ({ point: new T.Vector3(0, 0.9, 0), normal: new T.Vector3(0, 1, 0) }),
    test: (item, slot) => item.kind === slot.kind || `It does not fit. That mark is for ${NAME[slot.kind]}, and you are holding ${NAME[item.kind]}.`,
    missed: (why) => say(why),
    placed: (item) => say(count() === 6 ? 'A perfect fit. All 6 modules are in place and the new factory is running.' : `Yes, ${NAME[item.kind]} fits. ${count()} of 6 in place.`),
  });
  say(START);
  return {
    group,
    parts: { items, slots }, demo: (p) => items[0].home().clone().lerp(slots[1].pos, p).setY(TOP + 0.4 + Math.sin(p * Math.PI) * 0.6), over: game.over, grab: game.grab, drag: game.drag, drop: game.drop,
    act() { if (count() === 6) { game.reset(); say(START); } else game.help(); },
    update(t, dt, still) {
      game.update(dt, still);
      // A machine that travels by itself rises over the gap.
      items.forEach((i) => { if (!still && game.held !== i) i.obj.position.y += Math.min(0.9, Math.abs(i.off.x) * 0.22); });
      const n = count();
      const rate = still ? 1e6 : 5;
      for (let i = 0; i < 6; i++) {
        old[i].emissiveIntensity = damp(old[i].emissiveIntensity, i < 6 - n ? 0.55 : 0, rate, dt);
        next[i].emissiveIntensity = damp(next[i].emissiveIntensity, i < n ? 0.9 : 0, rate, dt);
      }
      slots.forEach((s) => k.glow(s.mark, !s.item, game.hover === s, game.held, t, still));
    },
  };
}

// ---- Uppsala: the cathedral, and weather that changes its mind ---------------
const WEATHER = {
  Snow: { sky: '#181b21', sun: '#dfe8f5', power: 0.85, roof: '#dfe4ea', panes: 0.9, text: 'Snow. The cathedral is at its best like this.' },
  Rain: { sky: '#12161c', sun: '#a9bccf', power: 0.5, roof: '#17191e', panes: 1.1, text: 'Rain. Never trust the forecast, always bring a jacket.' },
  Sunshine: { sky: '#211f1f', sun: '#ffe2b8', power: 2.5, roof: '#34333a', panes: 0, text: 'Sunshine. Everyone in Uppsala is outside now.' },
  Autumn: { sky: '#1d1918', sun: '#ffc795', power: 1.15, roof: '#2a2626', panes: 0.5, text: 'Autumn. Wind and leaves, all the way to class.' },
};
function uppsala(k) {
  const group = new T.Group();
  const { mat } = k;
  const ground = mat.base.clone();
  const roof = mat.base.clone();
  k.box(group, 6.8, TOP, 6, ground, 0.2, 0, -0.75);
  const pane = k.lamp();
  pane.emissiveIntensity = 0.9;
  const c = new T.Group();
  c.position.set(0, TOP, -0.7);
  c.rotation.y = 0.15;
  group.add(c);
  // Nave and side aisles.
  k.box(c, 1.5, 2.3, 3.9, mat.body, 0, 0, -1.0);
  const gable = new T.Shape();
  gable.moveTo(-0.8, 0); gable.lineTo(0, 1.2); gable.lineTo(0.8, 0); gable.closePath();
  k.put(c, new T.ExtrudeGeometry(gable, { depth: 3.95, bevelEnabled: false }), roof, 0, 2.3, -2.95);
  [-1, 1].forEach((s) => {
    k.box(c, 0.6, 1.2, 3.4, mat.body, s * 1.05, 0, -1.2);
    k.box(c, 0.66, 0.05, 3.44, roof, s * 1.06, 1.2, -1.2);
    for (let i = 0; i < 5; i++) {
      k.box(c, 0.12, 1.45, 0.12, mat.body, s * 1.38, 0, -2.75 + i * 0.75);
      if (i < 4) k.box(c, 0.02, 0.6, 0.2, pane, s * 1.355, 0.35, -2.375 + i * 0.75, false);
      if (i < 4) k.box(c, 0.02, 0.55, 0.2, pane, s * 0.755, 1.5, -2.375 + i * 0.75, false);
    }
    // Towers in three stages, with slender spires.
    [1.35, 1.2, 1.1].reduce((y, h, i) => {
      const size = 0.98 - i * 0.05;
      k.box(c, size, h, size, mat.body, s * 0.98, y, 0.9);
      [-0.15, 0.15].forEach((x) => k.box(c, 0.11, 0.66, 0.02, pane, s * 0.98 + x, y + 0.3, 0.9 + size / 2, false));
      return y + h;
    }, 0);
    k.put(c, new T.ConeGeometry(0.56, 2.5, 8), roof, s * 0.98, 4.9, 0.9).rotation.y = Math.PI / 8;
    k.box(c, 0.02, 0.42, 0.02, mat.accent, s * 0.98, 6.1, 0.9, false);
    k.box(c, 0.16, 0.02, 0.02, mat.accent, s * 0.98, 6.36, 0.9, false);
  });
  k.box(c, 0.98, 2.6, 0.5, mat.body, 0, 0, 1.0);
  k.box(c, 0.4, 0.85, 0.02, mat.dark, 0, 0, 1.25);
  k.cyl(c, 0.27, 0.02, pane, 0, 1.75, 1.25).rotation.x = Math.PI / 2;
  k.sign(group, 'uppsala-university', 1.05, 2.45, TOP + 0.72, 1.7, mat.paper, 0.16);

  const rnd = (a) => (Math.random() - 0.5) * a;
  const wide = () => 1.5 + rnd(9); // keeps the weather over the model, off the text
  const n = k.q.snow;
  // Snow
  const flakes = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) flakes.set([wide(), Math.random() * 8.5, rnd(11)], i * 3);
  const snowGeo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(flakes, 3));
  const snow = new T.Points(snowGeo, new T.PointsMaterial({ color: '#ffffff', size: 0.075, transparent: true, opacity: 0.85 }));
  // Rain: short slanted lines
  const drops = new Float32Array(n * 6);
  const wet = (i, x, y, z) => drops.set([x, y, z, x - 0.05, y - 0.38, z], i * 6);
  for (let i = 0; i < n; i++) wet(i, wide(), Math.random() * 8.5, rnd(11));
  const rainGeo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(drops, 3));
  const rain = new T.LineSegments(rainGeo, new T.LineBasicMaterial({ color: '#b9d0e8', transparent: true, opacity: 0.45 }));
  // Leaves, in the air and on the ground
  const M = k.q.low ? 90 : 170;
  const leaf = new T.Shape();
  leaf.moveTo(-0.09, 0); leaf.quadraticCurveTo(0, 0.075, 0.1, 0); leaf.quadraticCurveTo(0, -0.075, -0.09, 0);
  const seeds = Array.from({ length: M }, (_, i) => ({ x: wide(), y: i % 3 ? Math.random() * 6 : TOP + 0.02, z: i % 3 ? rnd(9) : rnd(5.6) - 0.75, a: Math.random() * 6, v: 0.7 + Math.random() * 0.8, ground: i % 3 === 0 }));
  const leafAt = (o, i) => {
    const s = seeds[i];
    if (s.ground) { o.position.set(0.2 + (s.x - 1.5) * 0.7, s.y, s.z); o.rotation.set(-Math.PI / 2, 0, s.a); return; }
    o.position.set(s.x, s.y, s.z);
    o.rotation.set(s.a * 1.3, s.a, s.a * 0.7);
  };
  const leaves = k.many(group, new T.ShapeGeometry(leaf), new T.MeshBasicMaterial({ color: '#ffffff', side: 2 }), M, leafAt);
  const TINT = ['#c9764a', '#a8512f', '#d39a5b', '#8a4a30'].map((h) => new T.Color(h));
  seeds.forEach((_, i) => leaves.setColorAt(i, TINT[i % 4]));
  leaves.castShadow = false;
  leaves.userData.skip = true;
  // A low sun
  const disc = k.put(group, new T.SphereGeometry(0.42, 32, 20), new T.MeshBasicMaterial({ color: '#ffe6bd', toneMapped: false, fog: false }), -2.7, 5.4, -2.4);
  disc.castShadow = false;
  group.add(snow, rain);
  const FALL = { Snow: snow, Rain: rain, Sunshine: disc, Autumn: leaves };

  const names = Object.keys(WEATHER);
  let now = 'Snow';
  let w = WEATHER.Snow;
  const light = { pos: new T.Vector3(-7, 9, 8), color: new T.Color(w.sun), power: w.power };
  const sky = new T.Color(w.sky);
  const to = { roof: new T.Color(), ground: new T.Color(), sun: new T.Color(), sky: new T.Color() };
  const set = (name, text) => {
    now = name;
    w = WEATHER[name];
    to.roof.set(w.roof);
    to.ground.set(name === 'Snow' ? '#aeb4bd' : name === 'Rain' ? '#14161b' : '#1d1d22');
    to.sun.set(w.sun);
    to.sky.set(w.sky);
    names.forEach((x) => { FALL[x].visible = x === name; });
    k.say('uppsala', { text: text || w.text, picks: names, on: name, button: 'Surprise me' });
  };
  set('Snow', 'Pick the weather. In Uppsala you may get all four in one week.');
  const change = () => { const rest = names.filter((x) => x !== now); set(rest[Math.floor(Math.random() * rest.length)]); };
  return {
    group, light, sky,
    pick: (name) => set(name),
    over: (view) => view.hits(c),
    tap: (view) => { if (view.hits(c)) change(); },
    act: change,
    update(t, dt, still) {
      const p = still ? 1 : 1 - Math.exp(-3 * dt);
      roof.color.lerp(to.roof, p);
      ground.color.lerp(to.ground, p);
      light.color.lerp(to.sun, p);
      sky.lerp(to.sky, p);
      light.power = lerp(light.power, w.power, p);
      pane.emissiveIntensity = lerp(pane.emissiveIntensity, w.panes, p);
      ground.roughness = roof.roughness = lerp(roof.roughness, now === 'Rain' ? 0.22 : 0.7, p);
      if (still) return;
      if (now === 'Snow') {
        for (let i = 0; i < n; i++) {
          flakes[i * 3 + 1] -= dt * (0.35 + (i % 5) * 0.07);
          flakes[i * 3] += Math.sin(t + i) * dt * 0.1;
          if (flakes[i * 3 + 1] < 0.15) flakes[i * 3 + 1] = 8.5;
        }
        snowGeo.attributes.position.needsUpdate = true;
      } else if (now === 'Rain') {
        for (let i = 0; i < n; i++) {
          let y = drops[i * 6 + 1] - dt * (8 + (i % 5));
          if (y < 0.4) y = 8.5;
          wet(i, drops[i * 6], y, drops[i * 6 + 2]);
        }
        rainGeo.attributes.position.needsUpdate = true;
      } else if (now === 'Autumn') {
        const gust = 1.3 + Math.sin(t * 0.7) * 0.8;
        seeds.forEach((s, i) => {
          if (s.ground) return;
          s.x += dt * s.v * gust;
          s.y += dt * (Math.sin(t * 1.7 + i) * 0.5 - 0.28);
          s.a += dt * s.v * 2;
          if (s.x > 6 || s.y < 0.15) { s.x = s.x > 6 ? -3 : s.x; s.y = 1 + Math.random() * 5; }
          leaves.userData.place(i, leafAt);
        });
        leaves.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export const CHAPTERS = { club, software, startup, safety, operations, maintenance, relocation, uppsala };
