// Enterable structures — tents, caves and houses — one set per zone theme,
// built with pxl (https://github.com/crsolver/claude-pxl).
//
// Each is drawn front-on and bottom-anchored on its door tile: the client
// stands the sprite over a 3-wide (tent, house) or 5-wide (cave) solid
// footprint and the player walks up into the doorway to go inside. Sprites
// are therefore sized to their footprint: 96px per three tiles, 160 for five.
//
// Colours are plain "#hex" values derived from a few base hues per theme with
// `tone()`, so every variant is the same drawing in different materials.
//
// Build: npm run art:structures (from the repo root).

pal({
  k: "#17110d",                       // outline
  I: "#0b0809",                       // doorway dark
  J: "#e8965a", K: "#ffd98a",         // lit interior / flame
  F: "#ffe08a",                       // lit window
})

/** Scales a "#rrggbb" colour's brightness. k < 1 darkens, k > 1 lightens. */
function tone(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const ch = (shift) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * k)))
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")
}

/** A material: its lit face, its shaded face, its shadow and a highlight. */
function mat(hex) {
  return { hi: tone(hex, 1.18), lit: hex, mid: tone(hex, 0.86), dark: tone(hex, 0.68), deep: tone(hex, 0.5) }
}

const WOOD = mat("#7a5436")
const IRON = mat("#4a4a52")

// ---------------------------------------------------------------- shared parts

sprite("_barrel", { w: 12, h: 16 },
  rect(1, 1, 10, 14, "#8a6038"),
  rect(1, 1, 3, 14, "#a47848"), rect(8, 1, 3, 14, "#5e4026"),
  rect(1, 4, 10, 2, "#3a3a40"), rect(1, 10, 10, 2, "#3a3a40"),
  rect(2, 0, 8, 1, "#6c4a2c"), rect(2, 15, 8, 1, "#4a3220"))

sprite("_crate", { w: 14, h: 12 },
  rect(0, 0, 14, 12, "#9a7448"),
  box(0, 0, 14, 12, "#5e4026"),
  line(0, 0, 13, 11, "#5e4026"), line(13, 0, 0, 11, "#5e4026"),
  rect(1, 1, 12, 1, "#b88c58"))

sprite("_pot", { w: 8, h: 8 },
  poly([1, 3, 7, 3, 6, 8, 2, 8], "#a8583a"), rect(0, 2, 8, 2, "#c4694a"), rect(1, 4, 6, 1, "#8a4630"))

sprite("_urn", { w: 10, h: 14 },
  ellipse(5, 8, 4, 5, "#b4784c"), rect(3, 1, 4, 3, "#b4784c"), rect(2, 1, 6, 1, "#d49a68"),
  rect(2, 7, 6, 1, "#7a4a30"), rect(3, 9, 1, 3, "#d49a68"))

// ---------------------------------------------------------------- tents

/**
 * A big, bell-shaped tent: a lit and a shaded face, patterned bands, a deep
 * doorway with the flaps tied back and a lamp, guy ropes to pegs, a rug on the
 * ground, and a pennant on the pole.
 *   f: fabric hex   band: stripe hex   flag: pennant hex
 *   o.torn   — ragged and sooty (Revelation)
 */
