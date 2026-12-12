# Iberia: handoff guide for any AI (or person) taking over

This file (`AGENTS.md`) is the single AI source of truth for all project rules, context, decisions, and status; `CLAUDE.md` just points here. Read this file first. Then skim `CHANGELOG.md` (newest changes under "## Latest"), `docs/RULINGS.md` (rules interpretations), and `README.md` (human setup, relay setup, and card asset naming).

## What this is

A browser version of **Pandemic Iberia** (the Pandemic board game set in Spain and Portugal), built by Steve (GitHub `autodax`) as a single self-contained HTML page.

- Repo: `github.com/autodax/iberia`. Live game: https://autodax.github.io/iberia/ (GitHub Pages serves the repo root; allow about 10 minutes for caching).
- 2 to 5 players, 12 roles (7 rulebook roles plus 5 from an expansion), all 15 Events, local play on one screen, and **online play** between remote players.
- Main targets: Safari on an M4 MacBook Air, and iPad. Steve plays online with a remote person. Keep Safari behaviour in mind for every visual change (it differs from Chromium in SVG/CSS transforms, audio and caching).
- Current version: `UI_VERSION` in `src/ui.js` (`0.10.10` at time of writing). The build time is stamped on the map in the lower left ("built Nov 29 20:03 UTC"). Steve identifies builds by that stamp.

## How Steve likes to work (important)

- Steve is **not a GitHub expert and does not read code**. Explain in plain language. Do not paste code into replies.
- For **choice questions in chat**, use the **popup box with one-click buttons and a free-response option at the end** rather than plain text. Open-ended questions can still be asked in plain text.
- **Show mock-ups for visual changes** and get his pick before applying them to the live game.
- **End every update report with the current build time** (the stamp shown on the map). Do not ask if you can push to GitHub when you cannot push from this environment — let him know when changes are ready to push so he can push using the button.
- Keep this `AGENTS.md` current as the project changes. Add a bullet under "## Latest" in `CHANGELOG.md` for each change (plain English, what the player sees).
- Commit messages end with the co-author and session trailer lines your tooling asks for.
- If he reports a bug with a screenshot, find the root cause rather than patching symptoms (several "doesn't work" reports were really hidden error messages, see Gotchas).
- **Stack & preview rules**: HTML/CSS/JS only—no frameworks and no npm dependencies or packages (including Express). Keep `package.json` dependency-free, and use only Node's built-in `http` module in a minimal `server.js` when a local preview server is needed. Projects should not require a build step to be visible as working web apps from a browser (keep `index.html` built and committed).
- Keep `.gitignore` excluding local context/screenshot files (`_reference/`, `screenshots/`, `Screenshot*.png`, `Screen Shot*.png`, `IMG_*`, `.DS_Store`) as well as preview wrapper files (`package-lock.json`, `node_modules/`).
- **Previews & tools**: When asked for a preview, always show it in the preview pane instead of giving a link to an HTML file. Store any mock-ups or preview/tuning tools in `tools/` so they sync to GitHub without appearing in the live game.

## Repository map

