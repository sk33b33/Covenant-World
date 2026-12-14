import fs from "node:fs";
import { getTileMap, interiorZoneId, resolveZone } from "./interiors.js";
import { type CastMember, type NpcSpec, planCast, reservedTiles } from "./npcs.js";
import { hash, isWalkableTile, seededRandom, getZoneTileMap, type TileMap } from "./terrain.js";
import { ZONES, type ZoneDefinition } from "./zones.js";

/**
 * Quests, given by villagers.
 *
 * Villagers are the same people in every instance of a zone (see `planCast`),
 * so a quest can name one — the giver, or the person it sends you to — and
 * every process agrees who that is. Progress lives in a ledger keyed by a
 * player id the client keeps, not by room session: you change rooms every time
 * you walk through a door or off the edge of a zone, and your quests must
 * survive that.
 *
 * Three kinds of objective: gather things scattered over a zone (only you can
 * see and pick up yours), walk into a particular building, and speak with a
 * particular person. Finish one and the giver has a reward for you.
 */

export type Objective =
  | { type: "collect"; zone: string; item: string; plural: string; count: number }
  | { type: "visit"; zone: string; structure: string }
  | { type: "talk"; zone: string; structure: string; look: string };

export type QuestDef = {
  id: string;
  title: string;
  /** Overworld zone the giver lives in. */
  zone: string;
  /** Which kind of villager gives it. Distinct within a zone. */
  giverLook: string;
  reward: number;
  summary: string;
  objective: Objective;
  /** Dialogue. {giver} and {target} are filled with the people's names. */
  offer: string;
  accepted: string;
  reminder: string;
  turnIn: string;
  /** What the person you were sent to says. Talk objectives only. */
  targetReply?: string;
};

