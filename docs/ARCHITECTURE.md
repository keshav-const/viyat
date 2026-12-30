# Architecture

Viyat is a static site: `index.html`, two stylesheets and plain ES modules. There is no bundler and no build step.
Three.js 0.187 and three-mesh-bvh 0.9.18 come from jsDelivr through the import map in `index.html`; PeerJS comes
from esm.sh, and only when Together is used. Everything else (geometry, textures, sound, music) is made in code at
run time. Vercel serves the repository's `main` branch as it is.

To run it locally, `python3 serve.py` (port 8123, or pass another port). It is Python's `http.server` with caching
turned off, so a reload always picks up the latest files.

## Module map

### Core

| File | Job |
|---|---|
| `index.html` | The page: canvas, HUD, help sheet, inspect panel, Luna, Mission Control overlay and the import map |
| `style.css` | The HUD and panels |
| `mobile.css` | One layout system for portrait, landscape, tablets and large screens: safe areas, 44 px targets |
| `main.js` | Space, the station, the vessel and flight; the HUD; input (keys, rebinding, gamepad, pointer, pinch); modes and the main loop; planet baking; sound in space; test presets |
| `quality.js` | Graphics levels (Low, Medium, High) and the Auto guess from the device |
| `touch.js` | Touch controls: floating stick, look by drag, round buttons, the main action and chips, driven by `context()` from `main.js` |
| `tutorial.js` | The six-card tutorial shown the first time you board |
| `maker.js` | The maker's marks: console banner, page metadata, the Star's card, Luna's shelves, the credits screen and the initials in the sky |
| `content.js` | Live content for boards, places and quizzes from Wikipedia, Launch Library 2, Spaceflight News API, Open Trivia DB and GitHub, cached in the browser |
| `photo.js` | Saving a captioned PNG in photo mode, and the gallery of the last six |
| `starmap.js` | The 2-D star map: live positions, orbits, moons, hover cards and course setting |
| `sky.js` | The real sky: Earth's Moon tonight, the sky calendar (meteor showers, seasons, moon phases, eclipses, live spacewalks) and the meteors |
| `moons.js` | Each world's moons, made from a seed, orbiting on the real clock |
| `music.js` | Ambient music composed live with Web Audio |
| `ambience.js` | Each surface's soundscape, synthesised with Web Audio |

### Space and the station

| File | Job |
|---|---|
| `shaders.js` | GLSL for the planets (baked into cube maps), atmospheres seen from space, clouds, aurora, the Star, its corona and prominences, and Cosmos's ring |
| `station.js` | Mission Control: a large station with a rotating habitat wheel |
| `interior.js` | Inside Mission Control: the Great Chart room, with windows showing a cube map of the real scene |
| `vessels.js` | The three vessel designs |
| `parts.js` | Shared parts, procedural textures and materials for the vessels, the station and the lander |

### Surfaces

