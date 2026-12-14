import * as THREE from "three";
import { billboardPoint, frameTexture, registerTinted, setBillboardOrientation, setLightTint, windUniforms } from "./world/billboards.js";
import { INTERIOR_ENV, clockText, sampleEnvironment } from "./world/daynight.js";
import { createPostFX } from "./world/postfx.js";
import { buildZone } from "./world/zone.js";
import { buildInterior } from "./world/interior.js";

const canvas = document.getElementById("stage");
const statusEl = document.getElementById("status");
const populationEl = document.getElementById("population");
const roomEl = document.getElementById("room");
const promptEl = document.getElementById("prompt");
const overlayEl = document.getElementById("overlay");
const labelsEl = document.getElementById("labels");
const dialogueEl = document.getElementById("dialogue");
const trackerEl = document.getElementById("tracker");
const journalEl = document.getElementById("journal");
const toastEl = document.getElementById("toast");
const coinsEl = document.getElementById("coins");
const clockEl = document.getElementById("clock");

// The HTML-declared size is the game's logical viewport — captured before
// three.js's renderer touches the canvas's width/height attributes (it sets
// those to the *physical* framebuffer size, scaled by devicePixelRatio).
const VIEW_W = canvas.width;
const VIEW_H = canvas.height;

// Server positions jump one tick at a time (20Hz); these catch up to them every
// animation frame so movement reads as smooth at whatever the display refreshes.
// Each entry also carries its own 3D sprite, shadow, ring and name-tag label —
// see ensureCharacterEntry3D / removeRenderedEntry.
const rendered = new Map();
// Animals the same way: server state in, a sprite + shadow per animal out.
const renderedAnimals = new Map();
// And villagers: server state in, a facing sprite + shadow + name tag out.
const renderedNpcs = new Map();

// "roaming" → "awaiting" (challenge sent) | "challenged" (challenge received) → "battling".
let mode = "roaming";
let incomingChallenge = null;
let nearby = null;
let notice = "";
let noticeUntil = 0;
let lastOverlaySignature = null;
// An open conversation: when it closes itself, and where you were standing.
let dialogueUntil = 0;
let dialogueFrom = null;

const config = await fetch("/config.json").then((res) => res.json());
const endpoint = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
const params = new URLSearchParams(location.search);
const name = params.get("name") ?? "";
const colyseus = new Colyseus.Client(endpoint);

// Quest progress follows this id across rooms, restarts and zones. It is only
// a label the browser keeps — there are no accounts yet (see docs/INTEGRATION.md).
const playerId = (() => {
  try {
    let id = localStorage.getItem("covenant-world:player");
    if (!id) {
      id = crypto.randomUUID?.() ?? Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join("");
      localStorage.setItem("covenant-world:player", id);
    }
    return id;
  } catch {
    return undefined; // storage blocked: quests then last only this visit
  }
})();

let room;
let battleRoom = null;
let traveling = false;
let terrain = null;

// Walking speed in pixels/second, derived from how long the server takes to
// cross one tile — so the slide finishes exactly as the step does. World
// units in the 3D scene are the same pixel units used here (1 unit = 1px,
// one tile = config.tileSize units), so this feeds straight into 3D position.
const WALK_SPEED = config.tileSize / (config.stepDurationMs / 1000);
const tileToPixel = (tile) => (tile + 0.5) * config.tileSize;

// ======================================================================
// 3D scene — a true tilted "HD-2D" camera: pixel-art sprites staged over
// a real lit 3D ground plane, rather than screen-space tricks on a flat
// top-down canvas. The networking/movement code above and below is
// untouched — world positions are still plain (x, y) pixels on the
// server's tile grid; here they just become (x, z) in three.js's Y-up
// space, with Y itself used only for camera height and billboard anchoring.
// This whole section has to sit above connectToZone (even though it reads
// like a late-file "setup"), because connectToZone calls into it — building
// the ground mesh and sprite bundle — the moment the module starts running.
// ======================================================================

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(VIEW_W, VIEW_H);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#11151c");

// Interiors render in two passes (see client/world/interior.js): the room's
// floor and walls in `baseScene`, then everything standing up in `scene`.
const baseScene = new THREE.Scene();
baseScene.background = new THREE.Color("#080605");

const camera = new THREE.PerspectiveCamera(27, VIEW_W / VIEW_H, 10, 6000);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.68);
scene.add(ambientLight);

// The one shared "sun" every zone is lit by — low and raking, the same
// direction the old screen-space light wash faked. Sprites (trees, rocks,
// characters) stay unlit billboards; only the ground plane responds to it.
const sunLight = new THREE.DirectionalLight(0xffdfb0, 1.0);
sunLight.position.set(-260, 420, -200);
scene.add(sunLight);
scene.add(sunLight.target);

// Camera sits at a fixed angle/offset behind-above the player and simply
// translates to follow — it never rotates with facing, matching the fixed,
// dioramic camera these HD-2D games use.
const CAMERA_OFFSET = new THREE.Vector3(0, 460, 360);
const cameraTarget = new THREE.Vector3();

// Instanced scenery billboards all share the camera's (fixed) orientation.
camera.position.copy(CAMERA_OFFSET);
camera.lookAt(0, 0, 0);
camera.updateMatrixWorld();
setBillboardOrientation(camera);

// ?time=0.5 pins the hour (0 = midnight, 0.5 = noon); ?fx=0 skips post-processing.
const fixedTime = params.has("time") ? Math.min(0.9999, Math.max(0, Number(params.get("time")) || 0)) : null;
// The finish (bloom, tilt-shift, grade) costs real GPU time. It starts on, and
// if the first couple of seconds run too slowly it turns itself off for good
// on this browser, so a weak machine still gets a smooth game. ?fx=1 forces it
// on regardless (for screenshots and testing).
const fxChoice = params.get("fx");
const fxRemembered = (() => {
  try {
    return localStorage.getItem("covenant-world:fx") === "off";
  } catch {
    return false;
  }
})();
let postfx =
  fxChoice === "0" || (fxChoice !== "1" && fxRemembered)
    ? null
    : createPostFX({ renderer, scene, baseScene, camera, width: VIEW_W, height: VIEW_H });
const fxWatch = { frames: 0, total: 0, active: fxChoice !== "1" && fxChoice !== "0" && !!postfx };

/** Called every frame with its real duration; drops the finish if it is clearly too slow. */
function watchFrameCost(ms) {
  if (!fxWatch.active || !postfx) return;
  fxWatch.frames++;
  // Skip the first frames (shader compiles, texture uploads), then average a window.
  if (fxWatch.frames <= 40) return;
  fxWatch.total += Math.min(ms, 100); // a hidden tab produces one huge frame; that is not slowness
  if (fxWatch.frames < 40 + 90) return;
  fxWatch.active = false;
  if (fxWatch.total / 90 > 45) {
    postfx = null;
    renderer.autoClear = true;
    console.info("covenant-world: post-processing turned off (running slowly); add ?fx=1 to force it on");
    try {
      localStorage.setItem("covenant-world:fx", "off");
    } catch {
      // Not remembered; it will re-test next visit.
    }
  }
}

