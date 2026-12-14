import { schema, t, type SchemaType } from "@colyseus/schema";
import { hash, isWalkableTile, seededRandom, type Random, type TileMap } from "./terrain.js";
import type { ZoneTheme } from "./zones.js";

/**
 * People. Like the wildlife they are server state, so they can be solid and
 * everyone in a zone sees the same villagers in the same places. Unlike
 * animals they have names, can be talked to, and some of them live indoors.
 */
export const Npc = schema(
  {
    tx: t.uint16(),
    ty: t.uint16(),
    /** Which sprite set the client draws — see art/npcs.px.js. */
    look: t.string(),
    name: t.string(),
    /** Shown in the dialogue box ("Shepherd", "Weaver"…). */
    title: t.string(),
    /** up | down | left | right — NPCs have four facings, like players. */
    dir: t.string().default("down"),
    moving: t.boolean().default(false),
    stepMs: t.uint16().default(450),
    /**
     * A little glyph over their head — "!" "?" "♪" "♥" "…" "$". The client pops
     * it up whenever `emoteSeq` changes, so the same glyph can fire twice.
     */
    emote: t.string().default(""),
    emoteSeq: t.uint8().default(0),
  },
  "Npc",
);
export type Npc = SchemaType<typeof Npc>;

type LookInfo = { title: string; names: string[]; lines: string[] };

const MEN = ["Eli", "Reuben", "Asher", "Micah", "Ezra", "Caleb", "Nathan", "Amos", "Boaz", "Gideon", "Silas", "Levi", "Jesse", "Joel", "Obed", "Seth", "Enoch", "Tobias", "Jared", "Hiram", "Ithiel", "Jonah"];
const WOMEN = ["Ruth", "Naomi", "Miriam", "Leah", "Rachel", "Tamar", "Hannah", "Esther", "Dinah", "Lydia", "Martha", "Abigail", "Rhoda", "Keturah", "Orpah", "Zillah", "Bithiah"];
const KIDS = ["Samuel", "Tirzah", "Benji", "Ada", "Joash", "Mara", "Timon", "Jael", "Eliab", "Shua"];

/** Every look the client has art for. Keep in sync with art/npcs.px.js. */
export const LOOKS: Record<string, LookInfo> = {
  shepherd: {
    title: "Shepherd",
    names: MEN,
    lines: [
      "Have you seen my sheep? One wandered off at dawn.",
      "A good shepherd knows every voice in the flock, and they know his.",
      "The pastures are green this season. I give thanks for that.",
      "Mind the lambs. They do not look where they are going.",
    ],
  },
  farmer: {
    title: "Farmer",
    names: MEN,
    lines: [
      "Sow in tears, reap in joy — so my father used to say.",
      "The soil is kind this year, if the rain holds.",
      "I leave the corners of the field unharvested, for the hungry.",
      "You walk far for one so lightly packed. Water?",
    ],
  },
  merchant: {
    title: "Merchant",
    names: MEN,
    lines: [
      "Honest weights and honest measures! Nothing else sells twice.",
      "Spices from the east, cloth from the coast. What are you after?",
      "I would sell you something, but I think you are only looking.",
      "Caravans are late again. The roads are not what they were.",
    ],
  },
  elder: {
    title: "Elder",
    names: MEN,
    lines: [
      "I have seen many seasons turn. The old stories are still true.",
      "Sit a while. Nobody has told me a new story in days.",
      "Remember where you come from, and you will know where to go.",
      "Hurry is a young man's sickness. The road will be there tomorrow.",
    ],
  },
  child: {
    title: "Child",
    names: KIDS,
    lines: [
      "Race you to the big tree! ...Actually no, I'm tired.",
      "I found a really good rock. Want to see? ...It's gone.",
      "Mama says not to talk to strangers. Are you a stranger?",
      "Did you see the animals? I named them all.",
    ],
  },
  woman: {
    title: "Villager",
    names: WOMEN,
    lines: [
      "The well is the best place to hear the news. Or make it.",
      "I am weaving a cloak for the cold months. Slowly.",
      "Travellers always look tired. Come, have some bread.",
      "If you see my son, tell him supper is nearly ready.",
    ],
  },
  guard: {
    title: "Guard",
    names: MEN,
    lines: [
      "Move along, friend. Nothing to see here.",
      "I keep the gate. Whatever happens beyond it, happens beyond it.",
      "No trouble tonight, please. I was promised a quiet shift.",
      "Stay on the roads after dark. That is all I will say.",
    ],
  },
  priest: {
    title: "Priest",
    names: MEN,
    lines: [
      "Peace be with you, traveller.",
      "The lamps are lit, and the doors are open to anyone who knocks.",
      "Come in out of the sun, if you wish. Or stay and listen.",
      "The old law was a tutor. We are still learning what it taught.",
    ],
  },
  fisher: {
    title: "Fisherman",
    names: MEN,
    lines: [
      "We fished all night and caught nothing. Typical.",
      "The lake is calm in the morning. Don't trust it by noon.",
      "Mend the nets, mend the boat, mend your temper. Daily.",
      "Come back at dawn. I'll show you where the fish are hiding.",
    ],
  },
  prophet: {
    title: "Prophet",
    names: MEN,
    lines: [
      "I do not say my own words. I only carry them.",
      "A still, small voice. You only hear it when you stop talking.",
      "They did not listen to me either, you know.",
      "Prepare the way. Level the hills and fill the valleys.",
    ],
  },
  traveler: {
    title: "Traveller",
    names: [...MEN, ...WOMEN],
    lines: [
      "Strange country, this. Everyone says something different about the road ahead.",
      "I have been walking since before the last moon. My feet disagree with my plans.",
      "Is this the way to the next village? I was told. I have forgotten who told me.",
      "Safe travels. You look like you're headed somewhere.",
    ],
  },
  survivor: {
    title: "Survivor",
    names: [...MEN, ...WOMEN],
    lines: [
      "Quiet. Do you hear that? ...No. Never mind.",
      "The ground was not always this dark. I remember green.",
      "There are things moving in the ash at night. Don't follow them.",
      "We are still here. That has to mean something.",
    ],
  },
};