export const QUESTS: QuestDef[] = [
  {
    id: "garden-fruit", title: "Fruit of the Garden", zone: "genesis", giverLook: "farmer", reward: 15,
    summary: "Gather the fruit that has dropped around the garden.",
    objective: { type: "collect", zone: "genesis", item: "fruit", plural: "pieces of garden fruit", count: 5 },
    offer: "The ripe fruit drops faster than I can gather it. Would you pick up five pieces for me? Leave nothing to rot.",
    accepted: "Bless you. Look about the garden — they glow a little in the grass.",
    reminder: "Five pieces of fruit, from around the garden. You'll see them shine.",
    turnIn: "Sweet and unbruised — you have a gentle hand. Take this for your trouble.",
  },
  {
    id: "word-for-sarah", title: "A Word for Sarah", zone: "genesis", giverLook: "shepherd", reward: 10,
    summary: "Carry a message to someone in Sarah's Tent.",
    objective: { type: "talk", zone: "genesis", structure: "Sarah's Tent", look: "woman" },
    offer: "I promised {target} I'd send word that the flock is safe, but I can't leave the sheep. Could you tell them, in Sarah's Tent?",
    accepted: "Thank you. Just tell {target} that the flock is safe and the lambs are fed.",
    reminder: "Sarah's Tent — {target} is waiting to hear the flock is safe.",
    turnIn: "They were relieved, I hope? Good. Here — for the walk.",
    targetReply: "The flock is safe? Oh, thank the Lord. Tell {giver} I'll bring bread tomorrow.",
  },
  {
    id: "water-wilderness", title: "Water in the Wilderness", zone: "exodus", giverLook: "traveler", reward: 15,
    summary: "Recover the water skins dropped along the way.",
    objective: { type: "collect", zone: "exodus", item: "waterskin", plural: "water skins", count: 4 },
    offer: "Our water skins fell off the pack animals somewhere in the sand. We'll not last without them. Could you find four?",
    accepted: "They'll be half-buried. Look for the glint of the leather.",
    reminder: "Four water skins, somewhere out in the sand. Hurry, please.",
    turnIn: "Water! You've saved the whole camp's day. Take this.",
  },
  {
    id: "mountain-echo", title: "The Mountain's Echo", zone: "exodus", giverLook: "elder", reward: 20,
    summary: "Go into the cave at Sinai and come back.",
    objective: { type: "visit", zone: "exodus", structure: "Cave at Sinai" },
    offer: "I am too old to climb now. Go into the Cave at Sinai, and tell me whether the stillness is still there.",
    accepted: "Go carefully. Listen once you're inside.",
    reminder: "The Cave at Sinai. Go in, listen, and come back to tell me.",
    turnIn: "Still there, is it? Then all is well. You have a good ear. Take this.",
  },
  {
    id: "gift-inn", title: "A Gift for the Inn", zone: "kings", giverLook: "merchant", reward: 20,
    summary: "Speak with someone in The Inn at the Gate.",
    objective: { type: "talk", zone: "kings", structure: "The Inn at the Gate", look: "woman" },
    offer: "I owe {target} at the Inn at the Gate a favour, and a debt unpaid keeps me up at night. Tell them it will be settled by the new moon?",
    accepted: "You're kind. Just give {target} my word. The Inn is by the gate.",
    reminder: "The Inn at the Gate — {target} needs to hear my debt is as good as paid.",
    turnIn: "Settled, then. My sleep thanks you. Here, for the errand.",
    targetReply: "Settled by the new moon? Hm. {giver} has said that before, but I believe them this time. Thank you for telling me.",
  },
  {
    id: "undercroft", title: "Gold in the Undercroft", zone: "kings", giverLook: "guard", reward: 25,
    summary: "Look inside The Undercroft.",
    objective: { type: "visit", zone: "kings", structure: "The Undercroft" },
    offer: "Strange noises from the Undercroft. I can't leave my post. Go and look inside — quietly — and report back.",
    accepted: "Stay quiet down there. Come straight back.",
    reminder: "The Undercroft. Look inside, then report to me.",
    turnIn: "Nothing amiss? Good. Mind you, I'd have preferred a story. Take this.",
  },
  {
    id: "still-small-voice", title: "A Still Small Voice", zone: "prophets", giverLook: "prophet", reward: 25,
    summary: "Enter Elijah's Cave and be still.",
    objective: { type: "visit", zone: "prophets", structure: "Elijah's Cave" },
    offer: "There is a cave where a prophet once hid, and heard what the wind and fire could not say. Go in, and be quiet a while.",
    accepted: "Go. It will not be loud.",
    reminder: "Elijah's Cave. Go in, and be still.",
    turnIn: "You heard it, I think. I can see it in you. Take this, and keep listening.",
  },
  {
    id: "scattered-scrolls", title: "Scattered Scrolls", zone: "prophets", giverLook: "elder", reward: 15,
    summary: "Gather the scrolls the wind has scattered.",
    objective: { type: "collect", zone: "prophets", item: "scroll", plural: "scrolls", count: 4 },
    offer: "A gust took the scrolls from my table and scattered them over these hills. Four of them. Would you gather them?",
    accepted: "They'll have blown into the corners. Look where the wind would rest.",
    reminder: "Four scrolls, scattered over the highlands.",
    turnIn: "All four, and not one torn! Truly, you were sent. Here you are.",
  },
  {
    id: "net-full", title: "A Net Full of Fish", zone: "gospel", giverLook: "fisher", reward: 15,
    summary: "Gather the baskets of fish left along the shore.",
    objective: { type: "collect", zone: "gospel", item: "fish", plural: "baskets of fish", count: 5 },
    offer: "A good night's catch, and I left it in baskets along the shore. By morning the gulls will have it. Gather five for me?",
    accepted: "Along the shore and on the flat ground. You'll smell them before you see them.",
    reminder: "Five baskets of fish. Before the gulls find them.",
    turnIn: "Not one lost to the gulls! You'd make a fisher yet. Take this.",
  },
  {
    id: "come-and-see", title: "Come and See", zone: "gospel", giverLook: "woman", reward: 20,
    summary: "Speak with someone in Peter's House.",
    objective: { type: "talk", zone: "gospel", structure: "Peter's House", look: "fisher" },
    offer: "They say a teacher stayed in Peter's House last night. {target} lives there. Would you go and ask what was said?",
    accepted: "Go and ask {target}. I'm dying to know.",
    reminder: "Peter's House — ask {target} what the teacher said.",
    turnIn: "Truly? Then it's all true. Thank you for asking for me. Here.",
    targetReply: "Ah. He said 'Follow me.' It was that simple, and I'm still working it out. Tell {giver} to come and see.",
  },
  {
    id: "light-hills", title: "A Light on the Hills", zone: "revelation", giverLook: "survivor", reward: 20,
    summary: "Collect the lamps still burning in the ruins.",
    objective: { type: "collect", zone: "revelation", item: "lamp", plural: "lamps", count: 4 },
    offer: "Somewhere out in the ash there are lamps still burning. We need light. Bring me four before the dark closes in.",
    accepted: "Careful out there. The lamps glow — follow the warmth.",
    reminder: "Four lamps, still burning in the ruins. Hurry.",
    turnIn: "Light. Real light. We might yet see the morning. Thank you. Take this.",
  },
  {
    id: "the-abyss", title: "Smoke From the Pit", zone: "revelation", giverLook: "traveler", reward: 30,
    summary: "Look into The Abyss.",
    objective: { type: "visit", zone: "revelation", structure: "The Abyss" },
    offer: "Smoke rises from a shaft in the ground. No one will go near it. Go in. Please. Tell me what's there.",
    accepted: "You are braver than I am. Come back and tell me.",
    reminder: "The Abyss. Go in, and come back to tell me what you saw.",
    turnIn: "You came back. That alone is more than most would do. Take this — you earned all of it.",
  },
];

