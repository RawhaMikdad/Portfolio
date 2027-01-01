# Rawha Mikdad portfolio

A static site. It needs no build step: upload the files as they are.

## Change things

| What | Where |
| --- | --- |
| Any text, links or jobs | `index.html` (each section has a comment) |
| Key numbers, what you learned and the short tags of a chapter | `facts`, `view` and `tags` in `index.html` |
| Fonts, page colours | the top of `css/site.css` |
| Sky colours, light, camera angles, order of the journey | `js/config.js` |
| Swap in your own 3D models (GLB or glTF) | `MODELS` in `js/config.js` |
| The 3D models and their games | `js/games.js` (portrait and shared parts: `js/stops.js`) |
| Words, code lines and jobs used in the games | `FIND`, `HELLO` and `MATCH` in `js/config.js` |
| Lighting, scroll camera, drag and click | `js/scene.js` |
| CV | replace `assets/Rawha_Mikdad_CV.pdf` and the page images `assets/cv-page-1.png` to `3`, keep the names |
| WhatsApp button | `CHAT` in `js/main.js`: the number in base 36, written backwards. Never write the number itself in these files |
| Portrait (3D frame and contact section) | replace `assets/portrait.jpg` with a square image |
| Photos in "Along the way" | the `assets/photo-*.jpg` files |

Models must be uncompressed glTF, since no Draco or Meshopt decoder is included.

## View it on your computer

Browsers block the 3D code when `index.html` is opened by double-click. Start a
small server in this folder:

    python -m http.server 8000

Then open http://localhost:8000

## Libraries

three.js 0.188.0 (MIT), Lenis 1.3.32 (MIT), Montserrat typeface (SIL OFL),
Lucide icons (ISC), Simple Icons (CC0), Devicon (MIT). Brand marks belong to their owners.