const ZONE_LINES: Record<string, string[]> = {
  genesis: [
    "The garden was given to us whole. We have been learning how to keep it.",
    "They say the river here once ran from a single spring.",
    "Good soil, clean water, and a name for every creature. What more is there?",
  ],
  exodus: [
    "We follow the cloud by day and the fire by night. It has not led us wrong yet.",
    "Manna again this morning. I'm not complaining. Much.",
    "Water here is worth more than gold. Do not waste it.",
  ],
  kings: [
    "Long live the king! ...As long as he does, anyway.",
    "A harp and a crown. Between them, the city never sleeps.",
    "The market is loud today. A royal wedding, they say.",
  ],
  prophets: [
    "The wind carries words up here, if you are willing to listen.",
    "Another prophet came through last week. He had a lot to say.",
    "The brook runs low again. Nobody likes what that means.",
  ],
  gospel: [
    "A teacher passed along the shore yesterday. People still talk about it.",
    "The lake feeds half the country. We owe it a lot.",
    "Come and see, he said. And so we did.",
  ],
  revelation: [
    "They say all things will be made new. I am waiting.",
    "Smoke rises from the pit, day and night.",
    "I saw a light on the hills last night. Real, or hope?",
  ],
};

const INTERIOR_LINES: Record<string, string[]> = {
  tent: ["Mind the tent pegs. Guests always trip on them.", "It's warm in here. That's all a tent needs to be."],
  house: ["Welcome. Wipe your feet — we've only just swept.", "A roof and a door. Honestly, that's plenty."],
  cave: ["Cooler down here, isn't it? Good for thinking.", "Don't touch the walls. They sometimes drip."],
};

const OUTDOOR_LOOKS: Record<ZoneTheme, string[]> = {
  light: ["shepherd", "farmer", "woman", "child", "elder", "traveler"],
  fire: ["traveler", "shepherd", "woman", "elder", "child", "merchant"],
  earth: ["merchant", "guard", "woman", "child", "priest", "farmer", "elder"],
  spirit: ["prophet", "shepherd", "elder", "traveler", "woman"],
  water: ["fisher", "woman", "child", "merchant", "farmer", "traveler", "fisher"],
  shadow: ["survivor", "traveler", "survivor", "guard"],
};