function tent(name, f, band, flag, o = {}) {
  const lit = mat(f)
  const bd = mat(band)
  const tri = [50, 5, 97, 76, 3, 76]
  const body = [
    // Fabric faces: lit left, shaded right.
    poly([50, 5, 3, 76, 50, 76], lit.lit),
    poly([50, 5, 97, 76, 50, 76], lit.mid),
    poly([50, 5, 34, 76, 50, 76], lit.hi),
    // Seams that follow the slope toward the apex.
    line(50, 5, 17, 76, lit.mid), line(50, 5, 70, 76, lit.dark), line(50, 5, 84, 76, lit.dark),
    // Decorative bands, clipped to the cloth.
    clip(tri,
      rect(0, 44, 100, 5, bd.lit), rect(0, 50, 100, 1, bd.dark),
      rect(0, 60, 100, 4, bd.lit), rect(0, 64, 100, 1, bd.dark),
      clip([50, 0, 100, 0, 100, 80, 50, 80], rect(0, 44, 100, 5, bd.mid), rect(0, 60, 100, 4, bd.mid))),
    // A heavier hem where the cloth meets the ground.
    rect(3, 71, 94, 5, lit.dark), rect(3, 71, 94, 1, lit.deep),
  ]

  const doorway = [
    poly([50, 26, 68, 76, 32, 76], "I"),
    poly([50, 34, 62, 76, 38, 76], "#1a0f0a"),
    ellipse(50, 72, 9, 4, "J"), ellipse(50, 73, 5, 2, "K"),
    // Flaps tied back to either side, with their ties.
    poly([50, 22, 33, 76, 21, 76, 42, 32], lit.hi), poly([50, 22, 43, 34, 22, 76, 28, 76], lit.lit),
    poly([50, 22, 67, 76, 79, 76, 58, 32], lit.mid), poly([50, 22, 57, 34, 78, 76, 72, 76], lit.dark),
    line(36, 50, 29, 53, bd.dark, 2), line(64, 50, 71, 53, bd.dark, 2),
    // Lamp hanging beside the door.
    line(24, 40, 24, 46, "#3a2a1a"), rect(22, 46, 5, 6, "#caa05a"), rect(23, 47, 3, 4, "F"),
  ]

  const patches = o.torn
    ? [
        // Burnt holes and rips.
        poly([66, 26, 72, 34, 66, 38, 62, 32], "_"), poly([20, 52, 28, 58, 22, 66, 16, 60], "_"),
        poly([78, 56, 85, 62, 80, 70, 74, 64], "_"),
        line(20, 40, 30, 46, lit.deep), line(70, 20, 76, 30, lit.deep),
        scatterSoot(),
      ]
    : [
        rect(14, 60, 7, 6, bd.hi), box(14, 60, 7, 6, bd.dark),
        rect(76, 50, 6, 5, bd.hi), box(76, 50, 6, 5, bd.dark),
      ]

  sprite(name, { w: 100, h: 84, outline: "k" },
    // Ground rug before the door.
    rect(32, 77, 36, 6, "#7a3a30"), rect(32, 77, 36, 1, "#a8554a"),
    rect(34, 79, 32, 1, "#d8b86a"), rect(34, 81, 32, 1, "#d8b86a"),
    // Guy ropes and pegs.
    line(22, 44, 2, 78, "#c8b78a"), line(78, 44, 98, 78, "#c8b78a"),
    px(2, 79, "#5e4026"), px(98, 79, "#5e4026"), rect(1, 78, 2, 3, "#5e4026"), rect(97, 78, 2, 3, "#5e4026"),
    // The pole and its pennant.
    rect(49, 0, 3, 10, WOOD.lit), rect(51, 0, 1, 10, WOOD.dark),
    poly([52, 1, 66, 4, 52, 8], flag), poly([52, 5, 66, 4, 52, 8], tone(flag, 0.78)),
    ...body, ...doorway, ...patches)
}

function scatterSoot() {
  return (c) => {
    const rnd = c.rng(11)
    for (let i = 0; i < 40; i++) {
      const x = 5 + Math.floor(rnd() * 90)
      const y = 25 + Math.floor(rnd() * 50)
      if (c.is(x, y, "*")) c.px(x, y, "#2a2226")
    }
  }
}

tent("str_tent_light", "#e4d3a2", "#7a8f5a", "#4f7fb8")
tent("str_tent_fire", "#d89a5a", "#f1e0b0", "#b83c2e")
tent("str_tent_earth", "#eee2c8", "#b8453a", "#d8b44a")
tent("str_tent_spirit", "#8a6a4c", "#c8b890", "#7a9a7a")
tent("str_tent_water", "#6a9cbc", "#e8e0cc", "#e8d070")
tent("str_tent_shadow", "#4e4352", "#2c2431", "#8a2a2a", { torn: true })

// ---------------------------------------------------------------- caves

/**
 * A hillside cave mouth: a lumpy rock face lit from the upper left, an arched
 * dark opening with a timber frame, a torch either side, stalactites hanging
 * from the arch, a glowing ember-lit depth, and scrub growing on top.
 *   r: rock hex   moss: vegetation hex (null = bare)   ember: glow hex
 */