// ------------------------------------------------------------------ who is who

function structureNamed(zoneId: string, name: string) {
  const zone = ZONES[zoneId];
  return zone ? getZoneTileMap(zone).structures.find((s) => s.name === name) : undefined;
}

/** Interior zone id for a structure of an overworld zone, by name. */
function interiorKeyOf(zoneId: string, name: string) {
  const structure = structureNamed(zoneId, name);
  return structure ? interiorZoneId(zoneId, structure.id) : undefined;
}

/** The looks a zone's first villagers must have, so every quest's people exist. */
function forcedLooksFor(zoneKey: string): string[] {
  const looks: string[] = [];
  for (const def of QUESTS) {
    if (def.zone === zoneKey) looks.push(def.giverLook);
    if (def.objective.type === "talk" && interiorKeyOf(def.objective.zone, def.objective.structure) === zoneKey) looks.push(def.objective.look);
  }
  return looks;
}

/** The villager spec for any zone — overworld or interior — including quest people. */
export function npcSpecFor(zone: ZoneDefinition, terrain: TileMap): NpcSpec {
  return {
    key: zone.id,
    theme: zone.theme,
    zoneId: zone.interior?.parent ?? zone.id,
    interior: terrain.interior ? { kind: terrain.interior.kind, spots: terrain.interior.spots } : undefined,
    anchors: terrain.structures.map((s) => ({ tx: s.tx, ty: s.ty + 1 })),
    forcedLooks: forcedLooksFor(zone.id),
  };
}

const castCache = new Map<string, CastMember[]>();

/** Who lives in a zone, without needing a room. Same answer everywhere. */
export function castFor(zoneKey: string) {
  let cast = castCache.get(zoneKey);
  if (!cast) {
    const zone = resolveZone(zoneKey);
    const terrain = getTileMap(zone);
    cast = planCast(terrain, npcSpecFor(zone, terrain));
    castCache.set(zoneKey, cast);
  }
  return cast;
}

type Person = { key: string; name: string; zoneKey: string; id: string };