const INDOOR_LOOKS: Record<string, string[]> = {
  tent: ["elder", "woman", "child", "shepherd", "traveler"],
  house: ["woman", "farmer", "merchant", "child", "elder", "priest"],
  cave: ["prophet", "traveler", "elder", "survivor"],
};

/** What each kind of villager does when they first notice a stranger. */
const NOTICE_EMOTE: Record<string, string> = {
  shepherd: "♪", farmer: "♪", merchant: "$", elder: "♥", child: "♪", woman: "♥",
  guard: "!", priest: "♥", fisher: "♪", prophet: "?", traveler: "?", survivor: "…",
};

/** First words to someone they haven't met. {name} is the player's name. */
const FIRST_GREETING: Record<string, string> = {
  shepherd: "Peace be with you, {name}. Mind the sheep.",
  farmer: "Well met, {name}!",
  merchant: "{name}! Come, come — see what I have.",
  elder: "Ah, {name}. Sit with an old man a moment.",
  child: "Hi, {name}! Are you new?",
  woman: "Welcome, {name}. Have you eaten?",
  guard: "State your business, {name}.",
  priest: "Peace be upon you, {name}.",
  fisher: "Morning, {name}. The fish are biting. Mostly.",
  prophet: "I have been expecting you, {name}.",
  traveler: "Oh! Hello, {name}. Another traveller.",
  survivor: "...{name}? You're real. Good.",
};

/** First words to someone they've already spoken with and who has been away a while. */
const RETURN_GREETING: Record<string, string> = {
  shepherd: "Back again, {name}? The flock remembers you.",
  farmer: "{name}! Still on the road, I see.",
  merchant: "{name}, my favourite window-shopper.",
  elder: "{name}. I was just thinking of you.",
  child: "{name}!! You came back!",
  woman: "{name}, there you are. Sit, sit.",
  guard: "You again, {name}. Keep it quiet.",
  priest: "Welcome back, {name}.",
  fisher: "{name}! Come to help with the nets?",
  prophet: "You return, {name}. Good.",
  traveler: "{name}! We keep crossing paths.",
  survivor: "Still alive, {name}. Good.",
};

/** How close a stranger has to come before anyone notices. */
const NOTICE_TILES = 4.5;
/** How close before they stop what they're doing to watch you. */
const WATCH_TILES = 3.2;
/** How long they keep an eye on someone, and how long before they'd greet the same person again. */
const ATTENTION_MS = 7000;
const GREET_COOLDOWN_MS = 45_000;
/** Someone who has spoken with them and been gone this long gets a "welcome back". */
const RETURN_AFTER_MS = 60_000;
/** Children are drawn to strangers and trot over to them. */
const CHILD_APPROACH_TILES = 6.5;

export const NPCS_PER_ZONE = 12;

/**
 * Tiles that people and animals keep off so nothing can wall a player in or
 * out: the doorstep in front of every building, and the tile inside a door.
 * Keys are "tx:ty".
 */
export function reservedTiles(terrain: TileMap) {
  const reserved = new Set<string>();
  for (const s of terrain.structures) {
    for (let dx = -1; dx <= 1; dx++) reserved.add(`${s.tx + dx}:${s.ty + 1}`);
    reserved.add(`${s.tx}:${s.ty + 2}`);
  }
  if (terrain.interior) {
    const { door } = terrain.interior;
    reserved.add(`${door.tx}:${door.ty}`);
    reserved.add(`${door.tx}:${door.ty - 1}`);
  }
  return reserved;
}

/** How many tiles an NPC may drift from where it started. */
const LEASH_OUTDOORS = 6;
const LEASH_INDOORS = 2;

const STEPS = [
  { dir: "up", dx: 0, dy: -1 },
  { dir: "down", dx: 0, dy: 1 },
  { dir: "left", dx: -1, dy: 0 },
  { dir: "right", dx: 1, dy: 0 },
] as const;

type Brain = {
  homeX: number;
  homeY: number;
  leash: number;
  /** 0 = never wanders, 1 = always on the move. */
  restless: number;
  stepEndsAt: number;
  idleUntil: number;
  stepsLeft: number;
  heading: (typeof STEPS)[number];
  lines: string[];
  nextLine: number;
  look: string;
  /** Who they are keeping an eye on, and since when. */
  watching: { id: string; since: number } | null;
  /** When they last reacted to each player, so they don't greet the same one over and over. */
  seen: Map<string, number>;
  /** Players they have talked with: how many times, and when last. */
  met: Map<string, { talks: number; last: number }>;
  /** A stranger they're walking over to (children). */
  approach: { tx: number; ty: number } | null;
};

