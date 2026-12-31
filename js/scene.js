// Renderer, light, the blue line, the scroll-driven camera and the frame loop.
import * as T from '../vendor/three.js';
import { MODELS, STACKED, STOPS } from './config.js';
import { BUILDERS, createKit, loadModel } from './stops.js';

const { damp, lerp, clamp, degToRad } = T.MathUtils;
const smooth = (t) => t * t * (3 - 2 * t);
const GAP = 21; // distance between stops
const FOV = 30;

export async function createScene({ canvas, quality: q, still, onProgress, onStop, onSay }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  scene.fog = new T.Fog('#ffffff', 22, 62);
  const camera = new T.PerspectiveCamera(FOV, 1, 0.5, 200);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture; // baked once
  scene.environmentIntensity = 0.3;
  pmrem.dispose();
  const ambient = new T.HemisphereLight('#ffffff', '#8d8088', 0.25);
  const sun = new T.DirectionalLight('#ffffff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(ambient, sun, sun.target);

  // The floor only shows shadows, so it melts into the sky colour.
  const floor = new T.Mesh(new T.PlaneGeometry(400, 400), new T.ShadowMaterial({ opacity: 0.5, color: '#000000' }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  onProgress(0.3);

  let dirty = true;
  // ---- Stops ----
  const kit = createKit(q);
  kit.say = onSay;
  kit.wake = () => { dirty = true; };
  const stops = [];
  for (const [i, s] of STOPS.entries()) {
    const model = MODELS[s.name] ? await loadModel(MODELS[s.name], kit) : BUILDERS[s.name](kit);
    const pos = new T.Vector3(i === 0 ? 0 : i % 2 ? -5 : 5, 0, -i * GAP);
    model.group.position.copy(pos);
    model.group.rotation.y = degToRad(s.az) * 0.35;
    scene.add(model.group);
    // lookY: the height the camera looks at, for the portrait, the models and the spires
    const lookY = i === 0 ? 2.3 : i === STOPS.length - 1 ? 2.45 : 1.35;
    stops.push({ ...s, model, pos, lookY, fit: { dist: s.dist, x: 0, y: 0 }, skyColor: new T.Color(s.sky), sunColor: new T.Color(s.sun) });
    onProgress(0.3 + (0.5 * (i + 1)) / STOPS.length);
  }

  // ---- The fine blue line that joins the stops ----
  const knots = stops.flatMap((s, i) => {
    if (i === 0) return [new T.Vector3(1.5, 0.05, 2.6), new T.Vector3(5.6, 0.05, -4)];
    const side = Math.sign(s.pos.x);
    return [
      new T.Vector3(s.pos.x + side * 0.6, 0.05, s.pos.z + 5),
      new T.Vector3(s.pos.x + side * 6.4, 0.05, s.pos.z - 2),
    ];
  });
  const curve = new T.CatmullRomCurve3(knots);
  const path = new T.Mesh(new T.TubeGeometry(curve, q.low ? 260 : 520, 0.014, 6), new T.MeshBasicMaterial({ color: '#7f9dbd' }));
  path.material.transparent = true;
  scene.add(path);

  const now = { u: 0 };
  let want = 0;
  let anchors = [];
  let width = 1;
  let height = 1;
  const layout = matchMedia(STACKED); // text under the model instead of beside it
  let stacked = layout.matches;
  let dpr = Math.min(devicePixelRatio || 1, q.maxDpr);
  let current = -1;
  let covered = false;
  let first = true;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const orbit = { yaw: 0, pitch: 0, ty: 0, tp: 0 }; // t = target
  const sky = new T.Color();
  scene.background = sky;
  const covers = [...document.querySelectorAll('[data-covers]')];

  // ---- Fitting: each model gets the space its text leaves free, on any screen ----
  // The corners of every part of a model, relative to the point the camera looks at.
  function outline(s) {
    const points = [];
    const box = new T.Box3();
    s.model.group.updateWorldMatrix(true, true);
    s.model.group.traverse((o) => {
      if (!o.isMesh || o.userData.skip) return;
      box.setFromObject(o);
      for (let c = 0; c < 8; c++) {
        points.push(new T.Vector3(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z)
          .sub(s.pos).setY((c & 2 ? box.max.y : box.min.y) - s.lookY));
      }
    });
    return points;
  }

  // The part of the screen beside (or, when stacked, above) the text.
  const hand = document.querySelector('#hand');
  let handClock = 0;
  function freeSpace(copy, isStart) {
    // Text taller than the screen is pinned by its last line, so nothing is cut off.
    copy.style.top = `${Math.min(0, innerHeight - copy.offsetHeight)}px`;
    const c = copy.getBoundingClientRect();
    const pad = Math.max(12, Math.min(width, height) * 0.03);
    const top = document.querySelector('header').offsetHeight + (isStart ? 0 : pad / 2);
    if (stacked) {
      const text = copy.firstElementChild.getBoundingClientRect().top - c.top + Math.min(0, innerHeight - c.height);
      return { x0: pad, x1: width - pad, y0: top, y1: Math.max(top + 90, text - pad) };
    }
    const trail = document.querySelector('.trail');
    const y1 = innerHeight - (trail.offsetHeight ? trail.offsetHeight + 34 : pad);
    return c.left > width - c.right
      ? { x0: pad, x1: c.left - pad * 1.5, y0: top, y1 }
      : { x0: c.right + pad * 1.5, x1: width - pad, y0: top, y1 };
  }

  // The distance at which the model fills that space, and the shift that centres it there.
  function fitStop(s, area) {
    if (!s.points) return s.fit;
    const az = degToRad(s.az);
    const el = degToRad(s.el);
    const right = new T.Vector3(Math.cos(az), 0, -Math.sin(az));
    const back = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const up = back.clone().cross(right);
    const flat = s.points.map((p) => [p.dot(right), p.dot(up), p.dot(back)]);
    const focal = height / 2 / Math.tan(degToRad(FOV / 2));
    const bounds = (dist) => flat.reduce((b, [x, y, z]) => {
      const k = focal / Math.max(1, dist - z);
      return [Math.min(b[0], x * k), Math.max(b[1], x * k), Math.min(b[2], y * k), Math.max(b[3], y * k)];
    }, [1e9, -1e9, 1e9, -1e9]);
    let lo = s.dist;
    let hi = 160;
    const fits = (b) => b[1] - b[0] <= area.x1 - area.x0 && b[3] - b[2] <= area.y1 - area.y0;
    if (fits(bounds(lo))) hi = lo;
    for (let i = 0; i < 18 && hi - lo > 0.02; i++) {
      const mid = (lo + hi) / 2;
      if (fits(bounds(mid))) hi = mid; else lo = mid;
    }
    const b = bounds(hi);
    return {
      dist: hi,
      x: width / 2 + (b[0] + b[1]) / 2 - (area.x0 + area.x1) / 2,
      y: height / 2 - (b[2] + b[3]) / 2 - (area.y0 + area.y1) / 2,
    };
  }

  function measure() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    stacked = layout.matches;
    renderer.setPixelRatio(drawn);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    anchors = stops.map((s) => {
      const section = document.querySelector(`[data-stop="${s.name}"]`);
      s.fit = fitStop(s, freeSpace(section.querySelector('.copy'), s === stops[0]));
      const r = section.getBoundingClientRect();
      const half = Math.min(r.height, innerHeight) / 2;
      return { from: r.top + scrollY + half, to: r.bottom + scrollY - half };
    });
    readScroll();
  }

  // Turns scroll position into u: 0 = start, 1 = first stop, and so on.
  function readScroll() {
    const y = scrollY + innerHeight / 2;
    let i = anchors.findIndex((a) => a.from > y);
    if (i === -1) i = anchors.length;
    const a = Math.max(0, i - 1);
    const b = Math.min(anchors.length - 1, i);
    const span = anchors[b].from - anchors[a].to;
    const t = span > 0 && a !== b ? clamp(((y - anchors[a].to) / span - 0.12) / 0.76, 0, 1) : 0;
    want = a + (still ? Math.round(t) : t);
    covered = covers.some((el) => {
      const r = el.getBoundingClientRect();
      return r.top <= 0 && r.bottom >= innerHeight;
    });
    dirty = true;
  }

  // ---- Drag a piece to play, drag anywhere else to look around ----
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  let start = null;
  const spot = new T.Vector3();
  // What the pointer sees; the games in games.js use it to find their pieces.
  const view = {
    x: 0, y: 0,
    toScreen: (p) => { spot.copy(p).project(camera); return { x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height }; },
    unit: (p) => height / 2 / Math.tan(degToRad(FOV / 2)) / camera.position.distanceTo(p), // pixels per unit of length
    hits: (o) => ray.intersectObject(o, true).length > 0,
    // Where the pointer meets a plane, given and returned in the group's own space.
    onPlane(group, plane) {
      const { point, normal } = plane(group.worldToLocal(camera.position.clone()).normalize());
      const from = group.worldToLocal(ray.ray.origin.clone());
      const dir = group.worldToLocal(ray.ray.origin.clone().add(ray.ray.direction)).sub(from);
      const d = dir.dot(normal);
      const s = Math.abs(d) < 1e-4 ? -1 : point.sub(from).dot(normal) / d;
      return s > 0 ? from.addScaledVector(dir, s) : null;
    },
  };
  const aim = (e) => {
    view.x = e.clientX;
    view.y = e.clientY;
    ndc.set((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2);
    ray.setFromCamera(ndc, camera);
    return view;
  };
  const model = () => (current >= 0 && Math.abs(now.u - current) < 0.3 ? stops[current].model : {});
  document.querySelectorAll('[data-stop]').forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('a,button,input,.copy')) return;
      start = { x: e.clientX, y: e.clientY, yaw: orbit.ty, pitch: orbit.tp, moved: false, piece: !!model().grab?.(aim(e)) };
      if (start.piece) model().played = true;
      dirty = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!start) {
        if (e.pointerType === 'mouse') el.classList.toggle('over', !e.target.closest('.copy') && !!model().over?.(aim(e)));
        return;
      }
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > (e.pointerType === 'touch' ? 9 : 5)) start.moved = true;
      if (start.piece) { if (start.moved) model().drag(aim(e)); dirty = true; return; }
      orbit.ty = start.yaw + dx * 0.006;
      if (e.pointerType !== 'touch') orbit.tp = clamp(start.pitch + dy * 0.004, -0.25, 0.7);
      dirty = true;
    });
    const end = (e) => {
      if (start?.piece) model().drop?.(start.moved);
      else if (start && !start.moved && e.type === 'pointerup') { const m = model(); if (m.over?.(aim(e))) m.played = true; m.tap?.(view); }
      dirty = true;
      start = null;
      el.classList.remove('dragging');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // A finger that holds a piece moves the piece, not the page.
    el.addEventListener('touchstart', (e) => { if (start?.piece && e.cancelable) e.preventDefault(); }, { passive: false });
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / width) * 2 - 1;
    pointer.y = (e.clientY / height) * 2 - 1;
  }, { passive: true });

  // ---- A small hand shows the first move of a game until the visitor plays ----
  function guide(dt) {
    const m = stops[current]?.model;
    const on = !still && m?.demo && !m.played && !start && Math.abs(now.u - current) < 0.02;
    handClock = on ? handClock + dt : -0.6;
    const p = (handClock % 2.8) / 2.8;
    const o = handClock < 0 ? 0 : clamp(Math.min(p / 0.12, (0.94 - p) / 0.12), 0, 1);
    hand.style.opacity = o;
    if (!o) return;
    const at = view.toScreen(m.group.localToWorld(m.demo(smooth(clamp((p - 0.2) / 0.55, 0, 1)))));
    hand.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) scale(${p < 0.2 || p > 0.78 ? 1 : 0.88})`;
  }

  // ---- Frame ----
  const look = new T.Vector3();
  const mood = new T.Vector3();
  let clock = 0;
  let skyHex = '';
  let last = performance.now();
  let slow = 0;
  let frames = 0;

  function draw(dt) {
    now.u = still || first ? want : damp(now.u, want, 4, dt);
    first = false;
    const i = Math.min(Math.floor(now.u), stops.length - 1);
    const a = stops[i];
    const b = stops[Math.min(i + 1, stops.length - 1)];
    const raw = now.u - i;
    const t = smooth(raw);
    const near = Math.round(now.u);
    if (near !== current) {
      current = near;
      orbit.ty = orbit.tp = 0;
      stops[near].model.arrive?.();
      onStop(stops[near].name);
    }
    orbit.yaw = damp(orbit.yaw, orbit.ty, still ? 1e6 : 6, dt);
    orbit.pitch = damp(orbit.pitch, orbit.tp, still ? 1e6 : 6, dt);
    pointer.sx = still ? 0 : damp(pointer.sx, pointer.x, 3, dt);
    pointer.sy = still ? 0 : damp(pointer.sy, pointer.y, 3, dt);

    // Camera: orbit the current stop, rise a little while travelling.
    const rise = Math.sin(raw * Math.PI);
    const az = degToRad(lerp(a.az, b.az, t)) - orbit.yaw - pointer.sx * 0.08;
    const el = clamp(degToRad(lerp(a.el, b.el, t) + rise * 9) + orbit.pitch + pointer.sy * 0.04, 0.05, 1.3);
    const dist = lerp(a.fit.dist, b.fit.dist, t) * (1 + rise * 0.4);
    look.lerpVectors(a.pos, b.pos, t);
    look.y = lerp(a.lookY, b.lookY, t);
    camera.position.set(
      look.x + Math.sin(az) * Math.cos(el) * dist,
      look.y + Math.sin(el) * dist,
      look.z + Math.cos(az) * Math.cos(el) * dist,
    );
    camera.lookAt(look);
    camera.setViewOffset(width, height, lerp(a.fit.x, b.fit.x, t), lerp(a.fit.y, b.fit.y, t), width, height);

    // Sky, fog and light blend from one stop to the next.
    const mix = smooth(clamp((raw - 0.25) / 0.5, 0, 1));
    sky.lerpColors(a.skyColor, b.skyColor, mix);
    scene.fog.color.copy(sky);
    // Haze hides the next stop while you read, and lifts as you travel.
    scene.fog.near = dist + 3 + rise * 7;
    scene.fog.far = dist + 9 + rise * 38;
    sun.color.lerpColors(a.sunColor, b.sunColor, mix);
    sun.intensity = lerp(a.power, b.power, mix);
    sun.position.set(look.x - lerp(7, -6, now.u / (stops.length - 1)), 11, look.z + 8);
    // Chapters with their own sun or weather take over the light while you are there.
    stops.forEach((s, n) => {
      const { light, sky: tint } = s.model;
      const near = light ? smooth(clamp(1 - Math.abs(n - now.u) * 2.5, 0, 1)) : 0;
      if (!near) return;
      sun.position.lerp(mood.copy(look).add(light.pos), near);
      sun.color.lerp(light.color, near);
      sun.intensity *= lerp(1, light.power, near);
      if (tint) { sky.lerp(tint, near); scene.fog.color.copy(sky); }
    });
    const hex = `#${sky.getHexString()}`;
    if (hex !== skyHex) document.documentElement.style.setProperty('--now', skyHex = hex);
    sun.target.position.copy(look);

    // When stacked, the text sits over the path, so it only shows while travelling.
    const show = stacked ? smooth(clamp((rise - 0.2) / 0.5, 0, 1)) : 1;
    path.material.opacity = show;
    path.visible = show > 0.01;

    // Only the stops near the camera are drawn and animated.
    stops.forEach((s, n) => {
      s.model.group.visible = n >= Math.floor(now.u + 0.03) && n <= i + 2;
      if (Math.abs(n - now.u) < 1.2) s.model.update(clock, dt, still);
    });
    renderer.render(scene, camera);
    guide(dt);
  }

  // The portrait is always drawn at full sharpness; the journey may use less to stay smooth.
  let drawn = dpr;
  function setSharpness() {
    const target = now.u < 0.03 ? Math.min(devicePixelRatio || 1, q.maxDpr) : dpr;
    if (target === drawn) return;
    drawn = target;
    renderer.setPixelRatio(drawn);
    renderer.setSize(width, height, false);
  }

  // Lowers resolution if the frame rate drops.
  function adapt(ms) {
    if (++frames < 40 || ms > 200) return;
    slow = ms > 21 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 24 && dpr > q.minDpr) {
      dpr = Math.max(q.minDpr, dpr * 0.85);
      slow = frames = 0;
    }
  }
  function loop(t) {
    requestAnimationFrame(loop);
    const ms = t - last;
    last = t;
    if (covered || (still && !dirty)) return;
    const dt = Math.min(ms / 1000, 0.05) || 0.016;
    if (!still) { clock += dt; adapt(ms); }
    dirty = false;
    setSharpness();
    draw(dt);
  }

  addEventListener('scroll', readScroll, { passive: true });
  const ro = new ResizeObserver(measure);
  ro.observe(canvas);
  ro.observe(document.body);
  measure();
  await Promise.all([stops[0].model.ready, ...kit.loads, document.fonts.load('600 40px "Montserrat"').catch(() => {})]);
  kit.labels.forEach((l) => l.redraw());
  stops.forEach((s) => { s.model.update(0, 0, true); s.points = outline(s); s.model.arrive?.(); });
  measure();
  onProgress(0.9);
  stops.forEach((s) => { s.model.group.visible = true; });
  await renderer.compileAsync(scene, camera);
  draw(0.016);
  onProgress(1);
  requestAnimationFrame(loop);

  return {
    act(name, value) { const m = stops.find((s) => s.name === name)?.model; if (m) { m.played = true; m.act?.(value); } dirty = true; },
    // Where the pieces and places of a game are on the screen (for tests).
    parts(name) {
      const { group, parts = {} } = stops.find((s) => s.name === name).model;
      const put = (list = [], at) => list.map((e) => ({ kind: e.kind ?? e.n, ...view.toScreen(group.localToWorld(at(e).clone())) }));
      return { items: put(parts.items, (i) => i.obj.position), slots: put(parts.slots, (s) => s.pos) };
    },
    pick(name, label) { stops.find((s) => s.name === name)?.model.pick?.(label); dirty = true; },
    stats: () => ({ dpr: drawn, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
}
