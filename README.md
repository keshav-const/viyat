# Viyat

Viyat is a small planetary system you can explore in the browser. You start docked at Mission Control, pick a ship
and fly to one of four worlds: Technova, Ekatva, The Arena and Cosmos. From orbit you send a lander down, step
out, and walk, drive a rover or fly a jetpack across the land. Each world has its own gravity, air, weather, day
length and moons, and its own buildings to walk into. There are mini-games, missions, a journal of tasks and
achievements. With **Together** up to six friends can explore at once.

Everything is made in code: the worlds, the buildings, the people, the textures, the sound and the music. Nothing
is downloaded except the libraries, the fonts and a few live feeds (see [Privacy](docs/ARCHITECTURE.md#privacy)).

Designed and built by Keshav Laddha ([github.com/keshav-const](https://github.com/keshav-const)).

**Play it:** https://viyat.vercel.app

## Run it locally

    python3 serve.py

Then open http://localhost:8123. `serve.py` turns off browser caching so a normal reload picks up every change.
To use a different port, pass it as an argument: `python3 serve.py 9000`. There is no build step and nothing to
install. You need an internet connection, because Three.js and the fonts load from CDNs, and a browser with WebGL 2.

## Controls at a glance

Press **?** (or F1) at any time for the full controls sheet. The sheet also has **Change keys** and a button to
replay the tutorial. Full tables, including gamepad and touch, are in [docs/PLAYING.md](docs/PLAYING.md#controls).

| Where | Main keys |
|---|---|
| In space | W / S throttle, A / D yaw, ↑ / ↓ or drag to pitch, Q / E roll, Space brake, 1-4 speed level, click a world to set a course, G land (in orbit) or dock, H back to Mission Control, M star map, V inspect, C cockpit |
| Docked | U undock, I go inside Mission Control |
| Lander | W / S forward and back, A / D turn, ← / → sideways, Space climb, Shift descend (hold to land), R boost, E step out, T back to orbit |
| On foot | W A S D walk, Shift run, Space jump (again in the air: jetpack), Q scan, E drive the rover or board the lander, R play what is here, O photo mode, Z wave (hold: emote wheel) |
| Rover | W / S drive and reverse, A / D steer, Shift fast, Space brake, H headlamp beam, E get out, U (on foot) swap for the six-seat Crew Crawler |
| Everywhere | ? help, N sound, L Luna, P graphics level, K Together, J journal |

## What is in it

- **Flight and Mission Control.** Three ship designs, four speed levels, automatic courses, docking by hand or by
  autopilot, an inspect view, and a room you can walk around inside the station. See
  [Playing](docs/PLAYING.md#in-space).
- **Star map.** The whole system from above, live, with orbits, moons, the station and your course.
  See [Playing](docs/PLAYING.md#the-star-map).
- **Four worlds.** Each surface is 12 km across and generated in the browser, with its own landmarks. You can walk
  into the buildings and climb their stairs. See [Worlds](docs/WORLDS.md).
- **On the ground.** The lander, walking, a jetpack, a six-wheeled rover, beacons, a helmet lamp, sitting and
  resting until dusk or dawn, gestures, weather, day and night, moons and a calendar of the real sky.
  See [Playing](docs/PLAYING.md#landing).
- **Photo mode.** Saves a captioned PNG of the view and keeps the last six. See [Playing](docs/PLAYING.md#photo-mode).
- **Games.** Cricket, penalties, archery, stargazing, a rover-parts bench, quizzes, a rover rally and jetpack ring
  courses. There are also four missions, a journal of 44 tasks and 19 achievements. See [Games](docs/GAMES.md).
- **Together.** Rooms of up to six players, joined with an 8-character code. Browsers connect directly to each
  other, so there is no game server and no database. Emotes and spoken phrases, follow, group photos, riding in a
  friend's rover or six-seat Crew Crawler, and head-to-head challenges. See [Together](docs/TOGETHER.md).
- **For developers.** The module map, main loop, terrain worker, quality levels, test URL parameters and the
  tests folder. See [Architecture](docs/ARCHITECTURE.md).

## Tech

- [Three.js](https://threejs.org) 0.187 and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 0.9.18,
  loaded from jsDelivr through an import map in `index.html`.
- Plain ES modules. No bundler, no build step, no npm dependencies.
- Web Workers for terrain, Web Audio for all sound and music, and the browser's own speech synthesis for the
  phrases spoken in Together rooms.
- [PeerJS](https://peerjs.com) 1.5.4 for WebRTC between players. It is loaded from esm.sh only when you host or
  join a room.
- Deployed on Vercel from the `main` branch as static files.

## Project layout

```
index.html          the page: HUD, help sheet, Mission Control overlay, import map
style.css           the HUD and panels
mobile.css          one layout system for phones, tablets and large screens
main.js             space, the station, flight, the HUD, input, modes and the main loop
surface.js          a planet's surface: lander, astronaut, rover, sky, weather, camera
terrain.js          streamed terrain, grass, trees and rocks
terrain-worker.js   builds terrain chunks and scatter tiles off the main thread
fields.js, noise.js the shape of each world's land (pure JS, shared with the worker)
buildings/          one file per world, plus the building kit, staircases and crowds
games/              the mini-games, the player figures and the game records
crawler.js          the six-seat Crew Crawler
together/           multiplayer rooms: networking, avatars, emote wheel, voice, sound, seats, head-to-head
tests/              stand-alone test benches for the astronaut, the players and the fire effects
docs/               this documentation
serve.py            a local server with caching turned off
humans.txt          credits
```

Every source file starts with a comment saying what it does. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#module-map)
has a one-line summary of each.

## Documentation

- [Playing](docs/PLAYING.md): flight, landing, life on the ground, photo mode and every control
- [Worlds](docs/WORLDS.md): the four worlds and their places
- [Games](docs/GAMES.md): the mini-games, missions, the journal and achievements
- [Together](docs/TOGETHER.md): playing with friends
- [Architecture](docs/ARCHITECTURE.md): how it is built, testing and privacy

## Licence

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 Keshav Laddha. Keep the copyright notice with any copy.

The live content shown on boards and in quizzes belongs to its sources. Wikipedia text is CC BY-SA, and pictures
carry their own licences on Wikimedia Commons.