| File | Job |
|---|---|
| `surface.js` | A planet's surface: the lander's descent and flight, walking, the jetpack, the rover, seats, beacons, lamps, scan, the sky, weather, water and the camera. Holds each world's settings (`WORLDS`: gravity, wind, air, sky colours, terrain shading) |
| `terrain.js` | Streamed terrain: detailed chunks round you, a coarse skirt to the horizon, GPU grass and flowers, and scattered trees and rocks with levels of detail |
| `terrain-worker.js` | Builds terrain chunks and scatter tiles off the main thread |
| `fields.js` | The shape of each world's land: heights, ground masks, plant cover and scatter rules, plus the landmark positions. Pure JS |
| `noise.js` | Pure-JS noise shared by the main thread and the worker |
| `atmosphere.js` | Aerial perspective: replaces three.js fog in every material with height-dependent haze that glows toward the sun |
| `weather.js` | Weather kinds and how they drift and blend on each world |
| `water.js` | Water: one plane shaded per pixel (flow, depth colour, reflections, foam, the rover's wake) |
| `fx.js` | Shader effects: flames, rocket plumes, puffs, blast, and floating motes |
| `lander.js` | The lander's model and flight physics |
| `rover.js` | The rover's model, cockpit screens and driving model |
| `crawler.js` | The six-seat Crew Crawler's model and poser; it uses the rover's driving model (`setVehicle` in `surface.js` swaps which body it wears) |
| `astronaut.js` | The astronaut: the EVA suit and a procedural gait with IK legs |

### Buildings (`buildings/`)

| File | Job |
|---|---|
| `index.js` | One builder per world: `build(ctx, kit)` adds the world's buildings and returns its places of interest |
| `kit.js` | The building kit: parts merged per material, collision walls, floors, rooms, seats, lamps and canvas-drawn textures |
| `stairs.js` | Designed staircases: four plans and four styles, walked as a slope |
| `crowd.js` | Spectators as one card per occupied seat, from an atlas; they stand and cheer on a `viyat-cheer` event |
| `technova.js` | Technova: the pad, the Workshop, the habitat and its surroundings, the Launch Tower and the Foundry |
| `ekatva.js` | Ekatva: the Fort, the Amphitheatre and the Stepwell |
| `arena.js` | The Arena: the Ground, the Pavilion, the Grand Arena and the Courts |
| `cosmos.js` | Cosmos: the Observatory, the Array, the Great Telescope and the Sundial |
| `stairtest.js` | A test yard of every staircase plan and style (only with `?stairtest`, on Technova) |

### Games (`games/`)

| File | Job |
|---|---|
| `index.js` | Ties the games and the journal together: what R plays where, the chooser, the play button |
| `kit.js` | Shared pieces: the first-time tutorial panel, a player figure and short synthesised sounds |
| `records.js` | What the games remember in this browser: the live innings, the Hall of Fame, bests, ghosts and your name |
| `body.js` | The players' bodies as one continuous implicit surface, meshed and skinned |
| `people.js` | The athletic player figures: head, hands, shoes and kit on top of `body.js`, with procedural poses |
| `touchbar.js` | Touch buttons and gestures for the games |
| `cricket.js` | Cricket at the Ground |
| `penalties.js` | Penalties in the Grand Arena |
| `archery.js` | Archery in the Fort |
| `stars.js` | Stargazing at Cosmos, with a real star catalogue |
| `parts.js` | The rover-parts bench in the Workshop |
| `quiz.js` | The quizzes at the places |
| `rally.js` | The rover rally and its ghost |
| `rings.js` | The jetpack ring courses |

### Progress

| File | Job |
|---|---|
| `tasks.js` | The journal's tasks |
| `missions.js` | The four missions told by Luna |
| `achievements.js` | The 19 achievements and running totals |

### Together (`together/`)

| File | Job |
|---|---|
| `index.js` | The Together panel, cards, radar, follow, group photo, shared clock and weather |
| `net.js` | Rooms over PeerJS: codes, the host's door, the mesh of connections, host hand-over and the room's end |
| `avatars.js` | Friends drawn in the world: astronauts, rovers, landers, ships, plates, bubbles, beacons and lamp beams |
| `wheel.js` | The emote wheel |
| `voice.js` | Phrases from friends: chime, alert card and speech synthesis |
| `sound.js` | Friends' positional sound |
| `ride.js` | Seats in friends' vehicles: the driver hands them out and lists them in its snapshot; passengers are carried with the vehicle as drawn |
| `duel.js` | Head-to-head challenges: ask, ready check, shared countdown, results and the winner |

## Modes and the main loop

`main.js` runs one `requestAnimationFrame` loop (`frame`). Each frame's time step is clamped to 1-50 ms. Any time a
frame could not cover (a slow frame, or minutes spent on another tab) is passed to `catchUp`, which moves the planets,
their spin and the sun on at once. Your own motion is not replayed.

`WORLD.mode` is one of three modes:

| Mode | What runs each frame |
|---|---|
| `space` | Flight (`step`), thrusters, lander separation, camera, markers, moons, meteors, HUD, the docking guide and missions |
| `surface` | The system clock (plus any rest), the surface's sun, sky and meteors, the gamepad, Follow, `surface.update` with the input, the games, achievements and the world HUD |
| `interior` | The system clock and `interior.update` (walking in the Great Chart room) |

After the mode's work, every frame updates Luna, the audio and Together, then renders through the current pipeline.

In space, `flight.mode` tracks what the ship is doing: `docked`, `undock`, `manual`, `align` (turning onto a course),
`travel`, `orbit`, `dockAlign` and `dockApproach`. Being at the station means the space scene with the ship
`docked`; going inside switches to `interior`.

On a surface, `surface.st.phase` is `descent` (the automatic landing), `pilot` (flying the lander), `walk`, `drive`,
`ride` (a passenger in a friend's vehicle, placed each frame by `together/ride.js` through `surface.rideFrame`) or
`ascent`.

Every game fires a `viyat-game-end` window event when a run finishes (`detail: { game, v, low, text }`), and
`games.startKind(kind, s)` starts a game directly. Head-to-head uses both.

**Renderers.** There are two WebGL renderers. Space uses a logarithmic depth buffer to cover metres to millions of
kilometres. The surfaces do not need one, and are full of overdraw (grass and leaves), so they get their own renderer
where the GPU's early depth test still works. Each has a post pipeline: a multisampled half-float render target, a
render pass, bloom (Unreal bloom), FXAA and an output pass, with ACES filmic tone mapping.

**Planets.** At load, each planet's surface is rendered once into cube maps (albedo and water, object-space
normals, emission, cloud density), one face per frame so the page stays responsive. After that the planet shader only
samples them. "Preparing the worlds" on the Mission Control overlay is this bake.

**Landing.** When the lander separates, the surface is prepared behind a fade through the colour of the sky below.
Buildings are put up a piece at a time between frames (each builder calls `tick()` between big pieces), so the page
never freezes for long. The surface's `ready` promise resolves when the ground is in.

## The terrain worker

Terrain is streamed round you: detailed chunks (160 m, 64 segments) near you, a coarse skirt out to the horizon,
GPU grass and flowers, and scattered trees and rocks.

The heavy work runs in Web Workers (`terrain-worker.js`, one or two depending on the quality level). The worker
imports `fields.js` and `noise.js`, which are pure JS with no three.js, so the same height and placement functions run
on both threads. The protocol is simple:

- `{ type: 'init', key, cell }` picks the world's field functions.
- `{ type: 'grid', ... }` returns a chunk's positions, normals and ground masks (and, for near chunks, a height and
  cover map), as transferable arrays.
