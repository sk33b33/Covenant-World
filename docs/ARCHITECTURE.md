# Architecture

## Goal

A shared, roaming overworld where players see each other move around in real
time and can challenge one another into a TCG battle — targeting up to ~1000
concurrent players across the whole game, without needing one server process
to track all 1000 of them at once.

## Why zones, not one giant shared map

Broadcasting every player's position to every other player is O(n²) — at
1000 players that's ~1,000,000 position messages per tick, which no single
process handles smoothly. Real games with this shape (including Pokemon's
own multiplayer spinoffs) solve it by capping how many players share one
simulated space and splitting the rest into parallel copies of that space.

**Decision: each zone instance caps at 100–150 concurrent players.** At
1000 total players that's 7–10 zone instances running at once, each cheap
enough for a single process to simulate. A player entering "Genesis" is
matched into whichever Genesis instance has room, and a new instance opens
when the existing ones are full.

Two players in the same zone but different instances never see each other.
That's the trade the design makes: a zone is a *place*, not a single shared
room, and "which copy of the place am I in" is decided at the door. Grouping
friends into the same instance is a known gap — `joinOrCreate` currently
takes whichever instance has space.

## World map

Six zones, one per chapter of The Covenant's card game story mode
(`src/data/story` in the sibling `The-Covenant` repo) — Genesis through
Revelation, in that order, connected west to east so walking the map
retraces the story's arc. Each zone's theme matches its chapter's energy
type, which the card game already defines: Genesis is light, Exodus fire,
Kings earth, Prophets spirit, Gospel water, Revelation shadow.

| Zone | Chapter subtitle | Theme | Setting |
| --- | --- | --- | --- |
| `genesis` | In the beginning | light | Eden — a garden fed by a gentle river |
| `exodus` | Let my people go | fire | the wilderness — sand, one oasis |
| `kings` | A crown and a harp | earth | the royal city — streets and stone |
| `prophets` | A voice in the wilderness | spirit | the highlands — dry, windswept, rocky |
| `gospel` | The Word made flesh | water | Galilee — a great lake, a shoreline |
| `revelation` | Behold, I make all things new | shadow | the new creation — scorched, unquiet |

The card game only has Genesis and Exodus written so far — the other four
chapters are locked with no encounters yet. The overworld doesn't need
encounter data to exist as a *place*, so all six zones are built now; battle
content catches up whenever those chapters do. This is metadata only —
covenant-world does not import anything from The-Covenant's engine (see
`docs/INTEGRATION.md` for why that's deferred).

Terrain generation (`server/src/terrain.ts`) is per-zone: one generator
function per zone id, sharing a small toolkit (`sprinkle`, `patch`, `river`)
rather than one generic algorithm parameterized to look different — Kings'
street grid and Gospel's lake are structurally different maps, not the same
map recolored. The *mechanical* tile kinds stay universal (grass, path, sand,
flowers, tree, rock, water — see `TERRAIN` in `terrain.ts`); a zone's theme
only changes how densely they're used and what the client draws them as
(`tree` is an oak in Genesis, a palm in Exodus, a bare blackened trunk in
Revelation; `rock` is a boulder, a building in Kings, a crag in Prophets, glowing rubble in Revelation).

Every zone connects to its neighbour via a carved path through the middle
row — the ford, bridge, or street a player is meant to follow to cross
whatever the zone's centerpiece obstacle is (a river, a lake). Terrain
elsewhere isn't guaranteed crossable in a straight line, same as any
top-down game with water or buildings in it; the path is the reliable route,
not the only one.

Each zone also has four or five **enterable structures** — tents, caves and
houses, named after places in the story (Abraham's Tent, Elijah's Cave, The
Inn at the Gate…; full list in `server/README.md`). A structure is a solid,
one-tile-deep footprint (`building` tiles) with a door tile at its centre, and
the generator only places one where there is open ground across its whole
front, clear of the spawn box and the exit path. They are served as
`TileMap.structures` alongside the tile grid.

Walking up into a door from the tile below it goes inside. An **interior is
just another zone**: the same `ZoneRoom` runs it, under an id like
`genesis:s0` (parent zone, then structure id). Its map is generated from the
structure's kind by `interiors.ts` — deterministic per id, like the outdoors —
with a dolls'-house cutaway on the client (`client/world/interior.js`).
Stepping onto the doormat walks you back out onto the doorstep. The client
only ever names the door; the server decides where you appear.

## People and animals

Both are server state, so they can be solid and everyone sees the same ones.
**Animals** (`animals.ts`) live outdoors only. **Villagers** (`npcs.ts`) live
outdoors and indoors: they wander a short leash or stand about, never step
onto a doorstep or into a narrow passage (so they can't wall anyone in or
out), and say the next line of their conversation when you face them and press
<kbd>E</kbd>.

They also react to players (`NpcCrowd.react`, a few times a second): a glyph
pops up over their head when they notice a newcomer (the `emote`/`emoteSeq`
fields on the state), they turn to face you and stop to watch for a few
seconds, children trot over, survivors shy away, and they remember who they've
spoken with — a first greeting by name, a "welcome back" after a while.