/** A player as the villagers see them. */
export type Watcher = { id: string; name: string; tx: number; ty: number; inBattle: boolean };

export type NpcSpec = {
  /**
   * Which zone this is (overworld id, or "<zone>:<structure>" for an interior).
   * The cast is seeded from it, so every instance of a zone has the same people.
   */
  key: string;
  theme: ZoneTheme;
  /** Overworld zone id — picks the flavour lines, even indoors. */
  zoneId: string;
  /** Set when populating the inside of a building. */
  interior?: { kind: string; spots: { tx: number; ty: number }[] };
  /** Overworld only: tiles worth gathering around (the area in front of each door). */
  anchors?: { tx: number; ty: number }[];
  /** Looks the first villagers must have — quest givers and the people quests send you to. */
  forcedLooks?: string[];
};

/** One villager as planned, before it exists in any room. */
export type CastMember = { id: string; look: string; name: string; tx: number; ty: number; stepMs: number; dir: "up" | "down" | "left" | "right"; startLine: number };

/** Indoors, nobody lingers in a passage a player has to squeeze through. */
function isOffLimitsTile(terrain: TileMap, reserved: Set<string>, tx: number, ty: number) {
  if (reserved.has(`${tx}:${ty}`)) return true;
  if (!terrain.interior) return false;
  let open = 0;
  for (const step of STEPS) if (isWalkableTile(terrain, tx + step.dx, ty + step.dy)) open++;
  return open < 3;
}

/**
 * Who lives in a zone, and where they start. Deterministic per zone key — the
 * same names, looks and starting places in every instance and every process —
 * because quests send you to people by name.
 */
export function planCast(terrain: TileMap, spec: NpcSpec, isBlocked: (tx: number, ty: number) => boolean = () => false): CastMember[] {
  const random = seededRandom(hash(`cast:${spec.key}`));
  const indoor = spec.interior;
  const reserved = reservedTiles(terrain);
  // Survivors only haunt the ruined world; prophets keep out of Eden.
  const fits = (look: string) => (look !== "survivor" || spec.theme === "shadow") && (look !== "prophet" || spec.theme !== "light");
  const looks = (indoor ? INDOOR_LOOKS[indoor.kind] ?? INDOOR_LOOKS.house : OUTDOOR_LOOKS[spec.theme] ?? OUTDOOR_LOOKS.light).filter(fits);
  const forced = spec.forcedLooks ?? [];

  const pool: { tx: number; ty: number }[] = [];
  let count: number;

  if (indoor) {
    pool.push(...indoor.spots);
    count = indoor.kind === "house" ? 2 + Math.round(random()) : 1 + Math.round(random());
    shuffle(pool, random);
  } else {
    count = NPCS_PER_ZONE;
    const walkable: { tx: number; ty: number }[] = [];
    for (let ty = 0; ty < terrain.height; ty++) {
      for (let tx = 0; tx < terrain.width; tx++) if (isWalkableTile(terrain, tx, ty)) walkable.push({ tx, ty });
    }
    // Half the villagers hang around buildings; the rest are just out and about.
    const near = walkable.filter((tile) => (spec.anchors ?? []).some((a) => Math.abs(tile.tx - a.tx) <= 4 && Math.abs(tile.ty - a.ty) <= 4));
    shuffle(near, random);
    const rest = [...walkable];
    shuffle(rest, random);
    pool.push(...near.slice(0, Math.ceil(count / 2)), ...rest);
  }
  count = Math.max(count, forced.length);

  const cast: CastMember[] = [];
  const used = new Set<string>();
  for (const spot of pool) {
    if (cast.length >= count) break;
    const key = `${spot.tx}:${spot.ty}`;
    if (used.has(key) || isOffLimitsTile(terrain, reserved, spot.tx, spot.ty) || isBlocked(spot.tx, spot.ty)) continue;
    // Not shoulder to shoulder with another villager.
    if (cast.some((other) => Math.max(Math.abs(other.tx - spot.tx), Math.abs(other.ty - spot.ty)) < 3)) continue;
    used.add(key);

    const index = cast.length;
    const look = forced[index] ?? looks[(index + Math.floor(random() * looks.length)) % looks.length];
    const names = LOOKS[look].names;
    cast.push({
      id: `n${index}`,
      look,
      name: names[Math.floor(random() * names.length)],
      tx: spot.tx,
      ty: spot.ty,
      stepMs: 380 + Math.floor(random() * 160),
      dir: STEPS[Math.floor(random() * STEPS.length)].dir,
      startLine: Math.floor(random() * 1000),
    });
  }
  return cast;
}