- `{ type: 'tile', ... }` returns a tile of scattered items, 25 floats each (model, variant, matrix, colour, position,
  radius and top).

`terrain.js` keeps a small pool of workers and matches replies by id. Heights for physics come from the loaded maps.
Terrain colour and fine relief are computed per pixel in the terrain material from world position. A game can clear
scattered items from an area (the rally does this for its racing line).

## Quality levels

`quality.js` defines three levels. Auto starts from a guess: phones and integrated or software GPUs start Low, large
tablets never go above Medium, recognised discrete GPUs and Apple M Pro, Max and Ultra start High, and everything else
starts Medium. The choice (Auto, Low, Medium, High) is saved in `localStorage` as `gfx`; `?q=` overrides it.

| | Low | Medium | High |
|---|---|---|---|
| Resolution (× device pixels) | 0.6-1 | 0.75-1.5 | 1-2 |
| MSAA samples | 0 | 4 | 4 |
| Bloom | off | half resolution | full resolution |
| Shadows | off | 1024 | 2048, soft |
| Planet cube maps (per face) | 512 | 768 | 1024 |
| Cloud cube maps | 256 | 384 | 512 |
| Grass reach | 26 m | 36 m | 46 m |
| Flowers | no | yes | yes |
| Fine terrain relief | none | to 170 m | to 260 m |
| Trees and rocks drawn to | 480 m | 800 m | 1150 m |
| Floating motes | 400 | 900 | 1500 |
| Terrain workers | 1 | 2 | 2 |

`main.js` watches the frame time (`watchFrames`) and aims for about 55 fps. When frames run long it lowers the
resolution within the level's range; if it is already at the lowest, Auto drops a level. When there is room it raises
the resolution again. After about 20 seconds at full speed and full resolution, Auto tries the next level up. If that
level struggles it goes straight back, and that level is not tried again for 5 minutes (doubling after each failed
try). The graphics button shows the live frame rate.

## Buildings, crowds and people

**Buildings.** Each world's file in `buildings/` builds its buildings with the kit. Parts are added in a building's
own frame (metres; y up from its base; z toward its front) and merged per material when it is finished, so a whole
building is a handful of draw calls. Textures (stone courses, brick, planks, signs, honours boards) are drawn once on
canvases and mapped by world position, so they keep their real size on every wall. Besides looks, a building
registers how it is used:

- `solid()`: walls the astronaut cannot walk through (vehicles use a coarse circle);
- `floor()`: raised floors, steps and plinths you can stand on;
- `zone()`: indoor rooms, where the camera stays inside and the outdoor light dims;
- `light()` and `glow()`: lamps that brighten at night, and windows and lanterns that light up;
- `seat()` and `seatRow()`: places you can sit.

Staircases come from `stairs.js` and are walked as a ramp floor under the treads. Each builder returns its places of
interest (`{ name, x, z, r, text }`), which `content.js` links to a live feed.

**Crowds.** `crowd.js` draws spectators as one flat card per occupied seat, from an atlas of seated figures (8 × 4
cells: the top rows sitting, the bottom rows the same people standing with their arms up). Two triangles a person, so
a full stadium costs about as much as one building. A game dispatches `viyat-cheer` and the crowd near enough jumps
up, each at its own moment.

**People.** The players in the games are built from an implicit surface (`games/body.js`). The torso is lofted from
measured sections, and the neck, deltoids, arm and leg muscles, glutes and kneecaps are added as shapes. They are
merged with a smooth minimum, so shoulders, armpits, hips, elbows and knees flow into each other, then meshed once with
a surface net (a 1.9 cm grid near the camera, 3.2 cm far off) and every vertex is projected back onto the field. Bone
weights are blended softly from the nearest shapes and from how far down each limb a vertex is. The kit (skin,
shirt, shorts or trousers, socks) is painted per pixel from where each vertex sits, so hems and cuffs are clean lines.
`games/people.js` adds the separate pieces (head, hands with jointed fingers, shoes, pads, caps, helmets, hair), skins
everything to one skeleton, and poses it procedurally: idle, run, bat, bowl, field, throw, catch, keep, goalkeeper set
and dive, kick and cheer, with two-bone reaches for the hands and feet. The astronaut's soft suit (`astronaut.js`)
reuses the field and meshing helpers from `body.js`.

## Shaders

- **Planets from space** (`shaders.js`): baked cube maps sampled per pixel; the atmosphere is single scattering
  through a spherical shell, marched along the view ray, with Rayleigh colour from the world's air and a Mie glow
  round the sun; clouds, aurora, the Star's surface, corona and prominences, and Cosmos's ring.
- **Terrain** (`terrain.js`): `MeshStandardMaterial` extended with `onBeforeCompile`. Each world's `glsl` in
  `surface.js` provides `relief()` and `albedo()` for colour and fine relief from world position.
- **Air** (`atmosphere.js`): the fog chunks of every material are swapped once at load for height-dependent haze
  that glows toward the sun and takes the sky's colour away from it.
- **Water** (`water.js`): one plane, with flow, depth from the height map, sky and sun reflections, foam and wake.
- **Effects** (`fx.js`): flames as camera-facing cards with noise-driven fire, plumes with shock diamonds, puffs,
  blast and motes. All read `fxTime`, which `main.js` advances each frame.

## Audio

All sound is synthesised with Web Audio. Nothing is downloaded.

- **In space** (`main.js`): cabin noise, a hum, the engine and the warp, levelled by the sound mode.
- **On a surface** (`ambience.js`): each world's continuous layers (wind, water, crowds, machines) and random events,
  levelled by where you are. The game sets a few levels ten times a second.
- **Music** (`music.js`): seeded pieces (key, scale, tempo, progression, voices), scheduled a fraction of a second
  ahead from a 100 ms timer. Nothing is scheduled while the music is off.
- **Games** (`games/kit.js`): short synthesised sounds.
- **Together** (`together/sound.js`, `together/voice.js`): friends' positional sound through HRTF panners, chimes,
  and phrases spoken with the browser's speech synthesis.

The sound modes (N) are Vacuum, Ambience, Music and Off. The audio context starts when you board.

## Live content

`content.js` reads the boards, place cards and quizzes from public sources. All of them allow requests from a
browser and need no key.