function updateCamera(selfEntry) {
  const focusX = selfEntry ? selfEntry.x : 0;
  const focusZ = selfEntry ? selfEntry.y : 0;
  // Closer in indoors: the rooms are small and it keeps them cosy.
  const zoom = zoneScene?.interior ? (zoneScene.kind === "cave" ? 0.95 : 0.86) : 1;
  cameraTarget.set(focusX, 0, focusZ);
  camera.position.set(focusX + CAMERA_OFFSET.x * zoom, CAMERA_OFFSET.y * zoom, focusZ + CAMERA_OFFSET.z * zoom);
  camera.lookAt(cameraTarget);
}

// How brightly each zone is lit — Eden's meadows read bright, Revelation stays dim.
const THEME_AMBIENT = { light: 0.98, fire: 0.88, earth: 0.84, spirit: 0.82, water: 0.92, shadow: 0.6 };

const THEME_BACKGROUNDS = {
  light: "#16240f",
  fire: "#2a1c0d",
  earth: "#221d16",
  spirit: "#1c1f22",
  water: "#0f2420",
  shadow: "#180a12",
};

// ---------------------------------------------------------------- sprite sheets
// Per-theme pixel-art sprite sheets (see art/*.px.js, built with `npm run
// art:all`), served from client/assets/art/<folder>/{ground,objects}.{png,
// json}. The character sheet is shared (the player's own look doesn't
// change by zone), so it's loaded once from the genesis folder regardless
// of theme.
const SPRITE_THEME_FOLDERS = {
  light: "genesis",
  fire: "exodus",
  earth: "kings",
  spirit: "prophets",
  water: "gospel",
  shadow: "revelation",
};
const CHARACTER_SHEET_FOLDER = "genesis";
// All wildlife species share one sheet (see art/animals.px.js), like the
// characters. Which animals live in a zone, and where, is server state —
// see server/src/animals.ts — so they can be solid.
const ANIMAL_SHEET_FOLDER = "animals";
// Flora and sky creatures are shared across zones too; which of them a zone
// uses is decided in client/world/.
const SHARED_SHEETS = { flora: "flora", sky: "sky" };
// Villagers share one sheet too (art/npcs.px.js); who they are is server state.
const NPC_SHEET_FOLDER = "npcs";
let npcSheetPromise = null;
const SPRITE_BUNDLE_PROMISES = new Map();
let characterSheetPromise = null;
let animalSheetPromise = null;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

async function loadSheet(folder, name) {
  const [img, meta] = await Promise.all([
    loadImage(`/assets/art/${folder}/${name}.png`),
    fetch(`/assets/art/${folder}/${name}.json`).then((res) => res.json()),
  ]);
  return { img, frames: meta.frames, size: meta.meta.size };
}

function loadCharacterSheet() {
  characterSheetPromise ??= loadSheet(CHARACTER_SHEET_FOLDER, "characters");
  return characterSheetPromise;
}

function loadNpcSheet() {
  npcSheetPromise ??= loadSheet(NPC_SHEET_FOLDER, "npcs");
  return npcSheetPromise;
}

function loadAnimalSheet() {
  animalSheetPromise ??= loadSheet(ANIMAL_SHEET_FOLDER, "animals");
  return animalSheetPromise;
}

/** Loads (once, cached) the sprite bundle for a theme; awaited before a zone's scene is built. */
function ensureSpriteBundle(themeKey) {
  const folder = SPRITE_THEME_FOLDERS[themeKey] ?? SPRITE_THEME_FOLDERS.light;
  if (!SPRITE_BUNDLE_PROMISES.has(themeKey)) {
    SPRITE_BUNDLE_PROMISES.set(
      themeKey,
      Promise.all([
        loadSheet(folder, "ground"),
        loadSheet(folder, "objects"),
        loadCharacterSheet(),
        loadSheet(SHARED_SHEETS.flora, "flora"),
        loadSheet(SHARED_SHEETS.sky, "sky"),
        loadSheet("structures", "structures"),
        loadSheet("interiors", "floors"),
        loadSheet("interiors", "walls"),
        loadSheet("interiors", "furniture"),
      ]).then(([ground, objects, characters, flora, sky, structures, floors, walls, furniture]) => ({
        ground, objects, characters, flora, sky, structures, floors, walls, furniture,
      })),
    );
  }
  return SPRITE_BUNDLE_PROMISES.get(themeKey);
}

function groundFrameName(kind, noise) {
  if (kind === "flowers") return "ground_flowers";
  if (kind === "path") return "ground_path";
  if (kind === "sand") return "ground_sand";
  if (kind === "water") return "ground_water";
  return `ground_grass_${1 + Math.floor(noise * 3)}`; // also covers tree/rock/tent/cave tiles
}