/**
 * A zone's people and the little bit of AI that moves them: stand, maybe take a
 * short walk, stand again — never far from where they started, never onto a
 * tile something else holds. Indoors they mostly stay put.
 */
export class NpcCrowd {
  readonly npcs = new Map<string, Npc>();
  private brains = new Map<string, Brain>();

  /**
   * Tiles villagers keep off so they can never wall anyone in or out: the
   * doorstep in front of every building, and the tile inside a door.
   */
  private reserved: Set<string>;

  /**
   * @param isBlocked Whether anything else (a player, an animal) holds a tile.
   * Other NPCs are checked here.
   */
  constructor(
    private terrain: TileMap,
    private isBlocked: (tx: number, ty: number) => boolean,
    spec: NpcSpec,
  ) {
    const indoor = spec.interior;
    this.reserved = reservedTiles(terrain);

    for (const member of planCast(terrain, spec, isBlocked)) {
      const info = LOOKS[member.look];
      this.npcs.set(
        member.id,
        new Npc({ tx: member.tx, ty: member.ty, look: member.look, title: info.title, name: member.name, stepMs: member.stepMs, dir: member.dir }),
      );

      const extra = indoor ? INTERIOR_LINES[indoor.kind] ?? [] : [];
      const lines = [...info.lines];
      const flavour = [...(ZONE_LINES[spec.zoneId] ?? []), ...extra];
      // Interleave: a role line, then a place line, so a chat has variety.
      const mixed: string[] = [];
      for (let i = 0; i < Math.max(lines.length, flavour.length); i++) {
        if (lines[i]) mixed.push(lines[i]);
        if (flavour[i]) mixed.push(flavour[i]);
      }

      this.brains.set(member.id, {
        homeX: member.tx,
        homeY: member.ty,
        leash: indoor ? LEASH_INDOORS : LEASH_OUTDOORS,
        restless: indoor ? 0.25 : member.look === "child" ? 0.9 : member.look === "guard" ? 0.15 : 0.55,
        stepEndsAt: 0,
        idleUntil: Date.now() + Math.random() * 4000,
        stepsLeft: 0,
        heading: STEPS[Math.floor(Math.random() * STEPS.length)],
        lines: mixed,
        nextLine: member.startLine % mixed.length,
        look: member.look,
        watching: null,
        seen: new Map(),
        met: new Map(),
        approach: null,
      });
    }
  }

  /** Whether a tile is kept clear of villagers (see {@link reserved}), or too narrow to stand in. */
  isOffLimits(tx: number, ty: number) {
    return isOffLimitsTile(this.terrain, this.reserved, tx, ty);
  }

  /** Whether a tile is a doorstep or inside-door tile that nothing should block. */
  isReserved(tx: number, ty: number) {
    return this.reserved.has(`${tx}:${ty}`);
  }

  /** The id a villager has in this room ("n3"), stable across instances of the zone. */
  idOf(npc: Npc) {
    for (const [id, candidate] of this.npcs) if (candidate === npc) return id;
    return undefined;
  }

  /** The tiles villagers started on, for keeping animals off them. */
  startTiles() {
    return [...this.npcs.values()].map((npc) => `${npc.tx}:${npc.ty}`);
  }

  npcAt(tx: number, ty: number, except?: Npc) {
    for (const npc of this.npcs.values()) {
      if (npc !== except && npc.tx === tx && npc.ty === ty) return npc;
    }
    return undefined;
  }