## Components

```
┌─────────────┐      ┌──────────────────┐      ┌─────────────────────┐
│   Client     │◄────►│   Zone server     │◄────►│  Redis                │
│ (walk, see   │  WS  │  (Colyseus room,  │      │  - room registry       │
│  others,     │      │   one per zone     │      │    (which instance has│
│  challenge)  │      │   instance)        │      │     room)              │
└─────────────┘      └──────────────────┘      │  - pub/sub for cross-  │
                              │                    │    zone events (chat,  │
                              │ on challenge       │    invites)            │
                              ▼                    └─────────────────────┘
                      ┌──────────────────┐
                      │  Battle room       │  ephemeral Colyseus room,
                      │  (TCG match)       │  spun up per challenge,
                      └──────────────────┘  torn down after the match
```

- **Transport**: [Colyseus](https://colyseus.io) (Node, WebSocket). Rooms map
  1:1 to zone instances; Colyseus gives schema-based state diffing for free,
  so we're not hand-rolling delta compression.
- **Authority**: server-authoritative, tile-locked movement. A player occupies
  a tile and steps to the next over a fixed duration, four directions only —
  the Pokemon model. The client sends intent (which direction is held), the
  server decides where that puts you at a 20Hz tick.

  Tiles rather than pixels means a walking player emits one update per *step*
  rather than one per tick, and the client slides between tiles at a matching
  pace. It also makes collision exact: a tile is walkable or it isn't, with no
  partial overlaps to resolve.

- **Terrain**: generated deterministically per zone from its id, so every
  process agrees on what's solid without distributing map data. Server and
  client read the same table — the server to allow or refuse a step, the
  client to draw it.
- **Interest management (AOI)**: within a zone, a player's client only
  receives state for players within `VIEW_RADIUS` of it, not the whole zone's
  100–150. This is what keeps per-client bandwidth flat as a zone fills up —
  sharding alone isn't enough.

  Built on Colyseus `StateView`: the `players` map is `.view()`-tagged, so
  nothing in it reaches a client until that client's view holds it, and the
  room adds/removes entries as players move. Three things make it cheap:

  - **A spatial grid.** Comparing every player to every other is O(n²) —
    22,500 distance checks per pass at 150 players. Players are bucketed into
    cells the size of the view radius, and each client only examines the nine
    cells around it.
  - **Hysteresis.** Players leave the view slightly further out than they
    enter it. Without the gap, someone loitering on the boundary would be
    added and removed repeatedly, and every re-add re-sends the whole entity.
  - **5Hz, not 20Hz.** At walking pace a player crosses a small fraction of
    the view radius between passes, so recomputing every fourth tick costs a
    quarter of the work with no perceptible pop-in.

  The zone's real population no longer equals what a client can see, so
  `ZoneState.population` carries it as an untagged field.
- **Sharding**: zone instances are ordinary Colyseus rooms filtered by
  `zoneId` (`gameServer.define("zone", ZoneRoom).filterBy(["zoneId"])`). A
  request for a zone only matches instances of *that* zone, and the
  matchmaker opens another instance when they're all full. Nothing else is
  needed to split one zone into many.

- **Cross-zone coordination**: with `REDIS_URL` set, Redis holds the room
  registry and carries presence pub/sub, so several server processes share
  one world: a player can connect to any process and be routed to the
  instance they need, wherever it's actually running. Without it everything
  runs locally, which is what `npm run dev` does. The same pub/sub carries
  anything that isn't room-local — today that's battle results; later chat
  and friend presence.

- **Travel between zones**: walking into an edge that leads somewhere makes
  the server send `zone:travel`, and the client leaves its current room and
  joins an instance of the destination, entering from the matching edge. So
  crossing a zone boundary and being moved to a different instance are the
  same mechanism.
- **Battles**: a proximity challenge between two players spawns a separate,
  ephemeral "battle room" — ordinary turn-based TCG logic, no realtime
  movement concerns — while both players' overworld characters stay frozen in
  the zone until it resolves. The battle reports its outcome back over
  presence rather than by return value, because the zone and the battle are
  already separate rooms and will eventually be separate processes; the same
  channel carries cross-zone events once sharding lands.

  The zone freezes a player for the whole battle, so it has to hear an outcome
  on *every* exit path — a finished match, a forfeit, a battle nobody joined.
  A battle that ends without publishing would strand both players frozen in
  the overworld forever, which is why `BattleRoom.onDispose` publishes an
  `abandoned` result as a backstop.

## Persistence boundary

Position and movement are pure in-memory, per-zone-server state — never
written to a database on every tick, only ever relayed to nearby clients.
The only things that get persisted are checkpoints (last zone + position on
disconnect, inventory changes, battle results), and only via the existing
portal API — see `docs/INTEGRATION.md`. This prototype doesn't persist
anything yet; positions live and die with the server process.

## Hosting

Zone servers are long-lived processes holding live in-memory room state —
they need a host with persistent processes and sticky WebSocket sessions
(Fly.io, Railway, a small VM/ECS fleet), not a serverless platform. Which
host isn't decided yet.

Running more than one process needs three things, all already wired:
`REDIS_URL` so they share a registry, `PUBLIC_ADDRESS` per process so a
process can tell clients how to reach rooms it hosts, and something in front
of the fleet to spread incoming connections. Verified locally with two
processes against one Redis: 20 players connecting through a single process
were distributed across instances running on *both*, with clients
transparently redirected to whichever process hosts their instance.

## Anti-cheat baseline (later, not in the prototype)

- Server rejects a movement input that would exceed max speed or cross a
  collision boundary — never trust a client-reported position outright.
- Rate-limit challenge/action messages per player.

## Capacity, measured

`server/scripts/load-test.mjs` fills a single zone instance with synthetic
walking clients. At the 150-player cap in Genesis (90×68 tiles), on one
local dev process sharing this machine with other work:

```
all 150 joined in 654ms (4.4ms/client)
still connected: 150/150
patches/sec — min 17.8 · median 18.0 · max 18.1
players in zone: 150
players VISIBLE per client — min 6 · avg 31.5 · max 54
```

All 150 stayed connected with no drops, but the tick rate settled around
18Hz rather than the full 20 — a real, if modest, cost of Genesis being a
smaller zone (6,120 tiles) than the one this was first measured against
(7,500), so the same population packs denser: 31.5 average visible per
client instead of 27.7, more encode work per tick. Interest management is
still doing its job — every client carries a fifth of the zone, not all of
it — the number just moves with zone size and shape, not only player count.
Re-measure after any change to zone sizes or the simulation, since it's the
number the whole sharding plan is built on, and don't read a single
manual run's Hz to the decimal on a shared machine.

## Build order

1. ~~Repo structure + this doc~~
2. ~~Minimal Colyseus zone server (one zone, no sharding/AOI yet) + a
   bare-bones client that can join and see other connected players move~~
3. ~~Battle room handoff — proximity challenge, ephemeral battle room,
   result back to the zone. The battle *itself* is a placeholder coin flip;
   the TCG ruleset is a separate piece of work.~~
4. ~~AOI / interest management within a zone.~~
5. ~~Multi-instance sharding + matchmaker + Redis registry, and travel
   between zones.~~
6. Wire to the portal (see `docs/INTEGRATION.md`).

7. ~~A biblical-themed six-zone map, one per chapter of The Covenant's story
   mode, each with its own generated terrain, palette and decoration set.~~

Still open, roughly in order of how soon they'll bite: keeping a party in the
same instance, the real TCG ruleset, persistence, and a load balancer in front
of the process fleet.

## Quests

Villagers give quests (`server/src/quests.ts`). Two things make that possible:

- **The cast is deterministic.** `planCast` seeds each zone's villagers —
  names, looks, starting places — from the zone id, so every instance and
  every process has the same people, and a quest can name one ("Hiram's
  message for Naomi in Sarah's Tent"). Each zone's first villagers are forced
  to the looks its quests need.
- **Progress belongs to a player, not a session.** You change rooms every time
  you walk through a door, so quest state lives in a ledger keyed by a player id
  the client keeps in `localStorage` and sends when it joins. There are no
  accounts yet, so that id is only a label (anyone can claim any id) —
  `docs/INTEGRATION.md` describes where real identity slots in. The ledger is
  in memory per process; set `QUEST_STORE_PATH` to also keep it in a JSON file
  across restarts.

Three objective types: *collect* things scattered over a zone (placed
deterministically on reachable ground; each player sees and picks up only their
own), *visit* a building (counted when you join its interior), and *talk* to a
named person. Finishing one makes the giver ready to pay out. The server
decides everything and sends the client a `quest:state` (journal, glyphs for
villagers, items for this zone) and `quest:toast`s; the client only draws them
and asks for the state once it is listening (`quest:hello`).

## Rendering finish

The world is a real 3D scene with pixel-art sprites in it (`client/world/`),
and a few layers make it read as a lit place rather than a flat picture:

- **Time of day** (`daynight.js`): an eight-minute day read from the wall clock,
  so every player sees the same hour. It sets the sun and ambient light, the
  sky and fog colour, a tint multiplied onto every unlit sprite (sprites don't
  respond to scene lights), how brightly lamps and windows glow, and what is
  out: pollen by day, fireflies after dark, butterflies and doves asleep.
  Revelation never sees a bright noon. `?time=0.5` pins the hour (0 is
  midnight) for testing and screenshots.
- **Finish** (`postfx.js`): bloom on lamps, windows and embers, a tilt-shift
  blur toward the top and bottom of the frame, and a light colour grade. It
  costs GPU time, so it switches itself off (and remembers that) on a machine
  that runs it below about 22fps; `?fx=0` / `?fx=1` force it off / on.
- Small things: footstep puffs in the colour of the ground, a clock in the HUD.