function cave(name, r, moss, ember) {
  const rk = mat(r)
  const mound = [3, 98, 6, 62, 18, 36, 42, 15, 80, 7, 118, 15, 142, 36, 154, 62, 157, 98]

  // Lumps around the rim so the silhouette is rock, not a dome.
  const lumps = [[22, 44, 14, 11], [48, 24, 15, 10], [84, 13, 17, 9], [120, 20, 15, 10], [143, 44, 14, 11], [10, 72, 10, 14], [151, 74, 9, 14]]

  const faces = [
    ...lumps.map(([x, y, rx, ry]) => ellipse(x, y, rx, ry, x < 80 ? rk.lit : rk.mid)),
    poly(mound, rk.lit),
    // Light from the upper left: left-hand facets lit, right-hand ones shaded.
    clip(mound,
      poly([0, 0, 80, 0, 56, 100, 0, 100], rk.hi),
      poly([80, 0, 160, 0, 160, 100, 104, 100], rk.mid),
      poly([118, 15, 160, 40, 160, 100, 130, 100], rk.dark),
      // Strata that follow the hill's curve.
      line(6, 70, 54, 62, rk.dark, 1), line(54, 62, 100, 66, rk.dark, 1), line(100, 66, 154, 58, rk.deep, 1),
      line(10, 52, 44, 40, rk.mid, 1), line(44, 40, 96, 30, rk.mid, 1), line(96, 30, 146, 44, rk.dark, 1),
      line(26, 30, 60, 22, rk.mid, 1), line(60, 22, 96, 16, rk.dark, 1)),
    // A few big blocks breaking the silhouette.
    ellipse(22, 86, 13, 10, rk.hi), ellipse(22, 90, 13, 6, rk.lit),
    ellipse(140, 88, 13, 9, rk.mid), ellipse(140, 92, 13, 5, rk.dark),
    ellipse(34, 52, 9, 6, rk.hi), ellipse(124, 46, 10, 7, rk.mid),
    ellipse(70, 26, 12, 6, rk.hi), ellipse(100, 22, 10, 5, rk.lit),
  ]

  const mouth = [
    poly([48, 98, 48, 66, 54, 52, 80, 42, 106, 52, 112, 66, 112, 98], "I"),
    // Ember-lit depth.
    ellipse(80, 90, 22, 9, tone(ember, 0.5)), ellipse(80, 91, 14, 5, ember), ellipse(80, 92, 7, 3, "K"),
    // Stalactites hanging from the arch.
    poly([62, 49, 65, 62, 68, 47], rk.dark), poly([76, 44, 79, 58, 82, 44], rk.mid),
    poly([90, 45, 93, 60, 96, 46], rk.dark), poly([100, 50, 102, 58, 104, 51], rk.mid),
    // Timber frame: two posts, a lintel and a stone sill.
    rect(44, 62, 5, 36, WOOD.mid), rect(44, 62, 2, 36, WOOD.lit), rect(47, 62, 2, 36, WOOD.dark),
    rect(111, 62, 5, 36, WOOD.mid), rect(111, 62, 2, 36, WOOD.lit), rect(114, 62, 2, 36, WOOD.dark),
    rect(40, 56, 80, 7, WOOD.lit), rect(40, 60, 80, 3, WOOD.mid), rect(40, 62, 80, 1, WOOD.deep),
    rect(40, 56, 80, 1, tone("#a07a52", 1)),
    rect(42, 55, 4, 9, IRON.lit), rect(114, 55, 4, 9, IRON.lit),
    rect(36, 96, 88, 4, rk.mid), rect(36, 96, 88, 1, rk.hi), rect(30, 99, 100, 1, rk.deep),
  ]

  // Torches, one each side of the mouth.
  const torch = (x) => [
    line(x, 62, x, 82, WOOD.dark, 2), rect(x - 2, 56, 5, 7, "#3a3a40"),
    ellipse(x, 53, 3, 5, "J"), ellipse(x, 52, 2, 3, "K"), px(x, 48, "K"),
  ]

  const growth = moss
    ? [
        (c) => {
          const rnd = c.rng(7)
          const dark = tone(moss, 0.7)
          const light = tone(moss, 1.25)
          // Scrub along the top of the rock: find each column's first rock pixel.
          for (let x = 4; x < 156; x++) {
            let y = 0
            while (y < 70 && !c.is(x, y, "*")) y++
            if (y >= 70 || rnd() > 0.45) continue
            const h = 2 + Math.floor(rnd() * 3)
            c.rect(x, y - h + 1, 1, h + 1, rnd() < 0.5 ? moss : light)
            if (rnd() < 0.5) c.rect(x + 1, y - h + 2, 1, h, dark)
          }
        },
      ]
    : []

  sprite(name, { w: 160, h: 100, outline: "k" },
    ...faces, ...mouth, ...torch(38), ...torch(122), ...growth,
    glow("K", { r: 7, strength: 0.5 }), glow("J", { r: 11, strength: 0.5 }))
}