  /**
   * Someone spoke to this NPC: stop and turn to face them for a while, and
   * hand back what they say. They remember who they've spoken with: a stranger
   * gets a first greeting by name, someone back after a while gets a welcome
   * back, and otherwise the conversation moves on to the next line.
   */
  talk(npc: Npc, facing: "up" | "down" | "left" | "right", now: number, player: { id: string; name: string }, override?: string) {
    const id = [...this.npcs].find(([, candidate]) => candidate === npc)?.[0];
    const brain = id ? this.brains.get(id) : undefined;
    if (!brain) return undefined;

    const opposite = { up: "down", down: "up", left: "right", right: "left" } as const;
    npc.dir = opposite[facing];
    brain.idleUntil = Math.max(brain.idleUntil, now + 7000);
    brain.watching = { id: player.id, since: now };

    const memory = brain.met.get(player.id);
    let text: string;
    if (override !== undefined) {
      // Something specific to say — a quest — in place of the usual chat.
      text = override;
    } else if (!memory) {
      text = (FIRST_GREETING[brain.look] ?? "Hello, {name}.").replace("{name}", player.name);
    } else if (now - memory.last > RETURN_AFTER_MS) {
      text = (RETURN_GREETING[brain.look] ?? "Welcome back, {name}.").replace("{name}", player.name);
    } else {
      text = brain.lines[brain.nextLine % brain.lines.length];
      brain.nextLine++;
    }
    brain.met.set(player.id, { talks: (memory?.talks ?? 0) + 1, last: now });
    this.setEmote(npc, memory ? "♥" : NOTICE_EMOTE[brain.look] ?? "!");
    return { name: npc.name, title: npc.title, text };
  }

  /** A player left the zone; nobody needs to remember them any more. */
  forget(playerId: string) {
    for (const brain of this.brains.values()) {
      brain.met.delete(playerId);
      brain.seen.delete(playerId);
      if (brain.watching?.id === playerId) brain.watching = null;
    }
  }

  private setEmote(npc: Npc, glyph: string) {
    npc.emote = glyph;
    npc.emoteSeq = (npc.emoteSeq + 1) % 256;
  }

  /**
   * How people respond to players near them: notice a newcomer (a glyph over
   * their head, once per visit), turn to face them and stop to watch for a
   * while, and — depending on who they are — children trot over, survivors
   * shy away. Runs a few times a second, not every tick.
   */
  react(now: number, players: Watcher[]) {
    for (const [id, npc] of this.npcs) {
      const brain = this.brains.get(id);
      if (!brain) continue;

      let nearest: Watcher | undefined;
      let nearestDistance = Infinity;
      for (const player of players) {
        if (player.inBattle) continue;
        const distance = Math.hypot(player.tx - npc.tx, player.ty - npc.ty);
        if (distance < nearestDistance) {
          nearest = player;
          nearestDistance = distance;
        }
      }

      // Children spot a stranger from further off than anyone else.
      if (!nearest || nearestDistance > (brain.look === "child" ? CHILD_APPROACH_TILES : NOTICE_TILES)) {
        brain.watching = null;
        brain.approach = null;
        continue;
      }

      // Newly noticed: a glyph, unless we reacted to this same person recently.
      if (brain.watching?.id !== nearest.id) {
        brain.watching = { id: nearest.id, since: now };
        if (now - (brain.seen.get(nearest.id) ?? -Infinity) > GREET_COOLDOWN_MS) {
          brain.seen.set(nearest.id, now);
          this.setEmote(npc, brain.met.has(nearest.id) ? "♥" : NOTICE_EMOTE[brain.look] ?? "!");
        }
      }

      // After a while they lose interest and go back to what they were doing.
      const interested = now - brain.watching.since < ATTENTION_MS;
      brain.approach = null;
      if (!interested) continue;

      if (!npc.moving) {
        const dx = nearest.tx - npc.tx;
        const dy = nearest.ty - npc.ty;
        npc.dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      }

      if (brain.look === "child" && nearestDistance > 2.2 && nearestDistance <= CHILD_APPROACH_TILES) {
        brain.approach = { tx: nearest.tx, ty: nearest.ty };
        brain.idleUntil = 0;
      } else if (brain.look === "survivor" && nearestDistance <= 2.2 && !npc.moving) {
        this.shyAway(npc, brain, nearest, now);
      } else if (nearestDistance <= WATCH_TILES) {
        // Stand still and watch them go by.
        brain.idleUntil = Math.max(brain.idleUntil, now + 1000);
        brain.stepsLeft = 0;
      }
    }
  }

