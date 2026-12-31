// The kit every model is built with, and the portrait at the start.
// The chapters and their games are in games.js. The models are drawn like
// architectural studies: graphite volumes, fine ivory edges, and steel blue only
// where the eye should go.
import * as T from '../vendor/three.js';
import { CHAPTERS } from './games.js';

const { damp } = T.MathUtils;
const TOP = 0.12; // upper surface of the base slab

export function createKit(q) {
  // Faces sit a hair behind their edges, so the lines stay crisp.
  const std = (color, roughness, metalness = 0, extra = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...extra });
  const mat = {
    body: std('#3a3a41', 0.62, 0.1),
    base: std('#1d1d22', 0.7, 0.1),
    dark: std('#17171b', 0.45, 0.2),
    glass: std('#23252c', 0.14, 0.65),
    accent: std('#8fadcc', 0.35, 0.55),
    seat: std('#b5afa5', 0.65),
    paper: std('#f3efe8', 0.7),
  };
  const edge = (color, opacity) => new T.LineBasicMaterial({ color, transparent: true, opacity });
  const ink = edge('#efe8dc', 0.5);
  const accentInk = edge('#b9d0e8', 0.8);

  // Small repeated boxes draw their edges in the shader, so 100 cost one call.
  const outlined = (material) => {
    const m = material.clone();
    m.defines = { ...m.defines, USE_UV: '' };
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 px = fwidth(vUv);
        vec2 e = min(vUv, 1.0 - vUv) / px;
        float line = (1.0 - smoothstep(0.4, 1.3, min(e.x, e.y))) * clamp(1.0 - 5.0 * max(px.x, px.y), 0.0, 1.0);
        outgoingLight = mix(outgoingLight, vec3(0.84, 0.79, 0.7), line * 0.42);
        #include <opaque_fragment>`);
    };
    return m;
  };

  const seg = q.low ? 48 : 96;
  const slab = (w, h, d, y, z) => new T.BoxGeometry(w, h, d).translate(0, y, z);
  const chair = T.mergeGeometries([slab(0.13, 0.03, 0.12, 0.08, 0), slab(0.13, 0.14, 0.02, 0.15, -0.06)]);
  const loads = []; // logos still loading
  const labels = []; // drawn text, drawn again once the typeface is ready
  let face = null;
  const portrait = () => (face ??= new T.TextureLoader().loadAsync('assets/portrait.jpg').then((t) => {
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }));
  // A centred crop of the square photo, so it is never stretched.
  const portraitPlane = (w, h) => {
    const geo = new T.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.485 + (uv.getX(i) - 0.5) * (w / h));
    return geo;
  };

  const put = (parent, geo, material, x = 0, y = 0, z = 0, lines = material.isMeshStandardMaterial) => {
    const m = new T.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    if (lines) {
      const l = new T.LineSegments(new T.EdgesGeometry(geo, 28), material === mat.accent ? accentInk : ink);
      l.raycast = () => {};
      m.add(l);
    }
    parent.add(m);
    return m;
  };
  const box = (p, w, h, d, m, x = 0, y = 0, z = 0, lines) => put(p, new T.BoxGeometry(w, h, d), m, x, y + h / 2, z, lines);
  return {
    q, mat, chair, put, box, loads, labels, outlined, accentInk, portrait, portraitPlane,
    // Set by scene.js: say() writes to the text panel, wake() asks for a new frame.
    say() {}, wake() {},
    after(ms, fn) { setTimeout(() => { fn(); this.wake(); }, ms); },
    lamp: () => new T.MeshStandardMaterial({ color: '#23252c', emissive: '#e6e9ee', emissiveIntensity: 0, roughness: 0.35 }),
    // A flat panel with drawn text: draw(context, width, height). Call redraw() after a change.
    text: (p, w, h, x, y, z, draw, res) => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * res);
      canvas.height = Math.round(h * res);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      const m = put(p, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false }), x, y, z);
      m.castShadow = m.receiveShadow = false;
      m.redraw = () => {
        const c = canvas.getContext('2d');
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.textBaseline = 'alphabetic';
        draw(c, canvas.width, canvas.height);
        map.needsUpdate = true;
      };
      labels.push(m);
      return m;
    },
    // The outline that shows where a piece belongs. glow() lights it up.
    glowMaterial: () => new T.MeshBasicMaterial({ color: '#b9d6f2', transparent: true, toneMapped: false }),
    mark: (p, geo, pos) => {
      const l = new T.LineSegments(new T.EdgesGeometry(geo, 28), new T.LineBasicMaterial({ color: '#b9d6f2', transparent: true, toneMapped: false }));
      l.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: '#9fbad6', transparent: true, opacity: 0.16, depthWrite: false })));
      l.position.copy(pos);
      p.add(l);
      return l;
    },
    frame(p, w, h, d, pos) { return this.mark(p, new T.BoxGeometry(w, h, d), pos); },
    glow: (mark, open, hover, held, t, still) => {
      mark.visible = !!open;
      mark.material.opacity = hover || held ? 1 : still ? 0.8 : 0.75 + Math.sin(t * 2.4) * 0.25;
      mark.scale.setScalar(hover ? 1.08 : 1);
    },
    // A flat sign with an original logo from assets/logos. w is the logo width.
    sign: (p, file, w, x, y, z, plate = null, pad = 0.16) => {
      const g = new T.Group();
      g.position.set(x, y, z);
      p.add(g);
      const logo = put(g, new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, toneMapped: false }), 0, 0, 0.03);
      logo.castShadow = logo.receiveShadow = false;
      logo.visible = false;
      loads.push(new T.TextureLoader().loadAsync(`assets/logos/${file}.png`).then((t) => {
        t.colorSpace = T.SRGBColorSpace;
        t.anisotropy = 8;
        const h = (w * t.image.height) / t.image.width;
        logo.material.map = t;
        logo.scale.set(w, h, 1);
        logo.visible = true;
        if (plate) put(g, new T.BoxGeometry(w + pad * 2, h + pad * 2, 0.04), plate, 0, 0, 0, false);
      }).catch(() => {}));
      return g;
    },
    // For box, cyl: y is the underside, so things stand on what is below them.
    cyl: (p, r, h, m, x = 0, y = 0, z = 0, r2 = r, s = seg) =>
      put(p, new T.CylinderGeometry(r2, r, h, s), m, x, y + h / 2, z),
    many: (p, geo, m, count, place) => {
      const mesh = new T.InstancedMesh(geo, m, count);
      const o = new T.Object3D();
      mesh.userData.place = (i, fn) => {
        o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
        fn(o, i); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      };
      for (let i = 0; i < count; i++) mesh.userData.place(i, place);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      p.add(mesh);
      return mesh;
    },
    // The slim slab every study stands on.
    plinth: (p, w = 8.4, d = 6.4, x = 0, z = 0) => box(p, w, TOP, d, mat.base, x, 0, z),
  };
}

