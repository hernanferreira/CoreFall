# Corefall

Gravity is failing aboard a ship built from eight concentric rings. Run the curve of each deck, find the second pivot and ride the transfer capsule inward. At the core, use the control console to bring the ship back online.

A browser game by **tabasargames**, developed for the **SHIFT** theme of GitHub Game Off 2026. [Play on itch.io](https://tabasargames.itch.io/corefall) (access may require authorization).

![Corefall's orbital ship](corefall-exterior.jpg)

## Play

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move sideways | Hold ← or → | Hold a direction button |
| Jump with gravity / boost in zero gravity | Space | Tap Boost |
| Operate the repair console | ← or → to select, Space to activate | Tap the requested module |

The ship advances automatically. Follow the pulsing lights to the iris at the **second pivot**. A collision costs time while your pilot tumbles. Once the shield is exhausted, the next collision sends you back to the current ring's checkpoint. The final three rings allow no spare hits.

Each completed ring earns ten stars times its number, for **360 stars** across a full mission. Pick any of the four pilots for free. Buy suits individually or save for the Lunar EVA suit at 3,000 stars.

## Run from source

Use Node.js **20.19+ on the 20.x line, or 22.12+**, and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. For an optimized local preview, run `npm run build` followed by `npm run preview`. To prepare an itch.io upload, run `npm run build:itch` and zip the **contents** of `dist-itch/` so that `index.html` sits at the ZIP root. Select the HTML project type and mark the upload as playable in the browser.

## Read the code

Start with [the ring and suit configuration](src/config.js). To see how one number changes play, change the first flight profile's gravity duration, start a mission with that profile and watch the **SHIFT IN** countdown.

| Source | What to look for |
| --- | --- |
| [index.html](index.html) and [style.css](src/style.css) | The canvas container, HUD, touch controls and menu layout |
| [track.js](src/track.js) | How distance along a circular floor becomes a 3D position, and how opposite pivots determine the exit |
| [main.js](src/main.js) | Follow `newGame → chooseRoute → resetAttempt`. During play, `updatePlay` applies input and collisions, and `renderDeck` positions the player and camera |
| [interior.js](src/interior.js) and [decks.js](src/decks.js) | How the shared corridor is built and how individual rings introduce their scenery and obstacles |
| [exterior.js](src/exterior.js) and [transit.js](src/transit.js) | The nested ship rings, their pivot axes and the capsule's journey between them |
| [crew.js](src/crew.js) | How basic 3D shapes become Brinco, Remache and Órbita. The original pilot is assembled in the interior |
| [audio.js](src/audio.js) | Notes, rhythms, impact sounds and transfer cues synthesized in the browser |
| [history.js](src/history.js) | Recording attempts, retries, finishes and ring rewards |

For quicker experiments on the development server, append `?preview=anillo5` to jump to ring five or `?preview=conexion3` to inspect the transfer from ring three. Ring values run from 1–8 and transfer values from 1–7.

## Technology and design notes

- **Three.js 0.187, JavaScript ES modules and Vite 8.3.** Three.js draws the ship and characters with WebGL. HTML and CSS draw the interface. The lockfile records the exact installed versions.
- **Independent gravity and ring rotation.** The intro sets nested rings at 45-degree angles. Gravity switches on its own timer during play. The first flight profile uses 15 seconds per phase and a one-second transition. Later missions cycle through different speeds and phase lengths.
- **Browser-local progress.** Mission history, equipped gear and audio settings use local storage. A different browser, device or site origin has its own progress. Audio begins after the player starts the mission. Landscape orientation allows room for both thumbs on touchscreens.
- **Source and builds.** Commit the editable source, package files and lockfile. The standalone HTML, dependency directory, upload ZIPs and Vite build folders are generated artifacts and are excluded from Git.

## Credits and production estimate

**tabasargames** supplied the game concept, hand-drawn gyroscope layout, gameplay direction, playtesting and iteration feedback. **OpenAI Codex** assisted with implementation, procedural geometry and sound, interface text, debugging and packaging. **OpenAI image generation** produced the three pilot concept sheets. The playable characters are Three.js models. The project uses Three.js and Vite, and the interface requests Space Grotesk with a system-font fallback.

| Measure | Estimate and basis |
| --- | --- |
| Development window | Approximately two calendar weeks of intermittent work. Local source timestamps span November 18 to December 1, 2026. |
| Active development hours | No timesheet was kept. Calendar days include time between sessions and cannot establish hours worked. |
| AI usage and credits | Three pilot concept images are documented, alongside multiple coding and testing sessions. The workspace contains no per-session usage or billing report. Total paid credits and token usage are unknown. |
| Playtime | Target of 5–10 minutes. One reported eight-ring playtest finished in 6:50 with one retry. |

Corefall uses the [ISC license](LICENSE) declared in the package metadata. Third-party dependencies retain their own licenses.