function personWithLook(zoneKey: string, look: string): Person | undefined {
  const member = castFor(zoneKey).find((m) => m.look === look);
  return member && { key: `${zoneKey}#${member.id}`, name: member.name, zoneKey, id: member.id };
}

export function giverOf(def: QuestDef) {
  return personWithLook(def.zone, def.giverLook);
}

export function targetOf(def: QuestDef) {
  if (def.objective.type !== "talk") return undefined;
  const interiorKey = interiorKeyOf(def.objective.zone, def.objective.structure);
  return interiorKey ? personWithLook(interiorKey, def.objective.look) : undefined;
}

function fill(text: string, def: QuestDef) {
  return text.replace(/\{giver\}/g, giverOf(def)?.name ?? "them").replace(/\{target\}/g, targetOf(def)?.name ?? "them");
}

// ------------------------------------------------------------------ progress

export type QuestStatus = "active" | "ready" | "done";
export type QuestProgress = { status: QuestStatus; count: number; collected: string[] };
export type PlayerProgress = { quests: Record<string, QuestProgress>; coins: number };

class Ledger {
  private players = new Map<string, PlayerProgress>();
  private saveTimer: NodeJS.Timeout | null = null;

  /** @param path If set, progress is kept in this JSON file across restarts. */
  constructor(private path?: string) {
    if (path && fs.existsSync(path)) {
      try {
        const saved = JSON.parse(fs.readFileSync(path, "utf8")) as Record<string, PlayerProgress>;
        for (const [id, progress] of Object.entries(saved)) this.players.set(id, progress);
      } catch {
        // A corrupt store shouldn't stop the server; start fresh.
      }
    }
  }

  get(playerId: string): PlayerProgress {
    let progress = this.players.get(playerId);
    if (!progress) {
      progress = { quests: {}, coins: 0 };
      this.players.set(playerId, progress);
    }
    return progress;
  }

  /** Call after changing progress. Writes are batched. */
  changed() {
    if (!this.path || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        fs.writeFileSync(this.path!, JSON.stringify(Object.fromEntries(this.players)));
      } catch {
        // Losing a save is better than crashing the realtime loop.
      }
    }, 2000);
    this.saveTimer.unref();
  }
}

export const ledger = new Ledger(process.env.QUEST_STORE_PATH);

/** A player id is whatever the client keeps; anything malformed is treated as anonymous. */
export function cleanPlayerId(raw: unknown): string | undefined {
  return typeof raw === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(raw) ? raw : undefined;
}

export type QuestEvent = { kind: "accepted" | "updated" | "ready" | "completed"; quest: string; text: string };

/** An offer the player has heard and may accept by speaking again. */
export type PendingOffer = { questId: string; at: number };

export type TalkOutcome = { text: string; hint?: string; events: QuestEvent[]; pending: PendingOffer | null };

const OFFER_WINDOW_MS = 30_000;

/**
 * The player speaks with a villager. If the villager has something to say
 * about a quest — an offer, a reminder, a reward, or news for the person
 * you were sent to — this is it; otherwise null, and they chat as usual.
 */