cave("str_cave_light", "#9a9a92", "#5fa04a", "#e8965a")
cave("str_cave_fire", "#c89a68", "#b8a050", "#f0a050")
cave("str_cave_earth", "#8e867a", "#6a8a4a", "#e8965a")
cave("str_cave_spirit", "#7e8a96", "#8aaa88", "#d8c898")
cave("str_cave_water", "#6c7e84", "#4a9a8a", "#9ad0c8")
cave("str_cave_shadow", "#4a4046", null, "#e0523a")

// ---------------------------------------------------------------- houses

/**
 * A two-storey-feeling cottage, front-on: walls with courses, a pitched or flat
 * roof, a chimney, an arched door with studs and a step, two shuttered windows
 * with flower boxes, and barrels and a crate against the wall.
 *   wall / roof: hex   roofStyle: thatch | tile | slate | flat | ruin
 *   shutter / door: hex   trim: timber-frame hex (null = none)
 *   awning: stripe hex (null = none)   flowers: hex of the window boxes
 *   extra: nets | sign | vines | none
 */
function house(name, o) {
  const wl = mat(o.wall)
  const rf = mat(o.roof)
  const sh = mat(o.shutter)
  const dr = mat(o.door)
  const flat = o.roofStyle === "flat"
  const ruin = o.roofStyle === "ruin"

  // --- walls
  const wallTop = flat ? 24 : 50
  const walls = [
    rect(10, wallTop, 84, 98 - wallTop, wl.lit),
    rect(10, wallTop, 8, 98 - wallTop, wl.hi),
    rect(86, wallTop, 8, 98 - wallTop, wl.mid),
    // Courses: offset stone/brick joints, or plank lines for timber walls.
    (c) => {
      const rows = o.planks ? 0 : 1
      for (let y = wallTop + 4; y < 92; y += 6) {
        c.hline(10, y, 84, wl.mid)
        if (rows) for (let x = 10 + (((y - wallTop) / 6) % 2) * 6; x < 94; x += 12) c.vline(x, y, 5, wl.mid)
      }
      if (o.planks) for (let x = 14; x < 94; x += 8) c.vline(x, wallTop, 98 - wallTop, wl.mid)
    },
    // Plinth.
    rect(8, 92, 88, 6, wl.dark), rect(8, 92, 88, 1, wl.hi),
  ]

  const frame = o.trim
    ? [
        rect(10, wallTop, 84, 3, o.trim), rect(10, 92, 84, 2, o.trim),
        rect(10, wallTop, 3, 44, o.trim), rect(91, wallTop, 3, 44, o.trim),
        rect(50, wallTop, 3, 44, o.trim),
        line(13, wallTop + 3, 50, 70, o.trim), line(91, wallTop + 3, 53, 70, o.trim),
      ]
    : []

  // --- roof
  let roof = []
  if (flat) {
    roof = [
      rect(6, 18, 92, 10, rf.lit), rect(6, 18, 92, 2, rf.hi), rect(6, 26, 92, 2, rf.deep),
      rect(6, 10, 92, 8, wl.hi), rect(6, 10, 92, 2, wl.hi),
      // Crenellated parapet.
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => rect(8 + i * 12, 6, 8, 5, wl.hi)),
      rect(6, 10, 92, 1, wl.mid),
    ]
  } else {
    const slope = [2, 56, 22, 16, 82, 16, 102, 56]
    roof = [
      poly(slope, rf.lit),
      clip(slope,
        poly([0, 0, 52, 0, 52, 60, 0, 60], rf.hi),
        poly([52, 0, 104, 0, 104, 60, 52, 60], rf.mid),
        ...(o.roofStyle === "thatch"
          ? [(c) => {
              const rnd = c.rng(3)
              for (let i = 0; i < 160; i++) {
                const x = 4 + Math.floor(rnd() * 96)
                const y = 17 + Math.floor(rnd() * 38)
                c.vline(x, y, 3 + Math.floor(rnd() * 3), rnd() < 0.5 ? rf.dark : rf.hi)
              }
              for (let y = 24; y < 56; y += 9) c.hline(0, y, 104, rf.deep)
            }]
          : [(c) => {
              // Tile / slate courses with offset seams.
              for (let y = 21, row = 0; y < 56; y += 6, row++) {
                c.hline(0, y, 104, rf.deep)
                for (let x = (row % 2) * 7; x < 104; x += 14) c.vline(x, y + 1, 5, rf.dark)
              }
            }])),
      // Eave and ridge.
      rect(0, 55, 104, 3, rf.dark), rect(0, 55, 104, 1, rf.hi),
      rect(22, 14, 60, 3, rf.hi), rect(22, 16, 60, 1, rf.deep),
    ]
    if (ruin) {
      // Collapsed corner: the roof is gone and the rafters show.
      roof.push(
        poly([56, 14, 86, 14, 100, 58, 70, 58, 62, 36], "_"),
        line(60, 18, 92, 56, WOOD.dark, 2), line(70, 16, 100, 56, WOOD.dark, 2), line(66, 38, 80, 24, WOOD.deep, 2))
    }
  }

  const chimney = flat
    ? []
    : [
        rect(70, 4, 11, 22, wl.mid), rect(70, 4, 4, 22, wl.hi), rect(68, 3, 15, 3, wl.dark),
        rect(72, 1, 7, 3, "#2a2226"),
        ...(o.smoke === false ? [] : [circ(75, -1, 3, "#c9c9c9"), circ(79, -4, 3, "#dcdcdc")]),
      ]

  // --- door, windows
  const lit = o.lit ?? "F"
  const door = [
    // Arch of stone around the door.
    rect(41, 66, 22, 32, wl.dark), ellipse(52, 68, 11, 9, wl.dark),
    rect(43, 68, 18, 30, dr.lit), ellipse(52, 69, 9, 8, dr.lit),
    rect(43, 68, 9, 30, dr.hi), rect(55, 68, 6, 30, dr.mid),
    line(52, 62, 52, 98, dr.deep),
    rect(43, 76, 18, 2, dr.deep), rect(43, 86, 18, 2, dr.deep),
    px(46, 80, "#c8b060"), px(46, 90, "#c8b060"), px(58, 80, "#c8b060"), px(58, 90, "#c8b060"),
    rect(56, 84, 3, 3, "#d8c070"),
    // Step.
    rect(38, 96, 28, 3, wl.hi), rect(38, 98, 28, 1, wl.deep),
  ]

  const window = (x) => [
    rect(x - 2, 62, 24, 20, wl.dark),
    rect(x, 64, 20, 16, ruin ? "#3a1a14" : lit),
    ...(ruin ? [rect(x + 3, 70, 14, 8, "J"), rect(x + 6, 74, 8, 4, "K")] : []),
    rect(x + 9, 64, 2, 16, wl.dark), rect(x, 71, 20, 2, wl.dark),
    // Shutters, open against the wall.
    rect(x - 7, 63, 5, 18, sh.lit), rect(x - 7, 63, 2, 18, sh.hi), line(x - 5, 66, x - 5, 78, sh.dark),
    rect(x + 22, 63, 5, 18, sh.mid), rect(x + 25, 63, 2, 18, sh.dark), line(x + 24, 66, x + 24, 78, sh.deep),
    // Window box with blooms.
    rect(x - 1, 82, 22, 5, WOOD.mid), rect(x - 1, 82, 22, 1, WOOD.lit),
    ...(o.flowers
      ? [(c) => {
          const rnd = c.rng(x)
          for (let i = 0; i < 9; i++) {
            const fx = x + Math.floor(rnd() * 19)
            c.px(fx, 80 + Math.floor(rnd() * 2), "#4f8a3f")
            c.px(fx, 79, rnd() < 0.6 ? o.flowers : "#f4f0e0")
          }
        }]
      : []),
  ]

  const awning = o.awning
    ? [
        poly([34, 58, 70, 58, 74, 68, 30, 68], o.awning),
        ...[0, 1, 2, 3, 4, 5].map((i) => poly([34 + i * 6, 58, 40 + i * 6, 58, 41 + i * 7 - 3, 68, 35 + i * 7 - 3, 68].map((v, k) => v), i % 2 ? "#f1e8d4" : o.awning)),
        rect(30, 67, 44, 2, tone(o.awning, 0.7)),
      ]
    : []

  const extras = {
    sign: [
      line(88, 54, 88, 70, IRON.dark), rect(84, 52, 14, 3, IRON.dark),
      rect(88, 56, 11, 9, WOOD.lit), box(88, 56, 11, 9, WOOD.deep), circ(93, 60, 2, "#c8a050"),
    ],
    nets: [
      line(86, 62, 96, 90, "#c9bd96"), line(94, 62, 86, 90, "#c9bd96"), line(90, 62, 90, 90, "#c9bd96"),
      line(84, 72, 98, 72, "#c9bd96"), line(84, 82, 98, 82, "#c9bd96"),
      line(4, 60, 4, 92, WOOD.dark, 2), line(14, 60, 14, 92, WOOD.dark, 2),
      ...[0, 1, 2].map((i) => ellipse(9, 68 + i * 8, 3, 1, "#a8b8c0")),
    ],
    vines: [
      (c) => {
        const rnd = c.rng(9)
        for (let i = 0; i < 70; i++) {
          const x = 10 + Math.floor(rnd() * 12)
          const y = wallTop + Math.floor(rnd() * 44)
          c.rect(x, y, 2, 2, rnd() < 0.5 ? "#3f6b3a" : "#5a8a46")
        }
      },
    ],
    soot: [
      (c) => {
        const rnd = c.rng(13)
        for (let i = 0; i < 60; i++) {
          const x = 10 + Math.floor(rnd() * 84)
          const y = wallTop + Math.floor(rnd() * 40)
          c.vline(x, y, 2 + Math.floor(rnd() * 8), "#241d20")
        }
      },
    ],
    none: [],
  }

  sprite(name, { w: 104, h: 104, outline: "k" },
    ...walls, ...frame, ...roof, ...chimney,
    ...door, ...window(18), ...window(66), ...awning,
    ...(extras[o.extra ?? "none"] ?? []),
    // Things standing against the wall.
    stamp("_barrel", 0, 84), stamp("_crate", 88, 86), stamp("_pot", 30, 90), stamp("_urn", 92, 76),
    glow("F", { r: 6, strength: 0.4 }), glow("J", { r: 5, strength: 0.45 }))
}

