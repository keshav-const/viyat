# Flight sketch (throwaway)

A disposable 3D prototype for judging flight feel. It is not production code, it is not part of
`portfolio-v3`, and approving it is not approval to build the real universe.

## Run it

    cd flight-sketch
    python3 serve.py

`serve.py` turns off browser caching, so a normal reload always picks up the latest files.
(`python3 -m http.server 8123` also works, but then use a hard reload: Cmd+Shift+R.)

Open http://localhost:8123 in Chrome, Edge or Safari. An internet connection is needed the first time
(Three.js and the fonts load from CDNs).

## Controls

Press ? (or F1) anywhere for the full controls sheet. A gamepad works on the surfaces: left stick to move, right
stick to look, A jump and jetpack, B use, X scan, Y lamp, LB beacon, RB view, LT run, RT boost, the d-pad for the
rover, the lander, a wave and the weather, Back for labels and Start for the controls sheet.

Change keys: on the controls sheet press Change keys, click an action and press the new key (a key already in use
swaps over; Reset all puts them back). The planet keys are remembered in this browser, and the prompts name the keys
you chose. On a planet a compass tape across the top shows your heading and, along it, the lander, the rover, your
beacons in their colours and the places in that direction; driving at night it also shows the beam.

| Key | Action |
|---|---|
| W / S | Throttle up / down |
| A / D | Yaw |
| ↑ / ↓ or drag | Pitch |
| Q / E | Roll |
| Space | Brake |
| 1 2 3 4 | Speed level: Manoeuvre, Cruise (default), Fast, Warp |
| Click a marker | Set a course to that world |
| Esc | Cancel course |
| H | Fly back to Mission Control and dock automatically |
| C | Cockpit / chase view |
| V | Inspect: orbit the vessel, any world or Mission Control (drag to turn, scroll to zoom, Tab for next) |
| U | Undock (or press W, or click a world while docked) |
| I | Go inside Mission Control while docked (walk with W A S D, drag to look, E at the hatch to leave) |
| G | In orbit: send the lander down. Near Mission Control: dock automatically |
| O | Show or hide the orbit paths |
| M | Star map (also the Map button top right): the whole system from above, live |
| P | Graphics: Auto, Low, Medium, High (also the button top right; remembered) |

Flying the lander on a surface:

| Key | Action |
|---|---|
| W / S | Forward / back (the lander tilts its thrust) |
| A / D | Turn |
| ← / → | Sideways |
| Space / Shift | Climb / descend (hold Shift to settle and land) |
| R | Boost |
| E | Step outside (once landed) |
| T | Back to orbit |
| M | Place labels on/off |

On foot: W A S D walk, Shift run (on Cosmos you lope), Space jump, drag to look, scroll to zoom, E board the lander,
B back to the lander from anywhere, T straight back to orbit, Y on to the next weather, H the helmet lamp (auto, low,
medium, high, off: each level reaches further with a tighter beam). The same actions are buttons under the readouts.
- Jetpack: press Space again in the air and hold it. It lifts a little more than your weight and lets you steer, for
  about three and a half seconds; the fuel (shown at the bottom) refills on the ground.
- Q scan: a pulse runs out over the ground and the place labels round you show for a while; the readout names what is
  in the middle of the view (a building and the place it belongs to, a tree, a rock, water or ground) with its
  distance, height and slope, and the world's gravity, wind and weather.
- G plants a beacon (up to five, each its own colour, labelled with its distance); G beside one picks it up.
- Z waves. O is photo mode: only the picture, no readouts (O or Esc to come back). In photo mode Enter (or *Save
  photo*) downloads a PNG of the frame with no HUD, in a thin dark mount with a caption strip: the place, the world,
  the local time there (from the sun: 12:00 when it is highest), today's date and a small VIYAT mark. It is named
  `viyat-<world>-<place>-<yyyymmdd-hhmm>.png`. *Photos* shows the last six as small thumbnails kept in this browser
  (`viyat-photos`). (`photo.js`)