export function questTalk(progress: PlayerProgress, pending: PendingOffer | undefined, zoneKey: string, npcId: string, now: number): TalkOutcome | null {
  const npcKey = `${zoneKey}#${npcId}`;

  for (const def of QUESTS) {
    if (giverOf(def)?.key !== npcKey) continue;
    const state = progress.quests[def.id];

    if (!state) {
      if (pending?.questId === def.id && now - pending.at < OFFER_WINDOW_MS) {
        progress.quests[def.id] = { status: "active", count: 0, collected: [] };
        ledger.changed();
        return { text: fill(def.accepted, def), events: [{ kind: "accepted", quest: def.id, text: `Quest accepted: ${def.title}` }], pending: null };
      }
      return { text: fill(def.offer, def), hint: "[E] accept the quest · walk away to decline", events: [], pending: { questId: def.id, at: now } };
    }
    if (state.status === "active") return { text: fill(def.reminder, def), events: [], pending: null };
    if (state.status === "ready") {
      state.status = "done";
      progress.coins += def.reward;
      ledger.changed();
      return {
        text: fill(def.turnIn, def),
        events: [{ kind: "completed", quest: def.id, text: `Quest complete: ${def.title} (+${def.reward} shekels)` }],
        pending: null,
      };
    }
  }

  // Perhaps this is someone a quest sent you to.
  for (const def of QUESTS) {
    const state = progress.quests[def.id];
    if (state?.status !== "active" || def.objective.type !== "talk" || targetOf(def)?.key !== npcKey) continue;
    state.status = "ready";
    ledger.changed();
    return {
      text: fill(def.targetReply ?? "I see.", def),
      events: [{ kind: "ready", quest: def.id, text: `${def.title}: return to ${giverOf(def)?.name ?? "the one who sent you"}` }],
      pending: null,
    };
  }

  return null;
}

/** The player has walked into a building. */
export function questEnter(progress: PlayerProgress, interiorKey: string): QuestEvent[] {
  const events: QuestEvent[] = [];
  for (const def of QUESTS) {
    const state = progress.quests[def.id];
    if (state?.status !== "active" || def.objective.type !== "visit") continue;
    if (interiorKeyOf(def.objective.zone, def.objective.structure) !== interiorKey) continue;
    state.status = "ready";
    events.push({ kind: "ready", quest: def.id, text: `${def.title}: return to ${giverOf(def)?.name ?? "the one who sent you"}` });
  }
  if (events.length) ledger.changed();
  return events;
}

// ------------------------------------------------------------------ things to collect

export type QuestItem = { id: string; tx: number; ty: number; item: string };

const tileCache = new Map<string, { tx: number; ty: number }[]>();

/** Where a collect quest's things lie: reachable, spread out, away from the doorsteps and the spawn. Same for everyone. */
function itemTiles(def: QuestDef) {
  const objective = def.objective;
  if (objective.type !== "collect") return [];
  let tiles = tileCache.get(def.id);
  if (tiles) return tiles;

  const zone = ZONES[objective.zone];
  const map = getZoneTileMap(zone);
  const centre = { tx: Math.floor(map.width / 2), ty: Math.floor(map.height / 2) };
  const reserved = reservedTiles(map);

  // Everything reachable on foot from the middle.
  const reachable: { tx: number; ty: number }[] = [];
  const seen = new Set<number>([centre.ty * map.width + centre.tx]);
  const queue = [centre];
  while (queue.length) {
    const here = queue.pop()!;
    reachable.push(here);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = here.tx + dx;
      const ty = here.ty + dy;
      const key = ty * map.width + tx;
      if (seen.has(key) || !isWalkableTile(map, tx, ty)) continue;
      seen.add(key);
      queue.push({ tx, ty });
    }
  }

  const random = seededRandom(hash(`items:${def.id}`));
  const candidates = reachable.filter(
    (t) =>
      t.tx > 2 && t.ty > 2 && t.tx < map.width - 3 && t.ty < map.height - 3 &&
      Math.max(Math.abs(t.tx - centre.tx), Math.abs(t.ty - centre.ty)) > 6 &&
      !reserved.has(`${t.tx}:${t.ty}`),
  );
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  tiles = [];
  for (const candidate of candidates) {
    if (tiles.length >= objective.count) break;
    if (tiles.every((t) => Math.hypot(t.tx - candidate.tx, t.ty - candidate.ty) >= 9)) tiles.push(candidate);
  }
  tileCache.set(def.id, tiles);
  return tiles;
}