- `src/engine.js` (about 275 long lines): the **deterministic rules engine**. `transact(state, cmd)` copies the state, applies one command, and returns the new state plus a log and effects (`fx`) for the UI. All randomness uses a seed stored in the state, so the same state plus the same command always gives the same result. Rules errors are thrown with `requireRule`. Choices the player must make mid-command come back as a `choice` request and the UI re-submits the command with `choices`. `invariant(s)` checks state sanity (used heavily by the simulation tests). Used purification and prevention tokens return to `waterSupply` and the prevention token to the supply.
- `src/ui.js` (about 1350 long lines): everything on screen. Draws the board as SVG over the board picture, the side panel, dialogs, effects queue and sounds. Key pieces:
  - `perform(cmd)` sends a command through the engine (or the network when a guest), then renders and queues effects.
  - Effects queue: `queueFx`, `nextFx`, `fxCurrent` (alerts, card reveals, outbreak and epidemic banners, flights of cubes and tokens). `busy` and `actUntil` gate input during animations.
  - Board mode (`bmOn`): the compact board view; the side `#message` line is hidden there, so errors also use a toast and the Event dialog's inline `#eventError`.
  - Cube layout: `groupOrigin`, `cubeSpot`, `cubePos`, `layColors`, `stickyCols`. Each disease colour at a city is a stable group with its own fixed spot that only moves when a pawn arrives or leaves or cubes are added. Invisible `.cubeHit` polygons make groups easy to click; hover grow is an explicit SVG transform around each cube's centre (CSS `scale` drifted in Safari).
  - Region token layout & overlays: `regionSpots(r, n)` scores positions against city dots and labels (`layoutBase()`) and keeps the Nurse's prevention token and purification tokens close together, centred. `regionPoly(r)` builds every region overlay polygon (purification/Agronomist highlights, Nurse prevention tint and placement, Event region picks, and `aquaFlash`) along the exact same curved `railEdgePt` / `edgeCtrl` paths as the railroad tracks and dashed links.
  - Water token flights: `waterKeepAdd`, `waterRelease`, `aquaFlash` (flat light aqua polygon inserted just above `#boardImage`, so tokens and cubes sit on top), `startWaterFlights`. A used token stays visible until the "Infection prevented" popup closes, then the region flashes and the token flies back to its own slot in the Water column.
  - Supply piles: the `PILE` settings in `drawSupply` (scatter, step, tilt) shape the purification and railroad token piles; slots that were used stay as hidden placeholders (`img.gone`) so flights land in the right place.
  - Railroads (`RAIL_TRACK_MODE`): `true` draws city-to-city curved wooden-tie and iron-rail tracks (`railCurvedPatch`) that unroll outward from the midpoint on `#railRoll` (placed between `#tracks` and `#pieces` so tracks build under pawns, cubes, and hospitals) with the Steel Spikes hammering sound (`playRailHammer`). Setting `RAIL_TRACK_MODE = false` reverts to the legacy single-token mode (`railPatch`, `startRailFlightsLegacy`).
  - Token choice: `bestToken(cmd, choices, options)` plays out each purification-token option with the engine and keeps the one with the fewest outbreaks then cubes; ties prefer the region with the most tokens, then leftmost.
  - Draw cue: `updateDeckGlow`, `scheduleCue`, `deckCue` (deck sways, chime or heartbeat 10 s after the sway starts, once per wait; plays again after undo). `pawnPing` repeats the pawn ring silently every 5 s until the active player acts. `#ringUndo` is the round U-turn Undo button under the active pawn.
  - Event dialog: `openEvent`, `eventForm`, `upd()` dry-runs `transact` once required picks are chosen (`f.missing`) and shows the direct blocking reason in `#eventError` without redundant prefixes or generic warnings.
- `src/net.js`: online play. One browser is the **host** and runs the authority; guests send commands, the host validates and orders them and broadcasts accepted commands with a sequence number and a state checksum; a guest that falls out of sync asks for the full state. Transport is PeerJS (vendored in `src/vendor/`) with a **relay** fallback. This file knows nothing about the page; the page supplies hooks and a transport.
- `src/map.js`, `docs/iberia-map.json`: cities, regions, connections, ports, railroad-allowed routes. `src/ice.json`: relay URL and connection settings.
- `src/index.html`, `src/style.css`: page template and styles. `build.py` fills in `/*CSS*/`, `/*BOARD*/`, `/*JS*/`, `/*PEERJS*/`, `__BUILD__`.
- `relay/`: Cloudflare Worker relay (free plan). `tools/home-relay/`: run-it-yourself backup relay. `tools/rail-mockup.html`: interactive railroad landing & roll-out animation mock-up (served at `/mockup` or `/tools/rail-mockup.html`). Setup steps are in `README.md`.
- `assets/`: pictures and sounds, found by file name (see README, "Card picture names"). Board: `board.jpeg` is the build input and is a copy of `board_ship.jpeg` (ship drawings on the sea). `board_no_ship.jpeg` is the previous version without ships. Older experimental boards were removed from the repo. `railroad.png` (placed on the map) and `railroad-transparent.png` (supply and flying tokens) are deliberately different, keep both.
- `tests/`: see below. `docs/`: rulebook PDFs and notes (`RULINGS.md`, `FOUNDING_DATES.md`, `SOUNDS.md`).
- Not in the repo (excluded by `.gitignore`): `versions/` (build output, so old versions are no longer kept or served), `incoming/`, `backup/`, `node_modules/`, `dist/`. The generated `index.html` is committed because GitHub Pages serves it.

## Build and release

1. Edit sources in `src/` (never edit `index.html` by hand, it is generated).
2. `python3 build.py` regenerates `index.html` (also writes a local `versions/` copy that is not committed) and stamps the build time. Needs Python with Pillow.
3. Test (below). 4. Add a CHANGELOG bullet under "## Latest". 5. Commit and push to `main`; GitHub Pages deploys automatically.
- Other people or sessions also push, so `git pull --rebase` first (stash local changes if needed). If generated files conflict, rerun `python3 build.py` and `git add -A`.
- A GitHub Action (`.github/workflows/rebuild.yml`) rebuilds the game when files in `assets/` change and commits "Rebuild game from assets [skip ci]". If you push twice within seconds it can report a failure because its own push is rejected as out of date. That failure is harmless; the site deploys from your push. Just rerun `python3 build.py` if the stamp matters.
- Pages occasionally fails with a GitHub 500; an empty commit (`git commit --allow-empty`) re-triggers the deploy.
- To bump the version number, change `UI_VERSION` in `src/ui.js`.