The rover: unloaded beside the lander when you first step out. E next to it to drive, E again to get out (once slow).
W / S drive and reverse, A D (or ← →) steer, Shift fast (72 km/h), Space brake, H dipped or high beam (dipped lights
the near ground without glare, high reaches about 190 m). F calls it to you if you have left it behind. Six metal wheels on rocker-bogie suspension, each reaching for the ground under it.
- Grip is friction against gravity: on Ekatva it holds the road and climbs steep slopes; on Cosmos it slides in
  turns, pulls away slowly and flies off crests.
- Wind pushes on its side (and turns it a little); a head wind slows it.
- Rocks lower than about 0.75 m are driven over (the wheels ride up them); bigger rocks and trees are hit: you lose
  most of the speed, bounce back and the body shakes.
- Water (Ekatva's river and seas): it wades through shallows, slowing with depth and throwing spray; past 1.1 m it
  floats, paddles at walking pace and drifts with the current. The river banks are too steep to climb out of, so
  cross at one of the three fords (labelled), or float down to one. On foot you wade, then swim.

Water is one shaded plane: ripples flow with the river, colour deepens with depth, the sky and sun reflect at low
angles, shores fade out with foam, and anything moving through it leaves a wake.

The panel under the readouts counts down to the next sunset and sunrise at the landing site (worked out by running the
planet's spin and orbit forward), with the length of daylight and dark; the dial shows where the sun is in the day.

Docking yourself: fly toward the berth on the front of the station. Within 3 km a guide appears (range, closing speed, distance off the axis, nose angle). Speed is limited near the station, an assist holds you on the axis once your nose is on the berth, and the vessel is captured inside about 70 m.
| N | Sound: Vacuum, Ambience, Music (display only), Off |
| L | Luna: compact, expanded, minimized, hidden |

On a phone or tablet, the on-screen controls change with what you are doing (touch.js). They are laid out like a game:
- **Stick:** put your thumb down anywhere in the lower left and a stick appears under it.
- **Look:** drag anywhere else to look around; pinch to zoom.
- **Right thumb:** a big round button and smaller ones around it.
- **Main action:** what you can do right now (Get in, Get out, Step out, Undock) shows as one large button above them.

The controls switch on with the first touch, including when the desktop browser switches to device emulation after loading. They hide again when a mouse is used. Add `?touch` to force them on, or `?notouch` to turn them off.

| Mode | Stick (left) | Right side | Actions (top right) |
|---|---|---|---|
| Docked | — | — | Undock, Go inside; ··· for views, sound, graphics |
| Flying | steer (yaw, pitch) | throttle slider; Brake, Roll ◁ ▷ held | Dock (near the station) or Mission Control, Cancel course |
| Travelling | — | — | Cancel course |
| In orbit | — | — | Land, Leave orbit, Mission Control |
| Inspect | — | — | Next, Zoom + / −, Back to flight (and pinch to zoom) |
| Lander | fly | Up, Down, Boost held | Step out, Leave the planet |
| On foot | move | Jump; Sprint (tap to latch) | Get in (rover) / Board the lander, Call the rover, To the lander |
| Driving | drive and steer | Brake held; Boost (tap to latch) | Get out, To the lander |
| Inside | walk | Sprint (tap to latch) | Back to the vessel |

One finger on the view looks around (or steers in flight); two fingers pinch to zoom. Tap a marker to set a course;
the speed levels stay at the top left. The stick is analog.

## Graphics levels and performance

Auto picks a level from the device (phones and integrated graphics: Low; Apple M-series: Medium; M Pro/Max and
discrete GPUs: High), then keeps the frame rate up: it lowers the resolution when frames run long, raises it again
when there is room, and drops a whole level if the lowest resolution of a level is still too slow. The button shows
the live frame rate.

| | Low | Medium | High |
|---|---|---|---|
| Resolution (× screen pixels) | 0.6–1 | 0.75–1.5 | 1–2 |
| Anti-aliasing (MSAA) | off | 4× | 4× |
| Bloom | off | half resolution | full |
| Shadows | off | 1024 | 2048, soft |
| Planet maps (per cube face) | 512 | 768 | 1024 |
| Grass reach / spacing | 24 m / 0.6 m | 34 m / 0.5 m | 46 m / 0.42 m |
| Trees and rocks drawn to | 480 m | 800 m | 1150 m |
| Ground detail | 5×5 chunks, no fine relief | 7×7, relief to 170 m | 7×7, relief to 260 m |

What changed to make it smooth:
- The planets are rendered once at load into cube maps (colour, relief normals, night lights, clouds) and only
  sampled afterwards. Before, each pixel of a planet ran over a hundred noise functions every frame.
- The surfaces have their own renderer without the logarithmic depth buffer space needs. That buffer turns off the
  GPU's early depth test, which made every blade of grass and leaf cost full shading even when hidden.
- Terrain chunks and tree/rock placement are computed in a background worker (terrain-worker.js, using the pure-JS
  fields.js and noise.js), so moving never stalls a frame. Heights for physics come from the loaded map.
- Trees and rocks have three levels of detail; only the nearest cast shadows. Models are indexed (about 6× fewer
  vertices than before).
- You land once the ground, plants and shaders are ready, behind the fade, instead of watching them pop in.

## What is in it

- Three vessel designs (A Survey, B Lancet, C Courier), chosen at Mission Control, built with detailed parts: foil insulation, truss, tanks, radiators, solar arrays, antennas, thrusters and lights.
- Mission Control: a large station with a rotating habitat wheel, lit windows, docking ports and solar arrays.
- Docking: the vessel starts berthed. Undocking releases it, backs it out and turns it; returning flies a final approach along the docking axis and latches.
- Thrusters: every steering nozzle fires only when its push is needed (turning, docking, braking); the main engine glows with actual acceleration.
- Bloom, self-shadowing, reflections and a light cast by the nearest planet. Graphics levels and adaptive resolution (below).
- Four procedural worlds with atmosphere, clouds and day/night; The Arena has auroras and floodlit grounds on its night side.
- Journeys: about 30 s at Cruise, 9 s Fast, 1.6 s Warp. Arrival leads into a slow orbit.
- Luna: the lit side grows with the song's progress (a demo timer, no Spotify connection); the ring shows journey progress.
- Synthesised cabin sound, starting when you board.
- Each surface has its own soundscape (ambience.js), synthesised with Web Audio, with no recordings. Wind comes in random gusts. Apart from birds, nothing is struck or pitched: the worlds are made of air, grit and water.
  - **Technova:** a dry, high wind with its low weight under it; grit skating over the basalt; gravel slipping on slopes. Near the installations: the rumble of plant and its venting.
  - **Ekatva:** leaves and grass; the river, louder as you near it and panned toward it, with spray at the fords; birds by day; insects and croaks by night.
  - **The Arena:** wind through the grass; crowds from the grounds; cheers, sometimes after the crack of a bat; the stands clapping in time; larks by day; crickets and floodlight hum at night.
  - **Cosmos:** mostly your suit, its fan and your breathing. Also a wisp of thin wind, frost fizzing in the sun, ice settling in long low swells, and the Observatory's servos.
  - **The rover:** motor whine that rises with speed, wheel crunch, and splashing in water.
- **First or third person (C):** on foot, in the rover and in the lander. Scrolling all the way in also switches to first person, and scrolling out switches back. On touch screens a "1st person / 3rd person" chip does the same.
  - On foot you see through the helmet, with a slight bob as you walk.
  - In the rover you sit in the driver's seat behind the console.
  - In the lander you look out of the front window, tipped down toward the ground.
- Time keeps running while you are away. A browser stops drawing a tab you are not looking at; on your return, the planets, their spin and the sun move on by the real time that passed. Only the system moves on; you are not.
- The planets orbit the star on tilted orbits (4° to 17°), each with its own year, and turn on tilted axes. Sunrise to sunrise takes 20 minutes on Technova, 30 on Ekatva, 40 on The Arena and 25 on Cosmos. Years run from one to two hours. Day and night on a surface come from that: you land under the vessel, so you arrive in the local time there, and the sun moves across the sky as the planet turns.
- Planets differ in size, shape (oval Technova with a moon, flattened Arena, ringed Cosmos), gravity (0.24 g to 1.08 g), air and wind.
- The star stands for you: granulation, spots, prominences and a corona, with an "about you" card (placeholders) while you orbit it. Too hot to land.
- Surfaces are 12 km across, streamed around you: detailed ground near you, a coarse skirt to the horizon, grass, flowers, trees and rocks, and a large landmark on each world (the Foundry, the Amphitheatre, the Grand Arena, the Great Telescope).
- The lander flies: the same engine on every world, so thrust against gravity, the air's drag and the wind make each one handle differently. Legs have springs; touchdowns are measured.
- The astronaut has a jointed suit, walks, runs, jumps, slides on low-gravity ground and lopes on Cosmos. Helmet lamps and lander headlights come on at night.
- Mission Control has an inside: the Great Chart room, with an orrery and windows onto the real station.
- **Air and light:** distant land fades into haze that is thick near the ground and thins with height, glowing toward the sun (atmosphere.js). The sky brightens at the horizon, scatters light round the sun, and its clouds are lit from the sun's side. Airless Cosmos has no haze.
- **Trees are grown:** a trunk with a root flare, limbs curving up, smaller branches, and leaf clusters that glow when the sun is behind them and flutter in the wind. Ekatva has rounded autumn broadleaves, the Arena spreading umbrella trees. Three levels of detail. Grass blades are rounded and vary in height and colour; fields have colour patches and clumps.
- **Weather** (weather.js): every world with air drifts from one kind of weather to the next, each lasting a few
  minutes and changing over about a minute. The readout names it ("Overcast", "Rain coming in"); Y moves it on.
  - **Ekatva:** clear, scattered cloud, cloudy, overcast, rain, and mist lying in the low ground (likelier at dawn).
  - **The Arena:** clear, scattered cloud, cloudy, overcast, rain.
  - **Technova:** clear, hazy, and dust storms: rust-brown air, the sun dimmed, the hills gone, grit driving past.
  - **Cosmos:** none; there is almost no air.
  - Cloud closes over the sky and turns it grey, the sun and its shadows fade, colours flatten and the distance greys.
    Rain falls in streaks slanted by the wind (not indoors), with its hiss and patter; heavy rain brings lightning in
    the clouds and thunder a few seconds later. Rain only comes out of cloud, and mist clears to a fair sky.
- **Landing:** the ground is prepared while the lander separates and falls (buildings are put up a piece at a time
  between frames), so arriving takes a short fade through the colour of the planet's sky instead of a dark wait.
- **Buildings you can walk into** (buildings/, one file per world, built with buildings/kit.js):
  - **Ekatva:** a golden-sandstone hill fort: battered walls, round bastions, a great cusped gate, a courtyard with a pool, and a three-storey palace with jharokhas, jali screens and chhatris. Inside: the pillared audience hall with its dais, and a side chamber. The amphitheatre has aisled tiers, a stage with an arched backdrop and an arcade round the rim.
  - **Technova:** the landing pad with blast deflector and service tower; the Workshop hangar with six project bays, a gantry crane and a mezzanine catwalk; habitat modules, tank farm, solar field and antenna mast; the Foundry's launch gantry, assembly hall and cooling tower.
  - **The Arena:** a red-brick pavilion with a clock tower, balcony and members' seats, and inside it the Long Room (panelling, honours boards, fireplace, chandeliers); the cricket ground with scoreboard, sightscreens and stands; the Grand Arena stadium.
  - **Cosmos:** the Observatory (airlock, lab, control room, and the telescope room under the open dome, with a balcony), the five Array dishes, and the Great Telescope in its crater.
  - **Upper floors you can climb to:**
    - Ekatva fort: courtyard stairs to the arcade roofs and the wall walk all round, every bastion top, the palace wing roofs, the upper gallery over the audience hall with its three jharokha balconies, and the roof terrace.
    - Technova: the Workshop mezzanine and catwalks, the control tower (a stair inside up to the glazed cab), the habitat modules, the Foundry gantry (a stair in every storey up to a viewing deck at 100 m), a spiral stair round a fuel tank to its crown, and the antenna mast's first platform.
    - The Arena: the pavilion's stair hall, Upper Room and balcony; in the Grand Arena, stairs into the lower stand up to the club walkway, and a stair core to the upper tier and its top rows (one sector, facing the Ground).
    - Cosmos: the Observatory balcony and a new observing gallery at the foot of the dome, a service platform on each Array dish, and a viewing deck off the crater wall at the Great Telescope.
  - **Staircases are designed** (buildings/stairs.js): straight, dog-leg (two flights and a half landing), imperial (one
    flight parting into two that return to a gallery) and spiral plans, in solid sandstone with parapets, polished stone
    with turned balusters and pedestals, timber (stringers, treads and risers, newel posts) or steel (grating, tube
    rails), at an even 0.18 m rise and 0.29 m going, with landings and stairwells cut in the floors above. They stand in
    stair halls and cores, on the buildings' axes or in mirrored pairs: twin dog-legs in the fort's audience hall and in
    both pavilion wings, stair cores in the stadium and the control tower, steel flights in the gantry and mast towers,
    a spiral in the Observatory. You walk up a staircase smoothly (it is a slope under the treads), steps ease instead
    of jolting, and going down keeps your feet on the stair. `&stairtest` on Technova shows a yard of every plan.
  - Walls block you (oriented boxes), floors and steps carry you (only within a step of your feet, so you can walk under balconies), and inside a room the camera stays under the ceiling and the daylight dims. Windows and lanterns glow at night.
  - Boards and screens inside read live from public sources (`content.js`): the fort's archive board (forts and
    palaces), the Workshop's six bays (great engineering), the Pavilion's honours board (cricket's greats) and its two
    paintings (famous grounds), and the Observatory console (spaceflight news), with pictures where Wikipedia has one.
    They turn to the next item every 40 seconds.

## Live content

Nothing about the places is written into the game: each one has a theme and reads it live, and the line you see near
a place (and the scan) adds what it read.

| Place | Reads |
| --- | --- |
| Fort, river, Russet forest, Amphitheatre (Ekatva) | Wikipedia: forts and palaces, books, myth and philosophy, cinema and music |
| Ground, Pavilion, Grand Arena (The Arena) | Wikipedia: grounds, cricket, sport |
| Observatory, Great Telescope (Cosmos) | Wikipedia: sky objects, deep sky |
| The Array, the console screen | Spaceflight News API |
| Workshop (Technova) | Wikipedia: engineering |
| Foundry | Launch Library 2: the next launches |
| Antenna mast, the star | GitHub: the maker's most recently pushed repositories |
| Luna's shelves | Wikipedia: a book, a film or music, a sky object, and on this day |
| Arriving on a world | Open Trivia DB: a question, and its answer ten seconds later |

All of them allow requests from a browser (CORS) and need no key. Answers are cached in `localStorage`
(`viyat-live-*`: Wikipedia a week, on this day a day, trivia 12 h, launches 6 h, news 3 h, GitHub 1 h). Wikipedia is
asked one request at a time, a source that fails is asked again later (15 s, 45 s, 2 min, then every 5 min), and
offline a board shows the names of what it would read about. The topic lists are at the top of `content.js`.

## The star map

**M** in space (or the Map button top right, or *Star map* in the touch menu) opens a flat map of the whole system
seen from above (`starmap.js`): the Star, the four worlds at their live places on their orbits (a tilted orbit is a
slightly squashed ring), their moons once you zoom in, Mission Control, your vessel as an amber arrow along its
heading, and the course as a dashed amber line. Drag to pan, scroll or pinch to zoom (zoomed in, the view rides with
the nearest world), 0 for the whole system, V to find the vessel. Hovering shows a card: what it is, the distance,
the travel time at the current speed level, a world's places and moons, a moon's size and note. Clicking a world,
a moon, the base or the Star sets a course there and closes the map; a moon is a course like a world (you arrive in
orbit round it) but too small to land on. M or Esc closes it.

## A quiet screen, a tutorial, every key

- **The tutorial**: six short cards the first time you board (Skip tutorial, or replay it from the help sheet).
- **The HUD keeps quiet**: the key hints, the sun panel's detail and a place's card fade once nothing has changed
  for seven seconds, and come back when something does (or the pointer goes to them). A place's card shows its name
  and one line; what its theme holds right now opens with **I** (or a click on *read more*). With a keyboard the
  action row shows only what matters where you stand; with no music playing, Luna is only the moon.
- **Help** (**?** or the ? button): every key in every mode, the games and quizzes included, and *Change keys*.

## Games, quizzes and tasks

On foot, **R** plays what is where you stand, and **J** opens the journal.

- **Cricket at the Ground** (The Arena; `games/cricket.js`): stand inside the rope and press R. You bat at the crease
  of the real pitch against the VIYAT-1 bowling machine: two overs, three wickets. A D / arrows / the mouse aim,
  Shift goes over the top, Space or a click swings, and timing decides everything (an edge flies behind to the
  keeper and slip). Nine fielders and a keeper chase the ball; bowled or caught is out, over the rope is four or six.
  The old scoreboard, the electronic board and the Grand Arena's screens show the innings live, the last innings
  afterwards, and the target (your best plus one).
- **Hall of Fame**: the Pavilion's honours boards letter the five best innings (name, runs, balls, sixes, date), with
  the game's legends below, read live.
- **Penalties in the Grand Arena** (`games/penalties.js`): walk down onto the pitch and press R. Five from the spot at
  the east goal, then sudden death until you miss. Aim with the mouse or A D W S, hold Space (or the mouse button)
  for power and let go; past 85 % it climbs over the bar. The keeper reads you more often as it goes on. The big
  screens show the shootout and the best one.
- **Quizzes** (`games/quiz.js`): R at a place: picture quizzes at the Fort, the Workshop, the Pavilion, the
  Observatory and the Great Telescope (photographs from Wikipedia, charts and maps left out), trivia at the river,
  the Russet forest, the Amphitheatre, the antenna mast, the Foundry and the Array (Open Trivia DB). Five questions,
  keys 1-4, fifteen seconds each; the best at each place is kept.
- **Journal** (`tasks.js`): 28 tasks across the four worlds and between them (visit places, cross a ford, hit a six,
  get lettered, score all five penalties, find the maker's initials in the sky, …), ticked as you do them.
- **Missions** (`missions.js`): a short story on each world, five or six steps, told by Luna. *The relay is down*
  (Technova: drive to the antenna mast, scan it, make a part at the Workshop bench, plant a beacon, photograph the
  mast after dusk), *The keeper's road* (Ekatva: the Fort, an end of archery, a ford, a scan in the Russet forest, a
  seat in the Amphitheatre), *Opening day* (The Arena: the Ground, an innings, the Pavilion's records, the jetpack
  rings, a shootout, a wave to the stands) and *First light* (Cosmos: the Observatory, a constellation, the Array, a
  photo of one of its moons, a course to that moon on the star map, then home to Mission Control). The next stop is
  an amber pip on the compass and an amber label; a line under the top bar says what to do. The first landing on a
  world offers its mission once (Accept · J / Later); otherwise start, follow or abandon one in the journal. Each
  gives a title and a suit stripe to wear (`viyat-missions` in `localStorage`).

Records, quiz bests, tasks and missions live in this browser's `localStorage` (`viyat-rec-*`, `viyat-tasks-*`, `viyat-missions`): the Hall of
Fame is yours, not a shared leaderboard (that would need a server).

## Luna's music

With the sound on **Music** (N), Luna plays music composed live in the browser (`music.js`, Web Audio): a new piece
every three or four minutes, each with its own key, scale (dorian, aeolian, lydian, pentatonic, Yaman, Bhairavi,
Malkauns, …), tempo and voices (pad, bass, plucked arpeggio, bell melody, breath), through a generated reverb, with
a title from the world you are on. *Next piece* in Luna's panel moves on. No files, no streaming, nothing to sign
into.

## The maker's marks

Viyat is made by Keshav Laddha ([keshav-const](https://github.com/keshav-const)), and it says so wherever a copy would
show it (`maker.js`): a banner in the browser console and `window.viyat`, the page's author metadata and `humans.txt`,
the star's card (the centre of the system is the maker), the boards in every world, and a credits screen. Two to
find: type **keshav** anywhere (after the K, the letters of the name are kept from the game, so typing it moves
nothing), and look for his initials among the stars (hold the view on them to tick the task).

## Moons and the real sky

**Moons** (`moons.js`). Every world has its own, made once from a seed with no image files: a sphere pushed in and out
by noise and by impact craters (many small, a few large, some fresh with bright ejecta), then stretched. The big ones
are nearly round but not quite; the small captured rocks are lumpy potatoes with their long axis locked on the planet.

| World | Moons |
| --- | --- |
| Technova | Rivet (a small rock faster than the day, so it rises in the west), Spindle (small, dark, far out) |
| Ekatva | Chandrika (a large pale moon with dark lava plains) |
| The Arena | Laurel (grey, cratered, nearly round), Puck (small and quick: round in 15 minutes) |
| Cosmos | Parallax (battered, just beyond the ring), Rime (a tiny cracked ball of ice), Umbra (large, dark, slow) |

They circle in their planet's equator on the real clock (`Date.now()`), measured from the line to the star, so every
visitor sees the same moon in the same phase at the same moment, and the star's light makes the phases. A moon that
passes through its planet's shadow darkens (an eclipse). From the ground, a world's moons rise, cross and set at their
true size and direction with the right phase, faint by day and clear at night. In space they carry small labels
near their planet.

**Earth's Moon and the sky calendar** (`sky.js`). Luna's moon is tonight's real Moon (from the date: the Moon's
elongation with its main periodic terms, Meeus ch. 47-48) when the music is off; her panel says e.g. "Waxing gibbous
· 82%", and the Observatory on Cosmos says it too. **Tonight in the sky** (Luna's panel) lists what is on now and
what comes next, in your local time, with no upkeep: every event has a start and an end and is only on inside them.

- Meteor showers every year from one table (IMO working list: active window, peak, rate): Quadrantids, Lyrids, Eta
  Aquariids, Southern Delta Aquariids, Perseids, Draconids, Orionids, Leonids, Geminids, Ursids. While one is
  active, meteors streak out of its radiant across every Viyat sky at night (more near the peak), and now and then in space.
- Equinoxes and solstices (Meeus ch. 27), new and full moons and supermoons (true phases, Meeus ch. 49; a supermoon
  is a full moon nearer than 361,900 km).
- Solar and lunar eclipses 2026-2035 from NASA's catalogue (eclipse.gsfc.nasa.gov; penumbral ones left out).
- Spacewalks, dockings and landings, read live from Launch Library 2 (`event/upcoming`, cached 4 h in
  `viyat-live-ll2events`, asked again later and more rarely when it fails).

When something is on, one short note says so (once per event a day, remembered in this browser), and Luna mentions a
full moon, an eclipse or a shower's peak. Test aids: `&date=2026-12-14` (the Geminids' peak; local 22:00, or
`2026-12-14T03:00`) moves the sky's clock; `&meteors=10` forces a meteor rate; `?shot=moon-chandrika&ma=1.6&mk=4`
looks at a moon close up (`ma`: angle from the sun line, `mk`: distance in radii).

## Not in it yet

A shared, online Hall of Fame (needs a server). Not yet measured on real phones.

## Screenshot presets

`?shot=surface-arena&landed&sun=-12` (sun height in degrees; `&walk` to step out, `&fly=30` to hover), `system`, `starclose`, `undock`, `approach`, `rcs`, `inspect-arena`, `planet-ekatva`, `planet-arena`, `night-arena`, `planet-technova`, `planet-cosmos`, `cockpit`, `warp`, `design-0` … `design-2`, `mc`, `moon-rivet` (any moon's name).

Test parameters: `&q=low|medium|high` forces a graphics level; `&bake=64` uses small planet maps (fast in software
rendering); `&touch` shows the touch controls; `&errors` shows script errors on the page; `&at=x,z` (with `&walk`) puts the astronaut at a point on the surface; `&weather=rain` (clear, fair, cloudy, overcast,
rain, mist, hazy, dust) starts in that weather.

## Licence

MIT, © 2026 Keshav Laddha ([keshav-const](https://github.com/keshav-const)). Use it, change it, build on it: keep
the copyright notice in `LICENSE` with any copy. The live content belongs to its sources (Wikipedia text is CC BY-SA;
pictures carry their own licences on Wikimedia Commons).