| Source | Used for | Cached |
|---|---|---|
| Wikipedia (Action API, one batch request per topic) | Place themes, board items, picture quizzes | a week |
| Wikipedia (REST "on this day") | Luna's shelves | a day |
| Launch Library 2 (`launch/upcoming`) | The Foundry's next launches | 6 hours |
| Launch Library 2 (`event/upcoming`) | Spacewalks, dockings and landings in the sky calendar (`sky.js`) | 4 hours |
| Spaceflight News API | The Array and the Observatory's screen | 3 hours |
| Open Trivia DB | The trivia quizzes | 12 hours |
| GitHub (public repositories of the maker) | The antenna mast and the Star's card | 1 hour |

Answers are cached in `localStorage` under `viyat-live-*`. Wikipedia is asked one request at a time. A source that
fails is asked again after 15 s, 45 s, 2 minutes, then every 5 minutes. Offline, a board shows the names of what it
would have read about. Boards turn to their next item every 40 seconds while the tab is visible. The topic lists are
at the top of `content.js`.

## Testing

### URL parameters

These are read from the page's query string. The ones marked *shot* only apply together with `?shot=`.

| Parameter | Effect |
|---|---|
| `shot=<preset>` | Jump straight to a preset view for screenshots (see below). Also shows script errors on the page, keeps the drawing buffer, hides orbit lines, skips the tutorial, builds moons and maps at once, turns off auto quality, skips the live Launch Library events and catch-up, and exposes `window.__dbg` |
| `q=low\|medium\|high\|auto` | Force a graphics level |
| `design=0\|1\|2` | Start with that vessel design |
| `weather=<kind>` | Start a surface in that weather: `clear`, `fair`, `cloudy`, `overcast`, `rain`, `mist`, `hazy`, `dust` |
| `date=2026-12-14` or `date=2026-12-14T03:00` | Set the sky's clock to that local time (22:00 if no time is given) |
| `meteors=<rate>` | Force a meteor rate |
| `room=<CODE>` | Open the Together panel with that room code filled in |
| `touch` / `notouch` | Force the touch controls on or off |
| `stairtest` | On Technova, add a test yard of every staircase plan and style |
| `errors` | Show script errors on the page |
| `bake=<size>` | Cap the planet cube map size (fast in software rendering) |
| `bakeskip=<letters>` | Skip baking some maps: any of `A` (albedo), `B` (normals), `E` (emission), `C` (clouds) |
| `hold=KeyW,KeyA` | Hold these keys down after load; `after=<ms>` sets the delay (default 2500) |
| `ts=<factor>` | Scale the time step |
| `sim=<frames>` | Run the flight simulation that many frames at load without rendering, logging every mode change |
| `debug` | Log the lander's or the flight's state to the console |
| `orbits` | *shot*: keep the orbit lines visible |
| `catchup` | *shot*: keep the real-time catch-up on |

### Shot presets

| Preset | View |
|---|---|
| `start`, `mc` | The docked first view; `mc` shows the Mission Control overlay |
| `system`, `starclose`, `starview`, `staror` | The whole system; the Star close up; looking at the Star; in orbit round it |
| `planet-<world>`, `night-<world>` | A world from space, day side or night side |
| `orbit-<world>`, `landflow-<world>` | Arriving in orbit; arriving and starting a landing |
| `surface-<world>` | On the surface (see the extra parameters below) |
| `travel`, `warp`, `cockpit` | On a course; at Warp; the cockpit view |
| `design-0` … `design-2` | A vessel design in inspect (`a=` sets the clock) |
| `inspect-<subject>`, `shapes` | Inspect a subject (`z=` zoom); `shapes` with `s=` |
| `moon-<name>` | A moon close up: `ma=` angle from the sun line (0 full, 1.6 half, 2.6 crescent), `mk=` distance in radii, `my=` height, `cockpit` |
| `ringview`, `ringinsp`, `ringstar` | Cosmos's ring from behind the planet (`k`, `h`, `s`, `l`, `insp`), in inspect (`dy`, `p`, `z`), and against the Star (`r`, `d`) |
| `home`, `homefar` | Heading back to Mission Control from near and far |
| `undock`, `approach`, `dockguide`, `rcs`, `station` | Undocking (`t=`), the final approach (`t=`), the docking guide, the thrusters firing (`k=` key, `y=` yaw), the station |
| `inside` | Inside Mission Control (`y=` yaw) |