  /** Back off from someone who got too close. */
  private shyAway(npc: Npc, brain: Brain, from: Watcher, now: number) {
    const options = STEPS.filter((step) => this.isFree(npc, brain, npc.tx + step.dx, npc.ty + step.dy)).filter(
      (step) => Math.hypot(from.tx - (npc.tx + step.dx), from.ty - (npc.ty + step.dy)) > Math.hypot(from.tx - npc.tx, from.ty - npc.ty),
    );
    if (options.length === 0) return;
    this.takeStep(npc, brain, options[Math.floor(Math.random() * options.length)], now);
    brain.idleUntil = brain.stepEndsAt + 1200;
    brain.stepsLeft = 0;
  }

  private takeStep(npc: Npc, brain: Brain, step: (typeof STEPS)[number], now: number) {
    brain.heading = step;
    npc.tx += step.dx;
    npc.ty += step.dy;
    npc.dir = step.dir;
    npc.moving = true;
    brain.stepEndsAt = now + npc.stepMs;
  }

  update(now: number) {
    for (const [id, npc] of this.npcs) {
      const brain = this.brains.get(id);
      if (!brain) continue;

      if (npc.moving) {
        if (now < brain.stepEndsAt) continue;
        npc.moving = false;
      }

      // Heading for a stranger: take whichever free step gets closest.
      if (brain.approach) {
        const { tx, ty } = brain.approach;
        const here = Math.hypot(tx - npc.tx, ty - npc.ty);
        const closer = STEPS.filter((step) => this.isFree(npc, brain, npc.tx + step.dx, npc.ty + step.dy))
          .map((step) => ({ step, distance: Math.hypot(tx - (npc.tx + step.dx), ty - (npc.ty + step.dy)) }))
          .filter((option) => option.distance < here)
          .sort((a, b) => a.distance - b.distance)[0];
        if (closer) {
          this.takeStep(npc, brain, closer.step, now);
          continue;
        }
      }

      if (now < brain.idleUntil) continue;

      // Mostly just stand there, glancing about.
      if (brain.stepsLeft <= 0) {
        if (Math.random() > brain.restless) {
          if (Math.random() < 0.4) npc.dir = STEPS[Math.floor(Math.random() * STEPS.length)].dir;
          brain.idleUntil = now + 2500 + Math.random() * 5000;
          continue;
        }
        brain.stepsLeft = 1 + Math.floor(Math.random() * 4);
      }

      const step = this.chooseStep(npc, brain);
      if (!step) {
        brain.stepsLeft = 0;
        brain.idleUntil = now + 800 + Math.random() * 1500;
        continue;
      }

      this.takeStep(npc, brain, step, now);
      brain.stepsLeft--;

      if (brain.stepsLeft <= 0) brain.idleUntil = brain.stepEndsAt + 1500 + Math.random() * 4500;
    }
  }

  private chooseStep(npc: Npc, brain: Brain) {
    const free = STEPS.filter((step) => this.isFree(npc, brain, npc.tx + step.dx, npc.ty + step.dy));
    if (free.length === 0) return undefined;
    const ahead = free.find((step) => step === brain.heading);
    if (ahead && Math.random() < 0.7) return ahead;
    return free[Math.floor(Math.random() * free.length)];
  }

  private isFree(npc: Npc, brain: Brain, tx: number, ty: number) {
    if (!isWalkableTile(this.terrain, tx, ty)) return false;
    if (this.isOffLimits(tx, ty)) return false;
    // A leash, but one that only stops them going further out: someone who has
    // been drawn past it (chasing a stranger, shying away) can always walk home.
    const reach = brain.leash + (brain.approach ? 5 : 0);
    const away = Math.max(Math.abs(tx - brain.homeX), Math.abs(ty - brain.homeY));
    const now = Math.max(Math.abs(npc.tx - brain.homeX), Math.abs(npc.ty - brain.homeY));
    if (away > reach && away >= now) return false;
    if (this.npcAt(tx, ty, npc)) return false;
    return !this.isBlocked(tx, ty);
  }
}

function shuffle<T>(items: T[], random: Random = Math.random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}