## Tests (run before pushing)

- `node tests/engine.test.js` (205 assertions, includes 300 simulated games), `node tests/net.test.js` (100 checks), `node tests/challenges.test.js`, `node tests/replaced.test.js`.
- `python3 tests/browser_test.py` (about 185 checks, needs Playwright and Chromium; set `CHROMIUM=` to pick a browser; takes about 4 minutes, use a long timeout). Some checks (alert timing, "ship move", "several matching cards") are timing sensitive and occasionally fail once on a busy machine; rerun before assuming a real bug. `tests/browser_online_test.py`, `tests/relay.test.js` and `tests/ui_fuzz.py` cover online play and fuzzing.
- Visual changes: render screenshots with Playwright at about 1710x1040 and look at them. Scratch scripts that set up a mid-game state are handy; the page exposes `state`, `render()`, `recompute()` and `queueFx()` globals for this.

## Rules decisions and design choices worth knowing

- Rule interpretations are in `docs/RULINGS.md` (undo scope, Events, role abilities, starting player by earliest founding date). Undo is allowed for anything that reveals no hidden cards; drawing, epidemics, infections, the Scientist's peek and Begin game clear the undo history.
- Saves from v0.8 and earlier are not compatible. Autosave is in the browser's local storage; Menu can export and import a save.
- Sounds are CC0 from Kenney (see `docs/SOUNDS.md`); the turn gong (`assets/sounds/turn.mp3`) and win jingle were tuned by hand.
- Reduced-motion and "animations off" settings must always have a non-animated path (flights, flashes and sways are skipped).

## Gotchas learned the hard way

- Errors were invisible in board view because the side message line is hidden there. Any new failure path should surface via the toast or an inline message.
- Do not rely on timing alone to sequence sounds; the draw chime is intentionally a fixed delay after the deck sway starts. Waiting for "all animations idle" proved too strict and silenced it.
- Safari: avoid CSS `scale` and transform-origin tricks on SVG children; use explicit SVG `transform` around a computed centre. Re-test hover and animation changes there if you can.
- After a re-render, animation delays must use the same period as the keyframes (the deck sway jumped when the delay still used the old 2 s period).
- The board image tag is sized to the 3910x2760 coordinate frame but any board image of the same aspect ratio (for example 2448x1728) stretches correctly. City positions are fixed to the board art, so a replacement board must keep the same layout.
- A purification token is a stable slot in the Water column; the supply uses hidden placeholder slots so flights go to the right spot. Do not remove those placeholders.

## Status, decisions, and open ideas

### Current build status
- Current build: `v0.10.10 · built Dec 12 16:34 UTC` (`index.html`).
- Repo compacted on Nov 25, 2026 (fresh history, old versions and unused boards removed).

