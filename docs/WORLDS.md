# The worlds

Viyat has four worlds round one Star. Each surface is 12 km across and generated in your browser: the land comes
from `fields.js`, the buildings from `buildings/`, and the places of interest from each building file. You land
near the middle of the map, by the landing site, and the places are a short walk or drive away (the Foundry,
the Grand Arena, the Amphitheatre and the Great Telescope are a few kilometres out).

Every place has a theme. Its card, its boards and its quiz read that theme live from public sources (see
[Live content](ARCHITECTURE.md#live-content)). Walking into a place ticks it off in the journal.

| World | Gravity | Day | Year | Orbit tilt | Moons | Wind |
|---|---|---|---|---|---|---|
| Technova · I | 0.62 g | 20 min | 1 h | 4° | Rivet, Spindle | Light (thin air) |
| Ekatva · II | 1.08 g | 30 min | 80 min | 7° (the other way) | Chandrika | Strong |
| The Arena · III | 0.94 g | 40 min | 100 min | 11° | Laurel, Puck | Strong |
| Cosmos · IV | 0.24 g | 25 min | 2 h | 17° | Parallax, Rime, Umbra | None (almost no air) |

Buildings share a kit (`buildings/kit.js`). Walls stop you, floors and steps carry you, and inside a room the
camera stays under the ceiling and the daylight dims. Windows and lanterns glow at night. Stairs are designed
rather than stacked (`buildings/stairs.js`): every flight has the same rise and going (about 0.18 m by 0.29 m),
with balustrades, landings and stairwells, in four plans (straight, dog-leg, imperial and spiral) and four styles
(masonry, grand stone, timber and steel). You walk up them as a smooth slope. Benches, chairs and stadium seats are
real seats: X sits you down on them.

---

## Technova

The engineering world. Oval, stretched by its moon. Basalt plateaus, iron flats, ore veins and terraced canyons
under thin air and hard light. Its theme is engineering, software and projects. Its weather is clear, hazy or a
dust storm.

### The landing pad

An octagon of concrete plates with a steel blast plate, a painted ring, cross-hairs and edge lights that glow at
night. A curved concrete blast deflector stands to the west. To the east is a lattice service tower with a swing
arm and floodlights. Concrete paths with amber marker posts lead to the Workshop and the habitat, with cable trays
on short posts.

### The Workshop

*"Engineering and software: a great piece of engineering in each bay of this hangar."*

An engineering hangar, 56 by 48 m with a vaulted roof up to 22 m. You can walk in.

- Ribbed charcoal cladding, clerestory windows, copper trim, roof lights and a great door of four sliding leaves.
- Six project bays. Each has a display, a workbench, a tool board, a tool chest and a test stand. Each display
  shows a piece of great engineering, read live from Wikipedia, and turns to the next every forty seconds.
- An overhead gantry crane on runway beams along both walls.
- A mezzanine over a row of eight offices along the back, with catwalks over pallet racks on both sides. A
  mirrored pair of steel stairs climbs to it. Drawing tables and a bench at the rail look over the hall.
- Outside, a control tower on the front corner: an external stair, then a steel dog-leg stair inside a concrete
  core, four storeys up to a glazed cab at 18.5 m that you can see out of.
- The rover-parts bench, a mini-game (see [GAMES.md](GAMES.md#rover-parts-bench)).

### The habitat, tank farm, solar field and antenna mast

These stand round the pad.

- **The habitat:** two modules and a node in the middle, all on one level. Climb the stair to the airlock, go into
  the first module, and walk along the tunnel through the node to the second. Inside: lined walls, a deck, lights
  along the crown and equipment racks.
- **The tank farm:** spheres and tanks inside a low concrete bund wall. A steel stair winds round one spherical
  tank to a platform on its crown.
- **The solar field:** rows of panels, with combiner and inverter cabinets.
- **The antenna mast** (a place): *"Live activity from GitHub is received here."* A lattice mast with red bands,
  obstruction lights, panel antennas and a 9 m dish on an elevation yoke. A stair tower of four stacked dog-leg
  stairs beside it leads to a bridge onto the mast's first platform.

### The Launch Tower

*"A rocket on its launch table over the flame trench, the service tower beside it. A stair climbs to the deck at
the rocket's foot."*

325 m west of the pad. A slim two-stage rocket, white with black bands and fins, stands on a steel table over a
flame trench between two concrete piers. Beside it is a lattice service tower with swing arms, umbilicals, a lift
shaft and floodlights. Around the apron: bollards, scorch marks, a deluge water tower, two propellant tanks and a
low concrete blockhouse.

### The Foundry

*"Larger work: systems, infrastructure and what is being shipped to orbit."*

A launch complex 2.9 km from the pad, on an octagonal concrete apron. Its board reads the next launches live
(Launch Library 2).

- **The launch mount:** a two-stage rocket, white with a copper interstage and black bands, on a steel table over a
  flame trench.
- **The service gantry:** a 110 m lattice tower with platforms every 10 m, swing arms and a lightning mast. A steel
  stair climbs inside it, two stacked dog-legs a storey, to the top platform at 100 m.
- **The main hall:** a steel mill, 48 by 96 m. Along its axis: an electric arc furnace with its tapping ladle, a
  ladle furnace, a caster under the ladle crane, a roller table through two rolling stands, and a coiler. Two
  overhead cranes run above. A mezzanine along the west wall holds offices, a control room over the line and a
  break room, with a crane walkway above it.
- **The fabrication annex:** a sawtooth roof over bays with a plasma cutting table, a press brake and welding booths,
  and a raised loading dock with trailers backed up to it.
- **The yard:** silos with a bucket elevator and a conveyor gallery, a baghouse and two stacks, a tank farm of two
  spheres and four tall tanks, pipe racks, a flare stack with a flickering flame, a cooling tower, floodlight masts
  and a low control building.

---

## Ekatva

The largest world. A russet forest, gold grass, a sandstone belt and silt seas under amber air, with a river
running south. Its theme is history and heritage, forts, books, cinema, music, philosophy and mythology. Its
weather runs from clear to rain, with mist in the low ground at dawn.

### The Fort

*"History, heritage, and the forts and architecture of Rajasthan."*

A golden-sandstone Rajput hill fort on a plateau, built in large dressed blocks.

- **Walls and bastions:** battered curtain walls with merlons and round bastions (burj), each topped with a
  chhatri. A wall walk runs round the top, with steps up onto every bastion.
- **The gate (pol):** a great arch with brass-studded doors standing open, a grand jharokha over the arch, and
  broad steps up to it.
- **The courtyard:** four parterres edged in red sandstone with small fountain basins, a marble pool with a lotus
  fountain, and lantern posts that glow at night. Arcades (dalans) of seven bays line both sides. On each side a
  broad stair climbs to the arcade's roof terrace, and a second flight goes on up to the wall walk.
- **The palace (mahal):** a front arcade of seven piers and cusped arches. Inside is the pillared audience hall:
  columns joined by cusped arches, a marble floor, a coffered wooden ceiling, and a dais at the back under a marble
  baldachin with a gilded Bengal roof. A mirrored pair of marble dog-leg stairs leads to the upper gallery, which has
  three jharokha balconies over the courtyard. Stair halls in the side blocks climb to the wing roofs and on to the
  terrace. Above that, a third storey and an open pavilion (baradari) under the main dome.
- **The east chamber:** off the hall, with niches, a marble bench and an archive board that reads forts and palaces
  live.
- **The archery range** runs down the courtyard's west side (see [GAMES.md](GAMES.md#archery)). The jetpack ring
  course goes up and over the Fort's wall between its towers.

### The river and its fords

*The river: "Books, read and reading, along the slow water."*

The river flows south past the landing site. Its banks are too steep to climb out of, and it is deep enough to
float in; the current carries you downstream. There are three fords, shallow gravel crossings where the rover can
drive through: **The ford**, **The upper ford** and **The lower ford**.

### Russet forest

*"Mythology and philosophy."*

Autumn broadleaves in rust, orange, gold, crimson and amber, with fallen leaves under them.

### The Amphitheatre

*"Cinema and music."*

A grand open-air theatre in the Fort's sandstone and marble, about 1.9 km from the landing site.

- **The bowl (cavea):** a little more than a half circle. Lower tiers rise from a polished marble orchestra to a
  walkway round the bowl. Upper tiers rise from there to a covered colonnade round the top. Radial stairs climb
  between the wedges of seats, and you can sit on the tiers.
- **Ways in:** four vaulted tunnels (vomitoria) climb from arched doors in the outer wall onto the walkway. Open
  passages at the two ends of the bowl lead in past gateways.
- **The stage:** raised, with a three-storey backdrop of columns, cusped arches, a balcony and jharokhas, crowned
  with chhatris between two tall towers of red stone. Behind it is the backstage hall, with mirrored stairs up to the
  balcony.
- **At night:** torches round the walkway, lanterns in the colonnade and tunnels, lamp pillars (deepstambha) by the
  stage and gateways, and one lamp over the stage.

### The Stepwell

*"A deep stone well: flights of steps go down in terraces to cool, still water, with arcaded galleries on the far
side."*

A baori dug down to the water. On three sides, terraces drop in seven steps, with pairs of flights meeting in a Λ
against each drop, so the walls read as a criss-cross of stairs. The fourth side is a pavilion wall with three
storeys of arcaded galleries opening onto the pit; you can walk into them from the treads. A paved plaza runs round
the rim, with chhatris on the pavilion roof, gateways with torches where the top flights start, niches lit at dusk,
pots by the water, moss on the wet treads and a well wheel over the pit.

---

## The Arena

Flattened at the poles. Grassland, flower plains, salt flats and mineral lakes. The grounds are floodlit, and
auroras show on the night side. Its theme is cricket and sport. Its weather runs from clear to rain.

A path of festoon lights leads from the landing site.

### The Ground

*"Cricket: matches, teams and players, under lights that never go off. The great grounds of the game."*

A cricket ground with a real pitch, stumps and bails, a boundary rope and a white picket fence with a gate below the
Pavilion. Around it: wheeled sightscreens at each end, floodlight towers, benches round the boundary, an old timber
scoreboard and an electronic board on the bank opposite the Pavilion, and open stands on the bank. The
scoreboards show the innings being played. This is where you bat (see [GAMES.md](GAMES.md#cricket)). The jetpack
ring course circles the Ground's bowl.

### The Pavilion

*"The records room: scores, tournaments and statistics."*

Red brick and white stone on a rusticated plinth, with Dutch gables, octagonal turrets with copper spires, and a
clock tower with an open belfry, a bell and a copper cupola.

- **The Long Room:** tall arched windows to the pitch, panelling, a fireplace with a marble surround, chandeliers,
  high chairs by the windows and a long table. On the back wall are the honours boards, which are the Hall of Fame:
  the five best innings played in this browser, lettered in gilt, with some of the game's legends below, read live.
  Two paintings show famous grounds, also read live.
- **The Upper Room** above it, with a long table and chairs, and a balcony on cast-iron columns.
- **Stair halls** in both wings: a timber dog-leg stair under a double-height well.
- **Members' seating:** stepped tiers falling to the lawn, with a grand flight up to the Long Room's door.

### The Grand Arena

*"The big occasions: tournaments and the sport you follow beyond cricket."*

A stadium for athletics and football, about 2.7 km from the landing site.

- **The bowl:** a rounded rectangle of 78 structural bays. Three tiers: a lower tier of 24 rows, a middle tier of
  14 and a steep upper tier of 26. Seats are in the team's colours.
- **Concourses:** three levels (L1 at +6 m on a podium reached by grand stairs, L2 at +18 m, L3 at +31.8 m), with
  tunnels from each into its tier. Helical ramp towers at the four corners climb from the podium to L2 and L3.
- **The roof:** a spoke wheel of cables holding a translucent membrane over the stands, with a floodlight gantry
  under the inner ring and two big screens over the ends. A steel exoskeleton and twisted metal ribbons wrap the
  outside.
- **The field:** a running track, a football pitch with goals, LED boards and players' tunnels. Steps lead down from
  the lower tier onto the pitch.
- **The crowd:** the stands are about two thirds full, and the crowd jumps up and cheers at the games.
- **Seats:** three aisles of the main (north) stand are left free for you to sit in.

Penalties are taken at the east goal (see [GAMES.md](GAMES.md#penalties)).

### The Courts

*"Tennis: three hard courts under floodlights, with a small covered stand along one side."*

Three hard courts with nets, umpire's chairs, players' benches, scoreboards, chain-link fencing with windscreens and
floodlight poles. A covered stand of six stepped rows runs along the west side. North of the courts is a brick
clubhouse with a white verandah, a louvred turret, chimneys and a flagpole.

---

## Cosmos

The smallest world, with an ice ring. Ice plains, fractures, crater basins and bare rock under thin, clear air.
There is almost no air, so there is no weather and no haze, and the sky is dark and full of stars. Its theme is
astronomy and space science. Structures are insulated white and aluminium, with stark lights and red light indoors
at night.

### The Observatory

*"Astronomy: celestial objects, catalogues and images."*

You can go inside.

- **The dome:** a drum with a rotating dome, its shutter slit open toward the telescope's target. A walkway with a
  railing runs round the dome's base outside.
- **The telescope:** a 4 m reflector with an open truss on an alt-az fork mount and a concrete pier.
- **Inside the drum:** two mirrored steel flights rise to a ring balcony round the back. From there a steel spiral
  climbs to an observing gallery at the foot of the dome. Equipment racks stand under the balcony, and the night
  assistant's console faces the telescope. Red floor lights take over at night.
- **The control and lab wing:** a control room with two rows of desks facing a wall of screens (one reads
  spaceflight news live), and a lab with a camera, a spare mirror and suits by the airlock.
- **Outside:** an airlock, radiators, cable runs, a communications mast and a rover pad with a charging post and a
  floodlight mast.
- **Its place card** also says what Earth's real Moon looks like tonight.

Stargazing is played here and at the Great Telescope (see [GAMES.md](GAMES.md#stargazing)). The jetpack ring course
spirals up round the dome.

### The Array

*"Space missions and live feeds arrive here."*

Six steerable radio dishes on a Y (three arms of two), all pointing at the same patch of sky. Each 13 m dish stands
on a concrete pedestal with a service platform and stair, and a turning yoke with a deck reached by a ship's ladder.
Walkways, covered cable trenches and amber bollard lights run along the arms. In the middle is the correlator and
control building: an airlock, a lobby with suits and a bench, a control room glazed toward the dishes, a correlator
hall of racks on a raised floor, and a power room.

### The Great Telescope

*"Deep-sky observing: the objects you follow and the images you make."*

A dish filling a crater bowl, about 2.9 km from the landing site. Three towers hold a receiver platform on cables
above it, with a catwalk from the first tower. The platform has a bow-shaped feed arm and a receiver dome. A
viewing gallery runs out from the crater wall over the dish, reached by a pair of mirrored steel stairs, with
viewing binoculars.

### The Sundial

*"A stone sundial big enough to climb: the stair is its gnomon, set for latitude 38° north, and its shadow crosses
the hour marks on the two great arcs."*

A masonry equatorial dial in the manner of the great Indian observatory instruments. A triangular gnomon wall whose
sloping top is a stair toward the pole, with a small pavilion on top. Two quadrant arcs in veined marble are marked
in hours, quarters and five-minute marks (the west arc for the morning, the east for the afternoon). On the plinth
there is also a hemispherical bowl with cross-wires and a ring of pillars round a central pole, with bronze plaques,
lanterns and a paved way from the landing ground.

---

## Places at a glance

| World | Places |
|---|---|
| Technova | The Workshop, Antenna mast, The Foundry, The Launch Tower |
| Ekatva | The Fort, The river, The ford, The upper ford, The lower ford, Russet forest, The Amphitheatre, The Stepwell |
| The Arena | The Ground, The Pavilion, The Grand Arena, The Courts |
| Cosmos | The Observatory, The Array, The Great Telescope, The Sundial |
