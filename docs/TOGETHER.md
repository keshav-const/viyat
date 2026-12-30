# Together

Together lets up to six people explore Viyat at the same time. Press **K** (or the Together button, top right) to
open the panel and host or join a room.

There is no game server and no database. Browsers connect directly to each other over WebRTC, using
[PeerJS](https://peerjs.com). PeerJS's free public broker only introduces the browsers to each other; after that the
game's messages go straight between players. Nothing about a room is stored anywhere, and when the room ends its
code is dead. The PeerJS library (1.5.4) is loaded from esm.sh only when you host or join a room.

## Rooms

### Hosting and joining

Before hosting or joining, pick:

- **Your name:** 2 to 16 letters, digits, spaces, dots, dashes or underscores. Names with offensive words are
  refused. If someone in the room already has your name, a number is added (for example "Asha 2").
- **Your suit colour:** one of eight: Saffron, Teal, Crimson, Olive, Cobalt, White, Sand and Graphite. If someone
  in the room already has your colour, you get the first free one.

Your name, colour and chosen room length are remembered in this browser.

**Host a room:** choose how long it lasts (30 minutes, 1, 2, 3 or 4 hours) and press Host a room. You get a code of
8 letters and digits, shown as `XXXX-XXXX`. The code never uses 0, O, 1 or I, so it is hard to misread. Copy code
copies it, and Copy link copies a link like `https://viyat.vercel.app/?room=CODE`.

**Join a room:** type the code (with or without the dash) and press Join. Opening a `?room=CODE` link opens the
panel with the code filled in.

If joining fails, the panel says why: no room answered with that code (it may have ended), the room is locked, the
room is full, the host removed you, or the room has ended.

### How a room works

- **Up to six players.** Everyone connects to everyone (a mesh), so nothing is relayed, and losing one player only
  loses that player.
- **The host** keeps the room's state (who is in, their numbers and colours, when it ends, whether it is locked) and
  copies it to everyone.
- **Lifetime.** The room ends at its set time, or when the last player leaves. Everyone is warned when 5 minutes
  and 1 minute are left. The panel shows when it ends and how long is left.
- **Extend.** The host can extend the room once, by 1, 2 or 3 hours.
- **Lock.** The host can lock the room to new players, and unlock it again.
- **Remove.** The host can remove a player from the list or from their card (after a confirmation). A removed
  player cannot join that room again.
- **Host hand-over.** If the host leaves, the member who has been in the room longest becomes the host. If two
  joined at almost the same moment, every browser makes the same fair draw. The new host takes over the room's
  door and it carries on to the same end time.
- **Leave room** leaves at once. Toasts say when someone joins, leaves, loses the connection, or becomes the host.

## Seeing each other

- **Numbers.** Each player gets a number from 1 to 6: the lowest one free when they join.
- **Colours.** Each player's astronaut is drawn in their suit colour, and their beacons light up in it.
- **Name plates.** Over each friend is a plate with their number. Within 150 m it also shows their name and
  distance. A phrase they say shows as a speech bubble on their plate.
- **Smooth movement.** Each player sends where they are about twelve times a second on a planet (four times a
  second in space). Friends are drawn 120 ms in the past, between two reports, so a late or lost report does not
  make them jump.
- **What you see.** On your world, a friend's astronaut walks, runs, sits, waves and flies the jetpack with the same
  movements as yours. In space you see their ship.
- **The radar** (on a planet only) shows friends on your world round you, with a line for the way each is heading.
  It zooms out to fit everyone, from 50 m to 2 km.
- **The list** under the radar shows everyone else: their distance if they are on your world, or which world they
  are on (or "in space", "at the station"), with the place they are at or "driving". Click a name for their card.
- **Cards.** A player's card shows their title (from their latest mission, with their suit stripe, or "Explorer"),
  where they are, their badges out of 19, their journal tasks and how long they have been in the room. It has
  buttons for **Go to** and **Follow**, and for the host, **Remove**.
- **Go to** brings you to the player. On the same world you are set down beside them (you must be on foot). On
  another world you go into orbit over it and land beside them, under their sky. In space you are put beside their
  ship. You must undock first, and you cannot go to someone who is at the station.

## Shared weather, clock and sky

- **Clock.** In a room the planets keep the host's clock. If yours drifts from the host's by more than two seconds,
  it catches up, so the sun is in the same place for everyone.
- **Landing.** When you land on a world where friends already are, you land where their sky is, so day and night
  match.
- **Weather.** A world's weather follows the host if the host is on that world, otherwise whoever has been in the
  room longest of those on it. Only that player can change the weather with Y; for the others, Y says so.

## Phase 2: doing things together

### The emote wheel

Hold **Z** (or tap Emotes on a touch screen) and a ring of gestures and quick phrases opens round the middle of the
screen. Point at one and let go, click it, or press its number (1-9, then 0 for the tenth). Esc closes it. A quick
tap of Z still waves.

| # | Gesture or phrase | What friends see and hear |
|---|---|---|
| 1 | Wave | A wave |
| 2 | Cheer | A cheer |
| 3 | Point | A point |
| 4 | Thumbs up | A thumbs up |
| 5 | Bow | A bow |
| 6 | Over here! | "Over here!" with a wave |
| 7 | Follow me | "Follow me!" with a point |
| 8 | Look at this! | "Look at this!" with a point |
| 9 | Wait for me | "Wait for me!" with a wave |
| 0 | Nice one! | "Nice one!" with a thumbs up |
| | Race you? | "Race you?" with a cheer |
| | See you! | "See you later!" with a wave |

When a friend says a phrase:

- a short chime plays;
- an alert card shows their number, name, the words and where they are (up to four cards at once);
- the words are spoken aloud by the browser's own speech synthesis, at a slightly different pitch and rate for each
  player number, so voices can be told apart;
- the phrase shows as a bubble on their name plate.

All of this is quiet when Sound is Off. Outside a room, a phrase only plays your gesture and reminds you that
friends hear phrases in a room.

### Follow

**Follow** on a player's card walks you toward them on foot, turning your view their way. You run when they are more
than about 14 m away and stop about 3.5 m from them. Any move of your own, or Esc, stops following. If they leave
your world, following stops and a toast suggests Go to.

### Group photo

**Call a group photo** in the panel (once there are at least two players) tells everyone. Every player gets an alert
and hears "Group photo! Gather round." A five-second countdown runs, everyone cheers at zero, and the caller's camera
takes the picture. The photo's caption names the friends in it. See [Photo mode](PLAYING.md#photo-mode).

### Shared beacons

Your beacons are sent to the room whenever they change. Friends see them where you planted them, lit in your colour.

### Friends' vehicles

A friend at the wheel of their rover is drawn sitting in it, with the wheels turning and the lamps lit at night. A
friend in their lander is drawn with its engines firing. In space you see their ship.

### Lamps

At night, a friend's helmet lamp and their rover's headlamps show as soft beams. These are drawn glows, not real
lights, so adding friends does not make the game rebuild its materials.

### Positional sound

You can hear friends near you: their footsteps, the hiss of a jetpack, a rover's motor whining with its speed, and a
lander's engine rumbling with its thrust. Each sound is placed where they are, panned and fading with distance.
Friends more than about 160 m away are not heard. The air matters: on Cosmos, which has almost no air, only the
faintest sound carries. Nothing plays when Sound is Off.

## Riding together and head-to-head (Phase 3)

### Vehicles with more seats

There are two vehicles, both driven with the rover's controls and handling:

| Vehicle | Seats | How to get it |
|---|---|---|
| Rover | 2: the driver and one beside them | Unloaded beside the lander when you first step out; F calls it to you |
| Crew Crawler | 6: three rows of two, each row a little higher than the one in front | On foot, press U to swap the rover for the Crawler in the same spot (U again swaps back) |

The Crew Crawler is about 7 m long on eight wheels, each following the ground under it, with an open roll cage,
quilted bucket seats, grab handles, side steps, a cargo rack and a mast beacon. At night it has headlamps (H for
dipped or high beam) and its tail lamps brighten when it brakes. Swapping is only possible on foot.

### Riding with a friend

1. Your friend gets into their rover or Crawler (E) and stops.
2. Walk up to it and press E. If your own vehicle is parked nearer, E gets into yours instead.
3. Their game gives you the first free seat, front to back, and you are carried in it as they drive. Your screen
   says "Riding with" and their name; the camera rides behind the vehicle and you can drag to look round. Emotes
   (Z) still work.
4. Press E to step down beside the vehicle.

The driver sees "climbed in" and "got out" messages with the seat number. A seat is refused if the vehicle is full
or still moving faster than about 11 km/h. If the driver gets out, leaves the world or leaves the room, everyone
riding with them steps down. Everyone in the room sees the passengers sitting in their seats, with "riding" on their
plates.

### Head-to-head

You can challenge a friend on the same world to one of five games:

| Game | Where to stand to challenge | Better score |
|---|---|---|
| Cricket | At the crease on the Ground (The Arena) | More runs |
| Penalties | On the Grand Arena's pitch | More goals |
| Archery | At the Fort's range (Ekatva) | More points |
| Rover rally | In your vehicle within 160 m of a rally course's start | Faster time |
| Jetpack rings | On a rings pad | Faster time |

1. Stand where the game starts, open your friend's card (click them in the list) and press **Challenge**. The
   button names the game you can challenge to from where you stand.
2. Your friend gets the challenge on screen and spoken: Enter or Accept takes it, Esc or Not now turns it down. It
   lapses after 30 seconds.
3. Accepting takes them to you. A bar at the top shows whether each of you is ready (for the rally: in a vehicle;
   otherwise standing where the game starts). Either of you can call it off.
4. When both are ready, a shared count of three starts both games at once. Each of you plays your own run; in the
   rally you see each other's vehicles on the course.
5. Each result is sent to the other, and both screens call the winner with both scores. Leaving a game part way
   counts as stopped, which loses to any finished run.

## Controls

| Key | Action |
|---|---|
| K | Open or close the Together panel |
| Z (tap) | Wave |
| Z (hold) | Emote wheel |
| 1-9, 0 | Pick from the open wheel |
| Esc | Close the panel, stop following, or close the wheel |
| E | Ask for a seat in a friend's vehicle (beside it), or get out |
| U | Swap the rover for the Crew Crawler, or back (on foot) |
| Enter / Esc | Accept / turn down a challenge |

## Privacy

- Your name, suit colour, title, badge and task counts, and your position are sent to the other players in the room.
- They are sent between the browsers in the room. PeerJS's public broker is only used to introduce the browsers to
  each other.
- Nothing is stored on a server. Your own name, colour and preferred room length are kept in this browser's local
  storage (`viyat-together`).