### Shipped technical decisions
- `v0.10.8`: toasted ochre yellow cube glow, cube fly-in landing fix, and denser flecks in the beige railroad token fill.
- `v0.10.9` (commit `0c5438d7`): transparent on-board railroad supply and airborne tokens (`assets/railroad-transparent.png`) vs. denser-fleck placed map token (`assets/railroad.png`); keep both assets distinct.
- `v0.10.9` (`Nov 28 18:37 UTC`): reduced `PILE` scatter (`water: {step: 5.5, x: 14, y: 8, rot: 110}`, `rail: {step: 4.5, x: 16, y: 7, rot: 100}`) so piles clear **BARCELONA**, Burgos (`r03`) tokens nudged 8 px up, map-textured shield purification token (`assets/purification.png`), deck alignment nudges (`infDeck` +3 px, `plDeck` −7 px), 35% bright yellow region hover highlight (no border), remote cube-treatment chirp, vertically gliding supply piles, Science Triumph auto-selection, and Railwayman/Sailor passenger flow fix.
- `v0.10.10`: city-to-city curved railroad tracks (`RAIL_TRACK_MODE = true`, legacy path preserved behind `RAIL_TRACK_MODE = false`), `#railRoll` layer between `#tracks` and `#pieces` so tracks build under pawns/cubes/hospitals, pawn-city start with chained Railwayman 2nd track (`railStarts` in `commit`), in-flight 6-tie morph (`buildRailMorphTarget`/`createRailMorphEls`/`updateRailMorphEls`, `s0 = 1.00`, `arcLift = 0.35`, `flyDur = 1000` easeout with linear tie-spacing spread, `holdDur = 0` immediate touchdown transition into `rollDur = 1060` linear roll-out), `RAIL_CUBIC_CTRL['c22|c37'] = [618,572,609,660]`, paced Steel Spikes hammering sound (`playRailHammer`), curved region overlays (`regionPoly`), 10 s draw chime / infection heartbeat delay, deferred Nurse prevention token placement during her own action phase (initially resolved at `draw`, then promoted to an undoable `nurse` command triggered automatically after her 4th action and blocking `deckReady()` until placed, with red prevention ghost hover via `ghostPrevention`), Civil Engineer direct purification (`purify`, `agronomist`, `stwater` skip the redundant `act in which city?` choice), removal of color references for patients, hospitals, and cities across the engine, UI, pop-ups, and logs, multi-purification-token epidemic protection fix (`waterKeepAdd` counts `x.n`, `waterRelease` returns tokens sequentially with per-token aqua flash + `water` sound, `infBadge`/`showBlocked` chime once per prevented token on epidemics too, and `applyCubes` delays remaining cube flight from supply until tokens launch), remote role-choice routing (`net.chooseSeat` / `chooseSeat` using `needChoice.seat` so Palliative Care Nurse and other moved/reacting roles receive their own popups in online play), draggable clickable Player/Infection discard pile popups (`#discardDialog`, most recent first, click outside to dismiss), Event dialog cleanup (removed generic role-abilities warning and verbose error prefix, expanded `f.missing` to suppress premature errors while picking, hid Ships Arrive consent when moving only yourself, and trimmed redundant labels/notes), golden-brass-beveled Sky-Cobalt blue glass-droplet `assets/purification.png` over map parchment scaled +18% (`40x40` on map/ghost, `33x33` in Water supply pile, `sw` base `42` in `regionSpots`) with `#3b8df2` (`0.11` opacity) region tint on purified regions and `#5daeff` blue block flash in `aquaFlash`, matching double-beveled golden-brass + vivid vermilion-red concentric glass `assets/prevention.png` (`40x40` on map/ghost, matching `26px` `.blocked .brow` size), prioritizing `EMBED[k]` over `REPO[k]` in `asset(key)` so built-in graphics in `index.html` aren't overwritten by un-pushed GitHub repo copies in preview builds, double-beveled golden-brass borders (flat emblems, no jewel effect) on `assets/infection_rate.png` (matte black field) and `assets/outbreak.png` (antique ivory field), Option 1 Crisp Forest Border (`3px solid #1f5a3a` on `#fbf4e1` / `#fff9eb` with `#1c472f` ink) across all `.choiceGroup .chip.on`, `.roleExtra.on`, `.wpath.on`, `.action.chosen`, and `.cardPicker .miniCard.selected` selections while keeping primary submit buttons solid green (`tools/selection-mockup.html` saved in `tools/`), halved purification supply pile rotation (`PILE.water.rot = 55`), unified `edgeCtrl`/`edgePt`/`edgeD`/`railSpot` with `RAIL_TRACK_SNAP` and `RAIL_CUBIC_CTRL` (with `regionPoly` sampling any curved boundary with `dev > 0.05 || railCubic(a,b)`), map-only black/yellow cube glow/shadow rendered in `#cubeGlows` underneath `#pieces` cubes (`#cubeBlackGlowFx` and `#cubeYellowGlowFx` with global `.cube-black`/`.cube-yellow` filters removed and `#cubeBlackFx` specular-only on `#pieces image.cube-black`), black and yellow hospitals on the map sharing `#cubeBlackGlowFx` / `#cubeYellowGlowFx` in `#cubeGlows` (synced with `tickHospJumps`), cleaned top edge (`y=0..4`) on all 4 `assets/research_*.png` microscope tokens, secret floating draggable `#animLab` Animation Lab panel (triggered by 3x clicking `#buildInfo` in Settings or `Shift+Alt+A`), and video chat updates (removed voice-only join button `.vidVoice`, `toggleCam` now stops camera hardware/cropper and closes the upstream SFU video track via `replaceTrack(null)` + `/tracks/close` when turned off and republishes a new transceiver when turned back on, plus `#videoSettingsCard` / `#vidCamSelect` camera picker in Settings with `localStorage` `iberiaVidCam` and live `replaceTrack` hot-swap).

### Last test verification
- Automated Node suites passed on `v0.10.10` (`Dec 12 15:50 UTC`): `node -c src/ui.js`, engine (214 assertions), network (105 checks), challenges (35 checks), and replaced.

### Open ideas
- Possible follow-up: moving the yellow cube row up if it ever overlaps board lettering.
- More ideas from the game's author: add them here as they come up.

### Keeping this current
- After a release or a significant decision, update this section in `AGENTS.md` and add a plain-English bullet under `## Latest` in `CHANGELOG.md`.