/** The things this player can currently see and pick up in a zone. */
export function itemsFor(progress: PlayerProgress, zoneKey: string): QuestItem[] {
  const items: QuestItem[] = [];
  for (const def of QUESTS) {
    const state = progress.quests[def.id];
    if (state?.status !== "active" || def.objective.type !== "collect" || def.objective.zone !== zoneKey) continue;
    itemTiles(def).forEach((tile, i) => {
      const id = `${def.id}:${i}`;
      if (!state.collected.includes(id)) items.push({ id, tx: tile.tx, ty: tile.ty, item: def.objective.type === "collect" ? def.objective.item : "" });
    });
  }
  return items;
}

/** The player stepped onto a tile: pick up whatever of theirs lies there. */
export function questCollect(progress: PlayerProgress, zoneKey: string, tx: number, ty: number): QuestEvent[] {
  for (const def of QUESTS) {
    const state = progress.quests[def.id];
    if (state?.status !== "active" || def.objective.type !== "collect" || def.objective.zone !== zoneKey) continue;
    const tiles = itemTiles(def);
    const index = tiles.findIndex((tile, i) => tile.tx === tx && tile.ty === ty && !state.collected.includes(`${def.id}:${i}`));
    if (index < 0) continue;

    state.collected.push(`${def.id}:${index}`);
    state.count = state.collected.length;
    ledger.changed();
    const goal = def.objective.count;
    if (state.count >= Math.min(goal, tiles.length)) {
      state.status = "ready";
      return [{ kind: "ready", quest: def.id, text: `${def.title}: return to ${giverOf(def)?.name ?? "the one who sent you"}` }];
    }
    return [{ kind: "updated", quest: def.id, text: `${def.title}: ${state.count}/${goal}` }];
  }
  return [];
}

// ------------------------------------------------------------------ what the client shows

export type JournalEntry = {
  id: string;
  title: string;
  summary: string;
  status: QuestStatus;
  /** What to do next, in words. */
  objective: string;
  progress: { have: number; goal: number } | null;
  reward: number;
  giver: string;
};

function objectiveText(def: QuestDef, state: QuestProgress) {
  if (state.status === "ready") return `Return to ${giverOf(def)?.name ?? "the one who sent you"}.`;
  if (state.status === "done") return "Complete.";
  const o = def.objective;
  if (o.type === "collect") return `Find ${o.count} ${o.plural} in ${ZONES[o.zone].name}.`;
  if (o.type === "visit") return `Go into ${o.structure}.`;
  return `Speak with ${targetOf(def)?.name ?? "someone"} in ${o.structure}.`;
}

export function journalFor(progress: PlayerProgress) {
  const order: Record<QuestStatus, number> = { ready: 0, active: 1, done: 2 };
  const quests: JournalEntry[] = [];
  for (const def of QUESTS) {
    const state = progress.quests[def.id];
    if (!state) continue;
    quests.push({
      id: def.id,
      title: def.title,
      summary: def.summary,
      status: state.status,
      objective: objectiveText(def, state),
      progress: def.objective.type === "collect" && state.status === "active" ? { have: state.count, goal: def.objective.count } : null,
      reward: def.reward,
      giver: `${giverOf(def)?.name ?? "?"}, ${ZONES[def.zone].name}`,
    });
  }
  quests.sort((a, b) => order[a.status] - order[b.status]);
  return { coins: progress.coins, quests };
}

/**
 * The glyphs to float over villagers' heads for this player: "!" has a quest
 * to give, "?" is waiting to reward you, "…" is someone you were sent to.
 */
export function markersFor(progress: PlayerProgress, zoneKey: string): Record<string, string> {
  const markers: Record<string, string> = {};
  for (const def of QUESTS) {
    const state = progress.quests[def.id];
    const giver = giverOf(def);
    if (giver && giver.zoneKey === zoneKey) {
      if (!state) markers[giver.id] = "!";
      else if (state.status === "ready") markers[giver.id] = "?";
    }
    const target = targetOf(def);
    if (target && target.zoneKey === zoneKey && state?.status === "active") markers[target.id] = "…";
  }
  return markers;
}