house("str_house_light", {
  wall: "#e8e0cc", roof: "#c8a85a", roofStyle: "thatch", shutter: "#4f7fb8", door: "#8a5a38",
  flowers: "#e87ea8", extra: "vines",
})
house("str_house_fire", {
  wall: "#d8b480", roof: "#c4986a", roofStyle: "flat", shutter: "#a8452f", door: "#6e4a2c",
  awning: "#b8453a", flowers: null, extra: "none", smoke: false,
})
house("str_house_earth", {
  wall: "#d9c9a6", roof: "#9a4a3a", roofStyle: "tile", shutter: "#3f6a8a", door: "#6b4a2c",
  trim: "#5a3e28", flowers: "#e8c04a", extra: "sign",
})
house("str_house_spirit", {
  wall: "#9a9a92", roof: "#5e6a76", roofStyle: "slate", shutter: "#5a7a5a", door: "#7a5a3a",
  flowers: "#b8a0e0", extra: "vines",
})
house("str_house_water", {
  wall: "#c9b690", roof: "#4a7a82", roofStyle: "tile", shutter: "#3f7fb0", door: "#6a5236",
  planks: true, flowers: "#f0f0f0", extra: "nets",
})
house("str_house_shadow", {
  wall: "#54484c", roof: "#3a3238", roofStyle: "ruin", shutter: "#2a2226", door: "#2e2420",
  flowers: null, extra: "soot", smoke: false,
})

sheet("structures", [
  "str_tent_light", "str_tent_fire", "str_tent_earth", "str_tent_spirit", "str_tent_water", "str_tent_shadow",
  "str_cave_light", "str_cave_fire", "str_cave_earth", "str_cave_spirit", "str_cave_water", "str_cave_shadow",
  "str_house_light", "str_house_fire", "str_house_earth", "str_house_spirit", "str_house_water", "str_house_shadow",
], { pad: 1 })