`surface-<world>` takes these extra parameters:

| Parameter | Effect |
|---|---|
| `sun=<degrees>` | The sun's height at the site (default 35); `am` for the morning instead of the afternoon |
| `landed` | Skip the descent and stand the lander on the ground (`lx`, `lz`, `ly` for its place and yaw) |
| `walk` | Also step out; `drive` gets into the rover |
| `vehicle=crawler` | With `walk`: swap the rover for the Crew Crawler first |
| `dx=`, `dz=` | Move the astronaut from the lander |
| `at=x,z` | Put the astronaut at that point (with `walk`) |
| `y=`, `p=`, `cd=` | Camera yaw, pitch and distance |
| `fly=<metres>` | Hover the lander at that height |

Example: `?shot=surface-arena&landed&walk&sun=-12` stands you on The Arena after dark.

### `window.__dbg`

With `?shot=`, `main.js` exposes a debugging hook:

| Field | What it is |
|---|---|
| `together` | The Together module (its `_debug` has `net` and `av`) |
| `clock` | The system clock |
| `sun` | `{ elevAt, solarDay, setSite, spinAxis, BODIES }` |
| `moons`, `camera`, `ship`, `flight` | The moons, the space camera, the ship and the flight state |
| `world` | `WORLD`: the mode, the surface, the interior |
| `missions`, `games` | The missions and games modules |
| `pipe` | The current render pipeline |
| `info` | `{ calls, tris, pr, tier, mode, loading }`: draw calls, triangles, pixel ratio, quality level, mode and surface loading |

`?shot=` also sets `window.viyatMap` (the star map) and `window.viyatPhoto` (photo saving).

### The `tests/` folder

Stand-alone pages for checking one piece at a time. Open them through `serve.py`.

| File | What it is |
|---|---|
| `tests/astro.html` | Astronaut test bench: renders the suit in one pose. Parameters: `pose=idle\|walk\|run\|sit\|jump\|wave`, `t`, `yaw`, `cy`, `cd`, `fy`, `fov`, `hide=suit\|rest`. Shows the triangle count |
| `tests/people.html` | Player figure test bench: scenes such as `s=lineup`, `one`, `face`, `hands`, `drive`, `pull`, `stance`, `backlift`, `bowl`, `throw`, `keep`, `catch`. `v=old` compares against `tests/people_prev.js` |
| `tests/fx.html` | Torches, plumes and motes from `fx.js`, by night or with `day` |
| `tests/people_prev.js`, `tests/people_old.js` | Earlier versions of the player figures, kept for comparison |

There is no automated test runner. The `?shot=` presets and `window.__dbg` are there for scripted screenshots in a
headless browser.

## Data kept in the browser

Everything the game remembers is in this browser's `localStorage`:

| Key | What |
|---|---|
| `gfx` | Graphics level |
| `viyat-keys` | Changed keys |
| `viyat-tut-*` | Tutorials seen |
| `viyat-rec-*` | Game records: last innings, Hall of Fame, penalties, quiz bests, game bests, rally ghosts, your name, batting hand |
| `viyat-tasks-*` | Journal tasks, worlds landed on, quiz answers |
| `viyat-missions` | Missions: active, done, offered, stripe worn |
| `viyat-ach-*` | Achievements and running totals |
| `viyat-photos` | The last six photo thumbnails |
| `viyat-together` | Your Together name, colour and room length |
| `viyat-live-*` | Cached live content |
| `viyat-sky-*` | Sky calendar notes already shown |

## Privacy

- **No keys or secrets.** There are no API keys in the client code. Every live source used is public and keyless.
- **No analytics.** There is no analytics, tracking or telemetry script in the code.
- **What leaves the browser:**
  - requests to jsDelivr (Three.js, three-mesh-bvh) and Google Fonts when the page loads;
  - requests to Wikipedia, Launch Library 2, Spaceflight News API, Open Trivia DB and the GitHub API for live content;
  - in a Together room only: PeerJS from esm.sh, the PeerJS public broker to introduce browsers, and the game's
    messages between players (name, colour, title, badge and task counts, position and state).
- **Speech** for phrases uses the browser's own speech synthesis.
- **Nothing is stored on a server.** Records, progress and preferences stay in `localStorage` (see above).
