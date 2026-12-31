// Everything you are likely to tune lives here. Text lives in index.html.

// SWAP IN YOUR OWN 3D MODELS HERE
// Give any stop a .glb or .gltf file, e.g. software: 'assets/laptop.glb'.
// It replaces the built-in model at that stop. Leave null to keep the built-in.
export const MODELS = {
  club: null, software: null, startup: null, safety: null, operations: null,
  maintenance: null, relocation: null, uppsala: null,
};

// THE JOURNEY, in order. Names match data-stop="..." in index.html.
//   sky    background colour. The same charcoal all the way, for a calm look.
//   sun    light colour, and power its strength
//   az, el camera angle in degrees; dist = the closest
//          the camera may come. On smaller screens it moves back until the model fits.
export const STOPS = [
  { name: 'start',       sky: '#141418', sun: '#f3f5fa', power: 2.7, az: -9, el: 4,  dist: 12.5 },
  { name: 'club',        sky: '#141418', sun: '#f3f5fa', power: 2.7, az: 16,  el: 27, dist: 18 },
  { name: 'software',    sky: '#141418', sun: '#f3f5fa', power: 2.7, az: -24, el: 20, dist: 16.5 },
  { name: 'startup',     sky: '#141418', sun: '#f3f5fa', power: 2.7, az: 10,  el: 11, dist: 18 },
  { name: 'safety',      sky: '#141418', sun: '#f3f5fa', power: 2.7, az: 10,  el: 23, dist: 18 },
  { name: 'operations',  sky: '#141418', sun: '#f3f5fa', power: 2.7, az: 30, el: 22, dist: 18 },
  { name: 'maintenance', sky: '#141418', sun: '#f3f5fa', power: 2.7, az: -14,  el: 15, dist: 17.5 },
  { name: 'relocation',  sky: '#141418', sun: '#f3f5fa', power: 2.7, az: 16, el: 30, dist: 25 },
  { name: 'uppsala',     sky: '#141418', sun: '#f3f5fa', power: 2.7, az: -20,  el: 14, dist: 19.5 },
];

// THE GAMES: words you may want to change. The games themselves are in js/games.js.
export const FIND = {
  start: 'I am sitting somewhere in this hall. Tap a seat: the warmer its colour, the closer you are.',
  end: 'From one of 500 members to Vice President.',
};
// Each line prints a greeting. file is the ending shown once the answer is right.
export const HELLO = [
  { language: 'Python', file: 'py', code: 'print("Hello, world")' },
  { language: 'Java', file: 'java', code: 'System.out.println("Hello, world");' },
  { language: 'JavaScript', file: 'js', code: 'console.log("Hello, world");' },
];
// Who fits which job. icon is one of design, code, camera, mic.
export const MATCH = [
  { person: 'Graphic designer', job: 'Logo for a café', icon: 'design' },
  { person: 'Web developer', job: 'Build a web shop', icon: 'code' },
  { person: 'Photographer', job: 'Product photos', icon: 'camera' },
  { person: 'Singer', job: 'Song for an event', icon: 'mic' },
];

// Portrait or very narrow screens put the text under the model. Everything else,
// also a phone on its side, puts them next to each other. css/site.css uses the same line.
export const STACKED = '(max-width: 559px), (max-aspect-ratio: 115/100)';

export function pickQuality() {
  const narrow = matchMedia('(max-width: 820px)').matches;
  const low = narrow || (navigator.hardwareConcurrency || 4) <= 2;
  return {
    low,
    maxDpr: 2,                // cap on device pixel ratio
    minDpr: 1,                // adaptive scaling never goes below this
    shadow: low ? 1024 : 2048,
    detail: low ? 5 : 6,      // roundness of the small figures
    snow: low ? 140 : 420,
  };
}