// ---- Start: the portrait in a plain, slim frame --------------------------
function start(k) {
  const group = new T.Group();
  const W = 3.3;
  const H = 4.1;
  k.box(group, W + 0.12, H + 0.12, 0.1, k.mat.accent, 0, 0.14, 0, false);
  const geo = k.portraitPlane(W, H);
  const photo = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, fog: false });
  // Reads a finer version of the photo than the default, so it stays crisp in the frame.
  photo.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\ndiffuseColor *= texture2D(map, vMapUv, -0.8);\n#endif');
  };
  k.put(group, geo, photo, 0, 0.2 + H / 2, 0.056).castShadow = false;
  const ready = k.portrait().then((t) => {
    photo.map = t;
    photo.needsUpdate = true;
  }).catch(() => { photo.color.set('#b9aea4'); });
  return { group, ready, update() {}, act() {} };
}

export const BUILDERS = { start, ...CHAPTERS };

// Puts a GLB/glTF file on a slab in place of a built-in model.
export async function loadModel(url, k) {
  const { GLTFLoader } = await import('../vendor/gltf-loader.js');
  const { scene } = await new GLTFLoader().loadAsync(url);
  const box = new T.Box3().setFromObject(scene);
  const size = box.getSize(new T.Vector3());
  const mid = box.getCenter(new T.Vector3());
  const s = 5.5 / Math.max(size.x, size.y, size.z);
  scene.scale.setScalar(s);
  scene.position.set(-mid.x * s, TOP - box.min.y * s, -mid.z * s);
  scene.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const group = new T.Group();
  k.plinth(group);
  group.add(scene);
  let spin = 0;
  return { group, update(t, dt) { scene.rotation.y = damp(scene.rotation.y, spin, 3, dt); }, act() { spin += Math.PI / 2; } };
}