/** Stable per-tile variation, so the same tile always looks the same. */
function tileNoise(tx, ty) {
  const value = Math.sin(tx * 127.1 + ty * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function tileAt(tx, ty) {
  if (!terrain) return "grass";
  const char = terrain.rows[ty]?.[tx];
  if (!char) return "grass";
  for (const [kind, spec] of Object.entries(config.terrain)) if (spec.char === char) return kind;
  return "grass";
}

// Characters, villagers and animals are unlit sprites, so they follow the time
// of day through a shared tint instead (see world/daynight.js).
function billboardMaterial(img, frame, sheetSize) {
  return registerTinted(new THREE.SpriteMaterial({ map: frameTexture(img, frame, sheetSize), alphaTest: 0.5 }));
}

// A soft round smudge, reused (tinted and scaled) for every ground-contact
// shadow and the green/red adjacency rings — cheaper than per-shape canvas
// draws, and now it's real geometry a 3D light doesn't have to fake.
function buildRadialTexture(inner, outer) {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(size / 2, size / 2, size * inner, size / 2, size / 2, size * outer);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const SHADOW_TEXTURE = buildRadialTexture(0, 0.4);
const RING_TEXTURE = (() => {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  g.strokeStyle = "rgba(255,255,255,1)";
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(size / 2, size / 2, size * 0.38, size * 0.38, 0, 0, Math.PI * 2);
  g.stroke();
  return new THREE.CanvasTexture(c);
})();

function makeShadowMesh(worldDiameter) {
  const mat = new THREE.MeshBasicMaterial({
    map: SHADOW_TEXTURE,
    color: 0x0a0604,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldDiameter, worldDiameter * 0.6), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function makeRingMesh(color) {
  const mat = new THREE.MeshBasicMaterial({ map: RING_TEXTURE, color, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(52, 30), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

// ---------------------------------------------------------------- zone scene
// Terrain is static once generated, so the whole zone's ground is composited
// to one offscreen canvas ONCE (used as a single textured plane) and every
// standing object becomes a sprite built once too — nothing here is rebuilt
// per frame, unlike the old immediate-mode 2D canvas draw.

let zoneScene = null;
let currentTheme = "light";
let lastTint = new THREE.Color(-1, -1, -1);
const themeBackground = new THREE.Color();

/** Light the world for the hour: sun, ambient, sky colour, and the tint on unlit sprites. */
function applyEnvironment(env, interior) {
  if (!interior) {
    ambientLight.color.copy(env.ambColor);
    ambientLight.intensity = (THEME_AMBIENT[currentTheme] ?? 0.8) * env.ambK;
    sunLight.color.copy(env.sunColor);
    sunLight.intensity = env.sunK;
    sunLight.position.copy(sunLight.target.position).addScaledVector(env.sunDir, 520);
    scene.background?.copy(themeBackground).multiplyScalar(env.sky);
    if (scene.fog) scene.fog.color.copy(scene.background);
  }
  // Only touch every sprite's material when the tint has actually moved.
  const t = env.tint;
  if (Math.abs(t.r - lastTint.r) + Math.abs(t.g - lastTint.g) + Math.abs(t.b - lastTint.b) > 0.004) {
    lastTint.copy(t);
    setLightTint(t);
  }
}

function clearZoneScene() {
  if (!zoneScene) return;
  const dispose = (obj) => {
    if (obj.geometry) obj.geometry.dispose();
    for (const material of [obj.material].flat()) {
      if (!material) continue;
      material.map?.dispose();
      material.dispose();
    }
    if (obj.isInstancedMesh) obj.dispose();
  };
  scene.remove(zoneScene.group);
  zoneScene.group.traverse(dispose);
  if (zoneScene.base) {
    baseScene.remove(zoneScene.base);
    zoneScene.base.traverse(dispose);
  }
  zoneScene.groundTexture.dispose();
  for (const el of zoneScene.landmarkLabels) el.remove();
  zoneScene = null;
}

/** The zone's scenery is built in client/world/; this just stages it and the labels. */
function buildZoneScene(terrainData, bundle, themeKey) {
  if (terrainData.interiorKind) return buildInteriorScene(terrainData, bundle, themeKey);
  clearZoneScene();

  const size = config.tileSize;
  const zone = buildZone({
    terrainData,
    bundle,
    themeKey,
    config,
    tileAt,
    tileNoise,
    groundFrameName,
    tileToPixel,
    renderer,
    shadowTexture: SHADOW_TEXTURE,
  });

  // A name over each building, just above the top of its sprite.
  const landmarkLabels = [];
  for (const structure of terrainData.structures ?? []) {
    const frame = bundle.structures.frames[`str_${structure.kind}_${themeKey}`]?.frame;
    const el = document.createElement("div");
    el.className = "label landmark";
    el.textContent = structure.name;
    labelsEl.appendChild(el);
    const top = billboardPoint(new THREE.Vector3(tileToPixel(structure.tx), (frame?.h ?? 80) / 2, (structure.ty + 0.6) * size), 0, (frame?.h ?? 80) / 2 + 12);
    landmarkLabels.push(Object.assign(el, { worldX: top.x, worldY: top.y, worldZ: top.z }));
  }

  scene.add(zone.group);
  renderer.autoClear = true;
  ambientLight.intensity = THEME_AMBIENT[themeKey] ?? 0.8;
  currentTheme = themeKey;
  themeBackground.set(THEME_BACKGROUNDS[themeKey] ?? THEME_BACKGROUNDS.light);
  scene.background = themeBackground.clone();
  scene.fog = new THREE.Fog(scene.background.getHex(), 420, 1500);
  sunLight.target.position.set(zone.width / 2, 0, zone.height / 2);

  zoneScene = { group: zone.group, groundTexture: zone.groundTexture, update: zone.update, landmarkLabels, width: zone.width, height: zone.height };
}

/** The inside of a tent, house or cave: its own two-pass scene, lit from within. */
function buildInteriorScene(terrainData, bundle, themeKey) {
  clearZoneScene();

  const interior = buildInterior({
    terrainData,
    bundle,
    config,
    themeKey,
    tileToPixel,
    renderer,
    shadowTexture: SHADOW_TEXTURE,
  });

  baseScene.add(interior.base);
  scene.add(interior.group);
  // The base pass paints the background; the second pass must not clear it.
  currentTheme = themeKey;
  scene.background = null;
  scene.fog = null;

  zoneScene = {
    group: interior.group,
    base: interior.base,
    groundTexture: interior.groundTexture,
    update: interior.update,
    landmarkLabels: [],
    width: interior.width,
    height: interior.height,
    interior: true,
    kind: terrainData.interiorKind,
  };
}

// ---------------------------------------------------------------- quests
// The server owns quest state (server/src/quests.ts) and tells this client what
// to show: a journal, the glyphs over quest-giving villagers, and the things
// to pick up in this zone. All of it is for this player alone.
let questState = { coins: 0, quests: [], markers: {}, items: [] };

const questSheet = await loadSheet("quest", "quest");
const QUEST_ITEM_FRAMES = { fruit: "quest_fruit", waterskin: "quest_waterskin", scroll: "quest_scroll", fish: "quest_fish", lamp: "quest_lamp" };
const questItemMaterials = new Map();
const questItems = new Map(); // item id -> { sprite, glow, shadow, x, z, phase, h }

function questItemMaterial(item) {
  let entry = questItemMaterials.get(item);
  if (!entry) {
    const frame = questSheet.frames[QUEST_ITEM_FRAMES[item]]?.frame;
    if (!frame) return null;
    entry = { material: billboardMaterial(questSheet.img, frame, questSheet.size), w: frame.w, h: frame.h };
    questItemMaterials.set(item, entry);
  }
  return entry;
}

function removeQuestItem(id) {
  const entry = questItems.get(id);
  if (!entry) return;
  scene.remove(entry.sprite, entry.glow, entry.shadow);
  entry.glow.material.dispose();
  entry.shadow.geometry.dispose();
  entry.shadow.material.dispose();
  questItems.delete(id);
}

function clearQuestItems() {
  for (const id of [...questItems.keys()]) removeQuestItem(id);
}

/** Make the sprites on the ground match the list the server sent. */
function setQuestItems(list) {
  const wanted = new Set(list.map((item) => item.id));
  for (const id of [...questItems.keys()]) if (!wanted.has(id)) removeQuestItem(id);

  for (const item of list) {
    if (questItems.has(item.id)) continue;
    const def = questItemMaterial(item.item);
    if (!def) continue;

    const sprite = new THREE.Sprite(def.material);
    sprite.scale.set(def.w * 1.4, def.h * 1.4, 1);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: SHADOW_TEXTURE, color: 0xffe08a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.scale.set(46, 46, 1);
    const shadow = makeShadowMesh(14);
    scene.add(sprite, glow, shadow);
    questItems.set(item.id, { sprite, glow, shadow, x: tileToPixel(item.tx), z: tileToPixel(item.ty), phase: Math.random() * 6.28, h: def.h * 1.4 });
  }
}

/** Items hover and bob so they catch the eye among the flowers. */
function updateQuestItems(now) {
  const t = now / 1000;
  for (const entry of questItems.values()) {
    const bob = Math.sin(t * 2.4 + entry.phase) * 2.5;
    entry.sprite.position.set(entry.x, entry.h / 2 + 9 + bob, entry.z);
    entry.glow.position.set(entry.x, entry.h / 2 + 9 + bob, entry.z + 1);
    entry.glow.material.opacity = 0.55 + 0.25 * Math.sin(t * 3.1 + entry.phase);
    entry.shadow.position.set(entry.x, 0.5, entry.z + 4);
  }
}

function applyQuestState(state) {
  questState = state;
  coinsEl.textContent = state.coins ? `◎ ${state.coins} shekels` : "";
  setQuestItems(state.items ?? []);
  renderTracker();
  if (!journalEl.hidden) renderJournal();
}

const STATUS_LABEL = { ready: "Ready to turn in", active: "In progress", done: "Complete" };

/** The compact list of what you're doing, always on screen. */
function renderTracker() {
  const open = questState.quests.filter((q) => q.status !== "done");
  trackerEl.hidden = open.length === 0;
  trackerEl.innerHTML = open
    .map((q) => {
      const detail = q.status === "ready" ? q.objective : q.progress ? `${q.progress.have}/${q.progress.goal} — ${q.objective}` : q.objective;
      return `<div class="q ${q.status}"><strong>${escapeHtml(q.title)}</strong><span>${escapeHtml(detail)}</span></div>`;
    })
    .join("");
}

function renderJournal() {
  const quests = questState.quests;
  journalEl.innerHTML =
    `<h2>Journal <span class="coins">${questState.coins} shekels</span></h2>` +
    (quests.length
      ? quests
          .map(
            (q) =>
              `<div class="entry ${q.status}"><div class="head"><strong>${escapeHtml(q.title)}</strong><span class="badge">${STATUS_LABEL[q.status]}</span></div>` +
              `<div class="summary">${escapeHtml(q.summary)}</div>` +
              (q.status !== "done" ? `<div class="objective">${escapeHtml(q.objective)}${q.progress ? ` (${q.progress.have}/${q.progress.goal})` : ""}</div>` : "") +
              `<div class="meta">From ${escapeHtml(q.giver)} · reward ${q.reward} shekels</div></div>`,
          )
          .join("")
      : `<div class="empty">No quests yet. Speak with a villager who has a gold <b>!</b> over their head.</div>`) +
    `<div class="more">[J] close</div>`;
}

function toggleJournal() {
  hideDialogue();
  journalEl.hidden = !journalEl.hidden;
  if (!journalEl.hidden) renderJournal();
}

let toastTimer = 0;
function showToast({ kind, text }) {
  toastEl.hidden = false;
  toastEl.className = `toast ${kind}`;
  toastEl.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 4200);
}

// ======================================================================
// Networking / input / game state — unchanged from the old renderer.
// ======================================================================

const KEY_BINDINGS = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};

const held = { up: false, down: false, left: false, right: false };
const pressedAt = {};
const releasedAt = {};
let lastSent = null;

/**
 * A key is reported as held for at least this long. The server samples held
 * direction on its own 20Hz tick, so a tap shorter than one tick would land
 * and clear between samples and be lost entirely — and tapping to turn on the
 * spot is exactly what the turn delay exists for.
 */
const MIN_HOLD_MS = 90;

/**
 * Joins a zone, or moves to another one. The matchmaker picks which *instance*
 * of that zone we land in, so this is also what happens when an instance fills
 * up and a new one opens.
 */
async function connectToZone(zoneId, entry) {
  traveling = true;
  statusEl.textContent = "travelling…";

  if (room) {
    try {
      await room.leave();
    } catch {
      // Already gone; nothing to wind down.
    }
  }

  // Nobody from the old zone exists here.
  for (const sessionId of [...rendered.keys()]) removeRenderedEntry(sessionId);
  for (const id of [...renderedAnimals.keys()]) removeAnimalEntry(id);
  for (const id of [...renderedNpcs.keys()]) removeNpcEntry(id);
  clearQuestItems();
  questState = { ...questState, markers: {}, items: [] };
  hideDialogue();
  nearby = null;
  backToRoaming("");

  const resolvedZoneId = zoneId ?? config.startingZone;

  // The terrain says what theme it is — an interior's isn't in the zone list.
  const terrainData = await fetch(`/zones/${encodeURIComponent(resolvedZoneId)}/terrain.json`).then((res) => res.json());
  const themeKey = terrainData.theme ?? "light";
  const bundle = await ensureSpriteBundle(themeKey);
  terrain = terrainData;
  buildZoneScene(terrain, bundle, themeKey);

  try {
    room = await colyseus.joinOrCreate("zone", { name, zoneId, entry, playerId });
  } catch (error) {
    statusEl.textContent = `could not join: ${error.message}`;
    throw error;
  }

  // This is a test client — the live room handles are deliberately reachable
  // from the console (and from automated smoke tests).
  window.room = room;
  traveling = false;
  statusEl.textContent = "connected";

  room.onLeave(() => {
    if (traveling) return;
    statusEl.textContent = "disconnected";
    populationEl.textContent = "";
  });

  room.onMessage("challenge:sent", ({ name: target }) => {
    mode = "awaiting";
    incomingChallenge = { name: target };
  });
  room.onMessage("challenge:received", ({ from, name: challenger }) => {
    if (mode !== "roaming") return;
    mode = "challenged";
    incomingChallenge = { from, name: challenger };
  });
  room.onMessage("challenge:declined", ({ by }) => backToRoaming(`${by} declined`));
  room.onMessage("challenge:expired", () => backToRoaming("challenge expired"));
  room.onMessage("challenge:failed", ({ reason }) => backToRoaming(reason));
  room.onMessage("battle:start", ({ reservation }) => enterBattle(reservation));
  room.onMessage("battle:result", ({ outcome, won }) => {
    // The battle room's own state drives the result screen; this is the zone's
    // authoritative copy, and the only word a client that never made it into
    // the battle room gets.
    if (mode !== "battling") showNotice(outcome === "played" ? (won ? "you won" : "you lost") : `battle ${outcome}`);
  });
  room.onMessage("npc:talk", (speech) => showDialogue(speech));
  room.onMessage("quest:state", applyQuestState);
  room.onMessage("quest:toast", showToast);
  // Handlers are in place; now the server can tell us where we stand.
  room.send("quest:hello");
  room.onMessage("zone:travel", ({ zoneId: destination, entry: arrivalEdge }) => {
    // Held keys belong to the room we're leaving.
    for (const key of Object.keys(held)) held[key] = false;
    lastSent = null;
    connectToZone(destination, arrivalEdge);
  });
}

// ?zone=kings&entry=struct:s1 starts you on the doorstep of that building — handy for testing.
await connectToZone(params.get("zone") ?? config.startingZone, params.get("entry") ?? undefined);

window.addEventListener("keydown", onKey);
window.addEventListener("keyup", onKey);

function onKey(event) {
  const direction = KEY_BINDINGS[event.code];

  if (direction) {
    event.preventDefault();
    // Movement keys are dead outside the overworld — the server freezes you
    // during a battle anyway, so releasing them here keeps the two in step.
    if (event.type === "keydown") {
      if (!held[direction]) pressedAt[direction] = performance.now();
      held[direction] = mode === "roaming";
    } else {
      releasedAt[direction] = performance.now();
    }
    return;
  }

  if (event.type !== "keydown") return;

  if (event.code === "KeyJ" && mode === "roaming") {
    toggleJournal();
  } else if (event.code === "KeyE" && mode === "roaming" && npcInFront()) {
    room.send("talk");
  } else if (event.code === "KeyE" && mode === "roaming" && nearby) {
    room.send("challenge", { targetSessionId: nearby.sessionId });
  } else if (event.code === "KeyY" && mode === "challenged") {
    room.send("challenge:respond", { from: incomingChallenge.from, accept: true });
    incomingChallenge = null;
    mode = "awaiting";
  } else if (event.code === "KeyN" && mode === "challenged") {
    room.send("challenge:respond", { from: incomingChallenge.from, accept: false });
    backToRoaming("declined");
  } else if (event.code === "KeyR" && mode === "battling" && battleRoom?.state?.phase === "active") {
    battleRoom.send("ready");
  }
}

async function enterBattle(reservation) {
  mode = "battling";
  incomingChallenge = null;

  try {
    battleRoom = await colyseus.consumeSeatReservation(reservation);
  } catch (error) {
    backToRoaming(`could not enter the battle: ${error.message}`);
    return;
  }

  window.battleRoom = battleRoom;
  battleRoom.onLeave(() => {
    battleRoom = null;
    window.battleRoom = null;
    backToRoaming("");
  });
}

function backToRoaming(message) {
  mode = "roaming";
  incomingChallenge = null;
  if (message) showNotice(message);
}

function showNotice(message) {
  notice = message;
  noticeUntil = performance.now() + 3000;
}

function sendInputIfChanged() {
  const now = performance.now();
  for (const direction of Object.keys(held)) {
    const releasedAfterPress = (releasedAt[direction] ?? -1) >= (pressedAt[direction] ?? 0);
    if (held[direction] && releasedAfterPress && now - (pressedAt[direction] ?? 0) >= MIN_HOLD_MS) {
      held[direction] = false;
    }
  }

  const serialized = JSON.stringify(held);
  if (serialized === lastSent) return;
  lastSent = serialized;
  room.send("input", held);
}

let previousFrame = performance.now();

function frame(now) {
  watchFrameCost(now - previousFrame);
  const delta = Math.min((now - previousFrame) / 1000, 0.1);
  previousFrame = now;

  if (traveling) {
    requestAnimationFrame(frame);
    return;
  }

  sendInputIfChanged();
  interpolate(delta);
  draw(now);
  drawOverlays(now);

  requestAnimationFrame(frame);
}

function interpolate(delta) {
  // The first state patch lands shortly after join, so the first few frames
  // render an empty world rather than a crash.
  const players = room.state?.players;
  if (!players) return;

  const present = new Set();
  const self = players.get(room.sessionId);
  let closest = null;

  players.forEach((player, sessionId) => {
    present.add(sessionId);
    const targetX = tileToPixel(player.tx);
    const targetY = tileToPixel(player.ty);
    let entry = rendered.get(sessionId);

    if (!entry) {
      entry = { x: targetX, y: targetY };
      rendered.set(sessionId, entry);
    }

    // Slide at a constant walking pace toward the tile the server says they're
    // on. A jump of more than a couple of tiles isn't walking — it's a spawn or
    // a zone change — so take it instantly rather than gliding across the map.
    const gapX = targetX - entry.x;
    const gapY = targetY - entry.y;
    const reach = WALK_SPEED * delta;

    if (Math.hypot(gapX, gapY) > config.tileSize * 2) {
      entry.x = targetX;
      entry.y = targetY;
    } else {
      entry.x = Math.abs(gapX) <= reach ? targetX : entry.x + Math.sign(gapX) * reach;
      entry.y = Math.abs(gapY) <= reach ? targetY : entry.y + Math.sign(gapY) * reach;
    }

    entry.name = player.name;
    entry.dir = player.dir;
    entry.moving = player.moving;
    entry.inBattle = player.inBattle;

    if (self && !self.inBattle && !player.inBattle && sessionId !== room.sessionId) {
      // Adjacency, diagonals included — the eight tiles around you.
      const distance = Math.max(Math.abs(self.tx - player.tx), Math.abs(self.ty - player.ty));
      if (distance <= config.challengeRadiusTiles && (!closest || distance < closest.distance)) {
        closest = { sessionId, name: player.name, distance };
      }
    }
  });

  for (const sessionId of [...rendered.keys()]) {
    if (!present.has(sessionId)) removeRenderedEntry(sessionId);
  }

  nearby = closest;
  // players.size is what this client can see, not the instance's population —
  // interest management means those are different numbers now.
  populationEl.textContent = `${players.size} visible · ${room.state.population} / ${config.zoneCapacity} here`;
  roomEl.textContent = `${room.state.zoneName} — ${room.state.zoneSubtitle} · instance ${room.roomId}`;
}

// ---------------------------------------------------------------- characters
// Direction materials are built once (shared across every player, including
// zone switches) since the character sheet never changes by theme.
let characterMaterials = null;

async function characterMaterialsReady() {
  if (characterMaterials) return characterMaterials;
  const sheet = await loadCharacterSheet();
  characterMaterials = {};
  for (const dir of ["down", "up", "left", "right"]) {
    characterMaterials[dir] = {};
    for (const pose of ["idle", "walk1", "walk2"]) {
      const frameName = pose === "idle" ? `char_${dir}` : `char_${dir}_${pose}`;
      const frame = sheet.frames[frameName].frame;
      characterMaterials[dir][pose] = { material: billboardMaterial(sheet.img, frame, sheet.size), w: frame.w, h: frame.h };
    }
  }
  return characterMaterials;
}
await characterMaterialsReady();

function ensureCharacterEntry3D(entry, sessionId) {
  if (entry.sprite3D) return;
  const base = characterMaterials.down.idle;

  const sprite = new THREE.Sprite(base.material);
  sprite.scale.set(base.w, base.h, 1);
  scene.add(sprite);

  const shadow = makeShadowMesh(24);
  scene.add(shadow);

  const nearRing = makeRingMesh(0x8ee88e);
  const battleRing = makeRingMesh(0xe06c75);
  scene.add(nearRing, battleRing);

  const label = document.createElement("div");
  label.className = "label" + (sessionId === room.sessionId ? " self" : "");
  labelsEl.appendChild(label);

  entry.sprite3D = sprite;
  entry.shadow3D = shadow;
  entry.nearRing3D = nearRing;
  entry.battleRing3D = battleRing;
  entry.label = label;
}

function removeRenderedEntry(sessionId) {
  const entry = rendered.get(sessionId);
  if (!entry) return;
  for (const obj of [entry.sprite3D, entry.shadow3D, entry.nearRing3D, entry.battleRing3D]) {
    if (!obj) continue;
    scene.remove(obj);
    obj.material?.dispose();
  }
  entry.label?.remove();
  rendered.delete(sessionId);
}

function updateCharacter3D(entry, sessionId, now) {
  ensureCharacterEntry3D(entry, sessionId);

  // A two-frame walk cycle (legs and the opposite arm alternate, baked into
  // char_*_walk1/walk2 — see art/genesis.px.js) plus a light bob/squash.
  entry.phase = (entry.phase ?? 0) + (entry.moving ? 0.22 : 0);
  if (!entry.moving) entry.phase = 0;
  const bob = entry.moving ? Math.abs(Math.sin(entry.phase)) * 4 : 0;
  const squash = entry.moving ? 1 - Math.abs(Math.sin(entry.phase)) * 0.04 : 1;

  const dir = entry.dir ?? "down";
  const dirSet = characterMaterials[dir] ?? characterMaterials.down;
  const pose = !entry.moving ? "idle" : Math.sin(entry.phase) >= 0 ? "walk1" : "walk2";
  // A little puff of whatever they're walking on, at each footfall.
  if (pose !== "idle" && pose !== entry.lastPose && !zoneScene?.interior) emitPuff(entry.x, entry.y);
  entry.lastPose = pose;
  const def = dirSet[pose];
  if (entry.sprite3D.material !== def.material) entry.sprite3D.material = def.material;
  entry.sprite3D.scale.set(def.w * (1 / squash), def.h * squash, 1);
  entry.sprite3D.position.set(entry.x, (def.h * squash) / 2 + bob, entry.y);

  entry.shadow3D.position.set(entry.x, 0.5, entry.y + 6);

  const isNearby = nearby?.sessionId === sessionId;
  entry.nearRing3D.visible = isNearby && !entry.inBattle;
  if (isNearby) entry.nearRing3D.position.set(entry.x, 0.6, entry.y + 4);

  entry.battleRing3D.visible = !!entry.inBattle;
  if (entry.inBattle) entry.battleRing3D.position.set(entry.x, 0.6, entry.y + 4);

  const screen = worldToScreen(entry.x, def.h * squash + bob + 14, entry.y);
  entry.label.style.left = `${screen.x}px`;
  entry.label.style.top = `${screen.y}px`;
  entry.label.style.display = screen.behind ? "none" : "block";
  if (entry.label.textContent !== entry.name) entry.label.textContent = entry.name ?? "";
}

// ---------------------------------------------------------------- footsteps
// A small pool of fading puffs. What colour they are depends on the ground:
// grass flecks, sand and dust, a splash by the water.
const PUFF_COLOURS = { grass: 0xc4e890, flowers: 0xe8f0b8, path: 0xe0cc9c, sand: 0xfff0c8, water: 0xe8f6ff };
const puffs = Array.from({ length: 28 }, () => {
  const material = new THREE.SpriteMaterial({ map: SHADOW_TEXTURE, transparent: true, opacity: 0, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.visible = false;
  scene.add(sprite);
  return { sprite, material, age: 1, life: 1, vx: 0, vz: 0 };
});
let nextPuff = 0;

function emitPuff(x, z) {
  const kind = tileAt(Math.floor(x / config.tileSize), Math.floor(z / config.tileSize));
  const puff = puffs[nextPuff++ % puffs.length];
  puff.material.color.set(PUFF_COLOURS[kind] ?? 0xb8a890);
  puff.sprite.position.set(x + (Math.random() - 0.5) * 6, 2, z + 5);
  puff.age = 0;
  puff.life = 0.45 + Math.random() * 0.2;
  puff.vx = (Math.random() - 0.5) * 16;
  puff.vz = (Math.random() - 0.5) * 8;
  puff.sprite.visible = true;
}

function updatePuffs(dt) {
  for (const puff of puffs) {
    if (!puff.sprite.visible) continue;
    puff.age += dt;
    const k = puff.age / puff.life;
    if (k >= 1) {
      puff.sprite.visible = false;
      continue;
    }
    puff.sprite.position.x += puff.vx * dt;
    puff.sprite.position.z += puff.vz * dt;
    const size = 9 + k * 15;
    // Sprites lean back with the camera, so lift each by half its height to sit on the ground.
    puff.sprite.position.y = size * 0.5 + 1 + k * 6;
    puff.sprite.scale.set(size, size, 1);
    puff.material.opacity = 0.75 * (1 - k * k);
  }
}

// ---------------------------------------------------------------- animals
// The server owns where animals are (see server/src/animals.ts) so they can be
// solid; this just draws whatever room.state.animals says, sliding between
// tiles the same way players do. Pose materials are built once for every
// species on the shared sheet — idle plus two walk frames each.
let animalPoses = null;

async function animalPosesReady() {
  if (animalPoses) return animalPoses;
  const sheet = await loadAnimalSheet();
  animalPoses = {};
  for (const name of Object.keys(sheet.frames)) {
    if (name.includes("_walk")) continue;
    const pose = (frameName) => billboardMaterial(sheet.img, (sheet.frames[frameName] ?? sheet.frames[name]).frame, sheet.size);
    const { w, h } = sheet.frames[name].frame;
    animalPoses[name] = { idle: pose(name), walk1: pose(`${name}_walk1`), walk2: pose(`${name}_walk2`), w, h };
  }
  return animalPoses;
}
await animalPosesReady();

let lastAnimalUpdate = 0;

function removeAnimalEntry(id) {
  const entry = renderedAnimals.get(id);
  if (!entry) return;
  scene.remove(entry.sprite, entry.shadow);
  entry.shadow.geometry.dispose();
  entry.shadow.material.dispose();
  renderedAnimals.delete(id);
}

function updateAnimals(now) {
  const animals = room?.state?.animals;
  if (!animals) return;

  const dt = lastAnimalUpdate ? Math.min((now - lastAnimalUpdate) / 1000, 0.1) : 0;
  lastAnimalUpdate = now;
  const present = new Set();

  animals.forEach((animal, id) => {
    const poses = animalPoses[animal.species];
    if (!poses) return;
    present.add(id);

    const targetX = tileToPixel(animal.tx);
    const targetZ = tileToPixel(animal.ty);
    let entry = renderedAnimals.get(id);

    if (!entry) {
      const sprite = new THREE.Sprite(poses.idle);
      sprite.scale.set(poses.w, poses.h, 1);
      const shadow = makeShadowMesh(config.tileSize * 0.55);
      scene.add(sprite, shadow);
      entry = { x: targetX, z: targetZ, sprite, shadow, poses, facing: animal.dir === "left" ? -1 : 1, walkClock: 0 };
      renderedAnimals.set(id, entry);
    }

    // Slide toward the tile the server says the animal holds, finishing as its step does.
    const speed = config.tileSize / ((animal.stepMs || 1000) / 1000);
    const reach = speed * dt;
    const gapX = targetX - entry.x;
    const gapZ = targetZ - entry.z;
    if (Math.hypot(gapX, gapZ) > config.tileSize * 2) {
      entry.x = targetX;
      entry.z = targetZ;
    } else {
      entry.x = Math.abs(gapX) <= reach ? targetX : entry.x + Math.sign(gapX) * reach;
      entry.z = Math.abs(gapZ) <= reach ? targetZ : entry.z + Math.sign(gapZ) * reach;
    }

    if (animal.dir === "left") entry.facing = -1;
    else if (animal.dir === "right") entry.facing = 1;

    const walking = Math.hypot(targetX - entry.x, targetZ - entry.z) > 0.5;
    if (walking) entry.walkClock += dt;
    // Legs alternate faster the faster the animal moves; idle is the standing pose.
    const rate = speed / 8;
    const material = !walking ? poses.idle : Math.floor(entry.walkClock * rate) % 2 ? poses.walk1 : poses.walk2;
    if (entry.sprite.material !== material) entry.sprite.material = material;

    const bob = walking ? Math.abs(Math.sin(entry.walkClock * rate * Math.PI)) * 1.5 : 0;
    entry.sprite.position.set(entry.x, poses.h / 2 + bob, entry.z);
    entry.sprite.scale.set(entry.facing * poses.w, poses.h, 1);
    entry.shadow.position.set(entry.x, 0.5, entry.z + poses.h * 0.12);
  });

  for (const id of [...renderedAnimals.keys()]) {
    if (!present.has(id)) removeAnimalEntry(id);
  }
}

// ---------------------------------------------------------------- villagers
// Like animals, the server owns where people are (server/src/npcs.ts) so they
// can be solid and say the same thing to everyone. Each has a look — a bundle
// of clothes and colours on the shared sheet — and four facings with a
// two-frame walk, like the player.
const npcSheet = await loadNpcSheet();
const npcPoseCache = new Map();
const FACING = { up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 } };

function npcPoses(look) {
  let poses = npcPoseCache.get(look);
  if (poses) return poses;

  poses = {};
  for (const dir of ["down", "up", "left", "right"]) {
    poses[dir] = {};
    for (const pose of ["idle", "walk1", "walk2"]) {
      const frame = npcSheet.frames[pose === "idle" ? `npc_${look}_${dir}` : `npc_${look}_${dir}_${pose}`]?.frame;
      if (!frame) return null;
      poses[dir][pose] = { material: billboardMaterial(npcSheet.img, frame, npcSheet.size), w: frame.w, h: frame.h };
    }
  }
  npcPoseCache.set(look, poses);
  return poses;
}

let lastNpcUpdate = 0;

function removeNpcEntry(id) {
  const entry = renderedNpcs.get(id);
  if (!entry) return;
  scene.remove(entry.sprite, entry.shadow);
  entry.shadow.geometry.dispose();
  entry.shadow.material.dispose();
  entry.label.remove();
  entry.bubble?.remove();
  entry.marker?.remove();
  renderedNpcs.delete(id);
}

/** The villager directly in front of you, if you are standing still facing one. */
function npcInFront() {
  const self = room?.state?.players?.get(room.sessionId);
  const npcs = room?.state?.npcs;
  const step = self && FACING[self.dir];
  if (!step || self.moving || !npcs) return null;

  let found = null;
  npcs.forEach((npc) => {
    if (npc.tx === self.tx + step.dx && npc.ty === self.ty + step.dy) found = npc;
  });
  return found;
}

function updateNpcs(now) {
  const npcs = room?.state?.npcs;
  if (!npcs) return;

  const dt = lastNpcUpdate ? Math.min((now - lastNpcUpdate) / 1000, 0.1) : 0;
  lastNpcUpdate = now;
  const self = rendered.get(room.sessionId);
  const present = new Set();

  npcs.forEach((npc, id) => {
    const poses = npcPoses(npc.look);
    if (!poses) return;
    present.add(id);

    const targetX = tileToPixel(npc.tx);
    const targetZ = tileToPixel(npc.ty);
    let entry = renderedNpcs.get(id);

    if (!entry) {
      const sprite = new THREE.Sprite(poses.down.idle.material);
      sprite.scale.set(poses.down.idle.w, poses.down.idle.h, 1);
      const shadow = makeShadowMesh(24);
      scene.add(sprite, shadow);
      const label = document.createElement("div");
      label.className = "label npc";
      label.textContent = npc.name;
      labelsEl.appendChild(label);
      // emoteSeq starts at its current value so a glyph from before we arrived doesn't pop up.
      entry = { x: targetX, z: targetZ, sprite, shadow, label, walkClock: 0, emoteSeq: npc.emoteSeq, bubble: null, bubbleUntil: 0 };
      renderedNpcs.set(id, entry);
    }

    // Slide toward the tile the server says they hold, finishing as their step does.
    const speed = config.tileSize / ((npc.stepMs || 450) / 1000);
    const reach = speed * dt;
    const gapX = targetX - entry.x;
    const gapZ = targetZ - entry.z;
    if (Math.hypot(gapX, gapZ) > config.tileSize * 2) {
      entry.x = targetX;
      entry.z = targetZ;
    } else {
      entry.x = Math.abs(gapX) <= reach ? targetX : entry.x + Math.sign(gapX) * reach;
      entry.z = Math.abs(gapZ) <= reach ? targetZ : entry.z + Math.sign(gapZ) * reach;
    }

    const walking = Math.hypot(targetX - entry.x, targetZ - entry.z) > 0.5;
    if (walking) entry.walkClock += dt;
    else entry.walkClock = 0;

    const set = poses[npc.dir] ?? poses.down;
    const pose = !walking ? set.idle : Math.floor(entry.walkClock * 4.5) % 2 ? set.walk1 : set.walk2;
    if (entry.sprite.material !== pose.material) entry.sprite.material = pose.material;

    const bob = walking ? Math.abs(Math.sin(entry.walkClock * 4.5 * Math.PI)) * 2.5 : 0;
    entry.sprite.scale.set(pose.w, pose.h, 1);
    entry.sprite.position.set(entry.x, pose.h / 2 + bob, entry.z);
    entry.shadow.position.set(entry.x, 0.5, entry.z + 6);

    const glyph = questState.markers?.[id];

    // A glyph pops up over their head whenever the server says they've reacted.
    if (npc.emoteSeq !== entry.emoteSeq) {
      entry.emoteSeq = npc.emoteSeq;
      if (npc.emote && self && Math.hypot(self.x - entry.x, self.y - entry.z) < config.tileSize * 9) {
        if (!entry.bubble) {
          entry.bubble = document.createElement("div");
          entry.bubble.className = "bubble";
          labelsEl.appendChild(entry.bubble);
        }
        entry.bubble.textContent = npc.emote;
        // Restart the pop-in animation even if the glyph is the same as last time.
        entry.bubble.style.animation = "none";
        void entry.bubble.offsetWidth;
        entry.bubble.style.animation = "";
        entry.bubbleUntil = now + 2400;
      }
    }
    if (entry.bubble) {
      if (now < entry.bubbleUntil) {
        const at = worldToScreen(entry.x, pose.h + bob + (glyph ? 62 : 30), entry.z);
        entry.bubble.style.left = `${at.x}px`;
        entry.bubble.style.top = `${at.y}px`;
        entry.bubble.style.display = at.behind ? "none" : "block";
      } else {
        entry.bubble.style.display = "none";
      }
    }

    // A quest glyph floats over anyone with business for you, until you've dealt with it.
    if (glyph) {
      if (!entry.marker) {
        entry.marker = document.createElement("div");
        labelsEl.appendChild(entry.marker);
      }
      if (entry.marker.textContent !== glyph) {
        entry.marker.textContent = glyph;
        entry.marker.className = `marker ${glyph === "…" ? "target" : "giver"}`;
      }
      const near = self && Math.hypot(self.x - entry.x, self.y - entry.z) < config.tileSize * 14;
      const at = worldToScreen(entry.x, pose.h + bob + 36, entry.z);
      entry.marker.style.left = `${at.x}px`;
      entry.marker.style.top = `${at.y}px`;
      entry.marker.style.display = near && !at.behind ? "block" : "none";
    } else if (entry.marker) {
      entry.marker.remove();
      entry.marker = null;
    }

    // A name tag only when you're close enough to say hello.
    const near = self && Math.hypot(self.x - entry.x, self.y - entry.z) < config.tileSize * 3.4;
    if (near) {
      const screen = worldToScreen(entry.x, pose.h + bob + 12, entry.z);
      entry.label.style.left = `${screen.x}px`;
      entry.label.style.top = `${screen.y}px`;
      entry.label.style.display = screen.behind ? "none" : "block";
    } else {
      entry.label.style.display = "none";
    }
  });

  for (const id of [...renderedNpcs.keys()]) {
    if (!present.has(id)) removeNpcEntry(id);
  }
}

function showDialogue({ name: who, title, text, hint }) {
  dialogueEl.hidden = false;
  dialogueEl.innerHTML =
    `<div class="who">${escapeHtml(who)}<span class="title">${escapeHtml(title)}</span></div>` +
    `<div class="text">${escapeHtml(text)}</div>` +
    `<div class="more">${escapeHtml(hint ?? "[E] keep talking · walk away to leave")}</div>`;
  const self = room?.state?.players?.get(room.sessionId);
  dialogueFrom = self ? { tx: self.tx, ty: self.ty } : null;
  dialogueUntil = performance.now() + 10000;
}

function hideDialogue() {
  dialogueEl.hidden = true;
  dialogueFrom = null;
  dialogueUntil = 0;
}

// ---------------------------------------------------------------- draw
const projected = new THREE.Vector3();

function worldToScreen(x, y, z) {
  projected.set(x, y, z).project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * VIEW_W,
    y: (-projected.y * 0.5 + 0.5) * VIEW_H,
    behind: projected.z > 1,
  };
}

let lastDraw = 0;

function draw(now) {
  if (!zoneScene) return;

  const dt = lastDraw ? Math.min((now - lastDraw) / 1000, 0.1) : 0;
  lastDraw = now;
  windUniforms.uTime.value = now / 1000;

  const interior = !!zoneScene.interior;
  const env = interior ? INTERIOR_ENV : sampleEnvironment(fixedTime ?? Date.now(), currentTheme);
  applyEnvironment(env, interior);
  postfx?.setNight(interior ? 0.3 : env.night);
  postfx?.setInterior(interior);
  clockEl.textContent = interior ? "" : `${env.night > 0.55 ? "☾" : "☀"} ${clockText(env.phase)}`;

  const self = rendered.get(room?.sessionId);
  updateCamera(self);
  zoneScene.update(now, dt, { x: self?.x ?? zoneScene.width / 2, z: self?.y ?? zoneScene.height / 2 }, env);
  updatePuffs(dt);
  updateAnimals(now);
  updateNpcs(now);
  updateQuestItems(now);

  for (const [sessionId, entry] of rendered) updateCharacter3D(entry, sessionId, now);

  for (const label of zoneScene.landmarkLabels) {
    const screen = worldToScreen(label.worldX, label.worldY ?? 64, label.worldZ);
    label.style.left = `${screen.x}px`;
    label.style.top = `${screen.y}px`;
    label.style.display = screen.behind ? "none" : "block";
  }

  if (postfx) {
    postfx.render();
  } else if (zoneScene.interior) {
    // Room first, then everything standing in it over the top — see interior.js.
    renderer.autoClear = false;
    renderer.render(baseScene, camera);
    renderer.clearDepth();
    renderer.render(scene, camera);
  } else {
    renderer.autoClear = true;
    renderer.render(scene, camera);
  }
}

/** Standing on the doorstep of a building: the one you'd walk up into. */
function doorstepStructure() {
  const self = room?.state?.players?.get(room.sessionId);
  if (!self || !terrain?.structures) return null;
  return terrain.structures.find((s) => s.tx === self.tx && s.ty === self.ty - 1) ?? null;
}

function drawOverlays(now) {
  const showingNotice = notice && now < noticeUntil;

  // A conversation closes when you walk off or it has hung there long enough.
  if (!dialogueEl.hidden) {
    const self = room?.state?.players?.get(room.sessionId);
    const moved = dialogueFrom && self && (self.tx !== dialogueFrom.tx || self.ty !== dialogueFrom.ty);
    if (moved || now > dialogueUntil || mode !== "roaming") hideDialogue();
  }

  const front = mode === "roaming" && dialogueEl.hidden ? npcInFront() : null;
  const doorstep = mode === "roaming" ? doorstepStructure() : null;
  const promptText =
    front ? `Press E to talk to ${front.name}`
    : mode === "roaming" && nearby ? `Press E to challenge ${nearby.name}`
    : showingNotice ? notice
    : doorstep ? `Walk up to enter ${doorstep.name}`
    : "";

  promptEl.hidden = promptText === "";
  if (promptText) promptEl.textContent = promptText;

  const overlay = overlayContent();
  const signature = JSON.stringify(overlay);
  if (signature === lastOverlaySignature) return;
  lastOverlaySignature = signature;

  overlayEl.hidden = overlay === null;
  if (overlay) overlayEl.innerHTML = overlay.map((line) => line).join("");
}

function overlayContent() {
  if (mode === "challenged" && incomingChallenge) {
    return [
      `<strong>${escapeHtml(incomingChallenge.name)} challenges you!</strong>`,
      `<div class="keys">[Y] accept · [N] decline</div>`,
    ];
  }

  if (mode === "awaiting") {
    return [`<strong>Waiting for ${escapeHtml(incomingChallenge?.name ?? "your opponent")}…</strong>`];
  }

  if (mode === "battling") {
    const state = battleRoom?.state;
    if (!state) return [`<strong>Entering battle…</strong>`];

    if (state.phase === "resolved") {
      const won = state.winnerZoneSessionId === room.sessionId;
      const headline = state.outcome === "forfeit" ? (won ? "Opponent forfeited" : "You forfeited") : won ? "You win!" : "You lose";
      return [`<strong>${headline}</strong>`, `<div class="keys">returning to the overworld…</div>`];
    }

    const names = [];
    state.players.forEach((player) => names.push(`${escapeHtml(player.name)}${player.ready ? " ✓" : ""}`));
    return [
      `<strong>Battle — ${names.join(" vs ")}</strong>`,
      `<div class="keys">${state.phase === "active" ? "[R] ready up" : "waiting for your opponent…"}</div>`,
      `<div class="keys">(placeholder match — the TCG ruleset goes here)</div>`,
    ];
  }

  return null;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

requestAnimationFrame(frame);
