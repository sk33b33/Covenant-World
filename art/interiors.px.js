// Interiors — floors, walls and furniture for the inside of tents, houses and
// caves, built with pxl (https://github.com/crsolver/claude-pxl).
//
// Floors are 32x32 ground tiles. Walls are 32x64 "boxes": the client builds
// real 3D wall blocks and wraps these around their faces, so a wall frame is
// what you'd see standing in front of it. Furniture is bottom-anchored
// billboards on their tile, like everything else in the world.
//
// Build: npm run art:interiors (from the repo root).

pal({
  k: "#17110d",
  I: "#0b0809",
  J: "#e8965a", K: "#ffd98a", F: "#ffe08a",
  a: "#97794f", b: "#8a6e46",                  // earth floor speckle
})

function tone(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const ch = (shift) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * k)))
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")
}

const WOOD = { hi: "#a47c50", lit: "#8a6038", mid: "#6e4a2c", dark: "#4e3420", deep: "#3a2616" }

// ---------------------------------------------------------------- floors

// A tent floor: trampled earth with straw and a few stones.
sprite("floor_tent_1", { w: 32, h: 32 },
  rect(0, 0, 32, 32, "#a8895c"),
  noise(0, 0, 32, 32, "a", 0.12, 4),
  (c) => {
    const rnd = c.rng(21)
    for (let i = 0; i < 12; i++) {
      const x = 1 + Math.floor(rnd() * 28)
      const y = 1 + Math.floor(rnd() * 30)
      c.hline(x, y, 2 + Math.floor(rnd() * 3), rnd() < 0.5 ? "#d8c088" : "#c4a468")
    }
    for (let i = 0; i < 3; i++) c.px(2 + Math.floor(rnd() * 28), 2 + Math.floor(rnd() * 28), "#7a6444")
  })
sprite("floor_tent_2", { base: "floor_tent_1" }, noise(0, 0, 32, 32, "b", 0.06, 9))

// A house floor: planks laid end to end with staggered joints and nail heads.
function planks(name, base, offset) {
  sprite(name, { w: 32, h: 32 },
    ...[0, 1, 2, 3].map((i) => rect(0, i * 8, 32, 8, tone(base, i % 2 ? 0.94 : 1.04))),
    ...[0, 1, 2, 3].map((i) => hline(0, i * 8 + 7, 32, tone(base, 0.62))),
    ...[0, 1, 2, 3].map((i) => vline((offset + i * 11) % 32, i * 8, 7, tone(base, 0.62))),
    ...[0, 1, 2, 3].map((i) => hline(2, i * 8 + 3, 10 + (i % 2) * 6, tone(base, 0.84))),
    ...[0, 1, 2, 3].map((i) => px((offset + i * 11) % 32 + 2, i * 8 + 2, tone(base, 0.5))),
    rect(0, 0, 32, 1, tone(base, 1.14)))
}
planks("floor_house_1", "#a87c4c", 6)
planks("floor_house_2", "#9c7244", 19)

// A cave floor: uneven rock with flat slabs, hairline cracks and wet patches.
sprite("floor_cave_1", { w: 32, h: 32 },
  rect(0, 0, 32, 32, "#5a524e"),
  poly([2, 3, 14, 2, 17, 10, 6, 14], "#665e58"), poly([18, 4, 30, 6, 29, 15, 20, 13], "#625a54"),
  poly([4, 18, 16, 17, 18, 28, 6, 29], "#605852"), poly([20, 19, 30, 18, 29, 29, 21, 30], "#686058"),
  line(2, 3, 14, 2, "#3e3834"), line(14, 2, 17, 10, "#3e3834"), line(17, 10, 6, 14, "#3e3834"),
  line(18, 4, 29, 6, "#3e3834"), line(29, 15, 20, 13, "#3e3834"),
  line(6, 18, 16, 17, "#3e3834"), line(16, 17, 18, 28, "#3e3834"),
  line(20, 19, 29, 18, "#3e3834"),
  ellipse(24, 24, 3, 1, "#46586a"), px(8, 8, "#7a726a"), px(23, 9, "#7a726a"), px(10, 23, "#7a726a"))
sprite("floor_cave_2", { base: "floor_cave_1" }, ellipse(8, 22, 4, 2, "#46586a"), px(26, 26, "#7a726a"))

// Rugs: pattern tiles that read as one rug when laid side by side.
sprite("rug_tent", { w: 32, h: 32 },
  rect(0, 0, 32, 32, "#8a3a30"),
  rect(0, 14, 32, 4, "#d8b86a"), rect(0, 0, 32, 2, "#5a2420"), rect(0, 30, 32, 2, "#5a2420"),
  poly([16, 3, 25, 16, 16, 29, 7, 16], "#b4543f"), poly([16, 8, 21, 16, 16, 24, 11, 16], "#d8b86a"),
  px(16, 16, "#8a3a30"))
sprite("rug_house", { w: 32, h: 32 },
  rect(0, 0, 32, 32, "#3f5a84"),
  rect(0, 0, 32, 2, "#d8c890"), rect(0, 30, 32, 2, "#d8c890"),
  poly([16, 3, 27, 16, 16, 29, 5, 16], "#d8c890"), poly([16, 7, 23, 16, 16, 25, 9, 16], "#8a3a30"),
  poly([16, 11, 19, 16, 16, 21, 13, 16], "#d8c890"),
  px(2, 8, "#d8c890"), px(30, 8, "#d8c890"), px(2, 24, "#d8c890"), px(30, 24, "#d8c890"))

// The doormat: a woven mat on a worn stone threshold.
sprite("door_mat", { w: 32, h: 32 },
  rect(0, 0, 32, 32, "#8a8074"),
  rect(4, 6, 24, 20, "#c4a468"), box(4, 6, 24, 20, "#7a5e38"),
  ...[0, 1, 2, 3, 4].map((i) => hline(6, 9 + i * 4, 20, "#a88848")),
  rect(0, 28, 32, 4, "#a89c8c"), rect(0, 28, 32, 1, "#cfc4b2"))

sheet("floors", [
  "floor_tent_1", "floor_tent_2", "floor_house_1", "floor_house_2", "floor_cave_1", "floor_cave_2",
  "rug_tent", "rug_house", "door_mat",
], { pad: 1 })

// ---------------------------------------------------------------- walls (32x64)
// Each is what you see standing in front of it: darker near the floor where
// the room's light doesn't reach, a trim at the top, and the material's own
// structure — never random speckle.

/** Vertical light falloff: a few flat bands, darkest at the foot. */
function falloff(base, w, h) {
  return [0, 1, 2, 3].map((i) => rect(0, Math.floor((h / 4) * i), w, Math.ceil(h / 4), tone(base, [1.06, 1.0, 0.92, 0.82][i])))
}

// Canvas on ribs: panels with seams, a drape line, and a weighted hem.
sprite("wall_tent", { w: 32, h: 64 },
  ...falloff("#cdb98a", 32, 64),
  vline(0, 0, 64, "#8e7a4e"), vline(16, 0, 64, "#a8935f"), vline(31, 0, 64, "#8e7a4e"),
  ...[0, 1].map((i) => line(8 + i * 16, 4, 6 + i * 16, 52, tone("#cdb98a", 0.86))),
  rect(0, 0, 32, 5, "#7a5e38"), rect(0, 4, 32, 1, "#4e3a22"),
  rect(0, 56, 32, 8, "#8a3a30"), rect(0, 56, 32, 1, "#5a2420"), rect(0, 60, 32, 1, "#d8b86a"),
  line(0, 6, 31, 6, "#9a8458"))

// Plaster between timber: a beam top and bottom, a post at each edge, and plank wainscot below.
sprite("wall_house", { w: 32, h: 64 },
  ...falloff("#dccfb2", 32, 64),
  line(4, 12, 28, 40, "#c8b896"),
  rect(0, 0, 32, 6, WOOD.mid), rect(0, 0, 32, 1, WOOD.hi), rect(0, 5, 32, 1, WOOD.deep),
  rect(0, 6, 3, 40, WOOD.lit), rect(29, 6, 3, 40, WOOD.mid),
  rect(0, 44, 32, 20, WOOD.lit),
  ...[0, 1, 2, 3].map((i) => vline(i * 8 + 4, 46, 18, WOOD.dark)),
  rect(0, 44, 32, 2, WOOD.hi), rect(0, 46, 32, 1, WOOD.deep),
  rect(0, 60, 32, 4, WOOD.dark))

// Cave rock: layered strata that drop away into shadow, with a cracked face.
sprite("wall_cave", { w: 32, h: 64 },
  ...falloff("#6a625c", 32, 64),
  poly([0, 8, 14, 6, 32, 10, 32, 15, 14, 12, 0, 14], "#7a726a"),
  poly([0, 26, 20, 24, 32, 27, 32, 33, 18, 31, 0, 33], "#5a524c"),
  poly([0, 44, 12, 42, 32, 46, 32, 52, 14, 49, 0, 51], "#4e4642"),
  line(7, 14, 10, 24, "#3e3834"), line(10, 24, 8, 34, "#3e3834"), line(23, 33, 20, 44, "#3e3834"),
  line(20, 44, 24, 54, "#3e3834"),
  rect(0, 0, 32, 3, "#8a8278"))

// Tops of walls, seen from above.
sprite("cap_tent", { w: 32, h: 32 }, rect(0, 0, 32, 32, "#7a5e38"), rect(0, 0, 32, 2, "#9a7e52"), vline(16, 0, 32, "#5e4628"))
sprite("cap_house", { w: 32, h: 32 }, rect(0, 0, 32, 32, "#8a6038"), rect(0, 0, 32, 2, "#a47c50"), ...[0, 1, 2, 3].map((i) => hline(0, i * 8 + 7, 32, "#4e3420")))
sprite("cap_cave", { w: 32, h: 32 }, rect(0, 0, 32, 32, "#7a726a"), poly([2, 2, 16, 1, 18, 14, 4, 16], "#8a8278"), poly([18, 16, 30, 14, 31, 30, 20, 31], "#6a625c"), line(18, 14, 4, 16, "#4e4642"))

sheet("walls", ["wall_tent", "wall_house", "wall_cave", "cap_tent", "cap_house", "cap_cave"], { pad: 1 })

// ---------------------------------------------------------------- furniture
// Bottom-anchored on their tile; the tile is 32 wide.

sprite("furn_bed", { w: 30, h: 30, outline: "k" },
  rect(2, 4, 26, 24, WOOD.mid), rect(2, 4, 26, 3, WOOD.lit),
  rect(4, 9, 22, 17, "#b44a3a"), rect(4, 9, 22, 3, "#d4685a"), rect(4, 22, 22, 4, "#8a3428"),
  rect(5, 10, 20, 6, "#efe6d0"), rect(5, 10, 20, 1, "#ffffff"),
  rect(2, 26, 4, 4, WOOD.dark), rect(24, 26, 4, 4, WOOD.dark))

sprite("furn_bed_tent", { w: 30, h: 16, outline: "k" },
  rect(1, 2, 28, 12, "#8a7a5a"), rect(1, 2, 28, 2, "#a89870"),
  rect(3, 4, 24, 9, "#5a7a9a"), rect(3, 4, 24, 2, "#7a9aba"), rect(3, 10, 24, 3, "#46647c"),
  rect(4, 5, 8, 5, "#efe6d0"))

sprite("furn_table", { w: 32, h: 28, outline: "k" },
  rect(0, 4, 32, 7, WOOD.hi), rect(0, 4, 32, 1, "#c8a070"), rect(0, 10, 32, 2, WOOD.deep),
  rect(2, 12, 4, 15, WOOD.dark), rect(26, 12, 4, 15, WOOD.dark),
  ellipse(10, 6, 4, 2, "#e8e0cc"), ellipse(10, 6, 2, 1, "#c8c0a8"),
  rect(22, 0, 4, 5, "#9a5a3a"), rect(22, 0, 4, 1, "#c87850"))

sprite("furn_table_b", { base: "furn_table" },
  rect(5, 0, 6, 6, "#caa05a"), rect(6, 1, 4, 4, "#e8c878"),
  px(22, 4, "#d8c070"), rect(20, 3, 6, 2, "#e8e0cc"))

sprite("furn_hearth", { w: 32, h: 46, outline: "k" },
  rect(1, 4, 30, 42, "#8a8478"), rect(1, 4, 30, 3, "#a8a296"),
  ...[0, 1, 2, 3, 4, 5].map((i) => hline(1, 10 + i * 6, 30, "#6a645a")),
  rect(1, 0, 30, 5, "#6a645a"),
  rect(6, 16, 20, 30, "#1a1210"), rect(6, 16, 20, 2, "#3a3430"),
  poly([10, 44, 12, 34, 16, 28, 20, 34, 22, 44], "J"), poly([13, 44, 15, 36, 16, 32, 18, 36, 20, 44], "K"),
  rect(8, 42, 16, 4, "#3a2616"), rect(10, 43, 12, 1, "#5a3a22"),
  glow("J", { r: 6, strength: 0.5 }))

sprite("furn_chest", { w: 28, h: 22, outline: "k" },
  rect(2, 8, 24, 13, WOOD.lit), rect(2, 8, 24, 2, WOOD.hi), rect(2, 19, 24, 2, WOOD.dark),
  poly([2, 8, 4, 2, 24, 2, 26, 8], WOOD.mid), rect(4, 2, 20, 1, WOOD.hi),
  rect(5, 2, 3, 19, "#4a4a52"), rect(20, 2, 3, 19, "#4a4a52"),
  rect(12, 9, 5, 5, "#d4aa4a"), rect(13, 11, 3, 3, "#8a6a28"))

sprite("furn_shelf", { w: 30, h: 46, outline: "k" },
  rect(1, 2, 28, 44, WOOD.mid), rect(3, 4, 24, 40, "#2e2016"),
  rect(1, 2, 28, 2, WOOD.hi),
  rect(2, 17, 26, 3, WOOD.lit), rect(2, 31, 26, 3, WOOD.lit),
  // Jars, loaves and books.
  rect(5, 8, 5, 9, "#b4784c"), rect(12, 10, 4, 7, "#8aa0b0"), rect(18, 7, 6, 10, "#c4a060"),
  rect(5, 22, 4, 9, "#9a3a30"), rect(10, 21, 3, 10, "#3f6a8a"), rect(14, 23, 4, 8, "#c8a850"), rect(20, 24, 6, 7, "#d8c898"),
  rect(5, 36, 8, 8, "#caa05a"), rect(16, 37, 8, 7, "#8a6038"), px(20, 40, "#5a3a22"))

sprite("furn_jar", { w: 24, h: 30, outline: "k" },
  ellipse(12, 19, 9, 10, "#b4784c"), rect(7, 5, 10, 6, "#b4784c"), rect(5, 4, 14, 3, "#d49a68"),
  ellipse(9, 17, 3, 6, "#d49a68"), rect(5, 18, 14, 2, "#7a4a30"), rect(11, 22, 8, 2, "#8a5a38"),
  rect(7, 1, 10, 4, "#6e4a2c"))

sprite("furn_fire", { w: 32, h: 28, outline: "k" },
  ...[[2, 18], [8, 22], [16, 23], [23, 20], [26, 15], [5, 14], [21, 14]].map(([x, y]) => ellipse(x + 3, y + 2, 4, 3, "#8a8478")),
  rect(8, 18, 16, 4, "#3a2616"), line(8, 20, 24, 17, "#5a3a22", 2),
  poly([10, 18, 12, 9, 16, 1, 20, 9, 22, 18], "J"), poly([13, 18, 15, 11, 16, 6, 18, 11, 20, 18], "K"),
  glow("J", { r: 7, strength: 0.55 }))

sprite("furn_fire_cave", { base: "furn_fire" },
  line(24, 6, 24, 20, "#3a3a40", 1), line(8, 6, 8, 20, "#3a3a40", 1), line(8, 6, 24, 6, "#3a3a40", 1),
  ellipse(16, 10, 4, 3, "#4a4a52"))

sprite("furn_pillar", { w: 24, h: 42, outline: "k" },
  poly([2, 41, 7, 18, 10, 2, 13, 18, 18, 41], "#7a726a"),
  poly([10, 2, 13, 18, 18, 41, 12, 41], "#5a524c"),
  poly([2, 41, 7, 18, 9, 24, 6, 41], "#8a8278"),
  line(10, 8, 11, 30, "#4e4642"), ellipse(10, 41, 9, 2, "#6a625c"))

sprite("furn_altar", { w: 32, h: 36, outline: "k" },
  rect(2, 14, 28, 22, "#8a8278"), rect(2, 14, 28, 3, "#aaa296"),
  ...[0, 1, 2].map((i) => hline(2, 22 + i * 5, 28, "#6a625a")),
  rect(4, 12, 24, 4, "#e8e0d0"), rect(4, 12, 24, 1, "#ffffff"),
  rect(7, 4, 3, 9, "#efe6d0"), rect(22, 4, 3, 9, "#efe6d0"),
  ellipse(8, 3, 2, 3, "J"), ellipse(8, 3, 1, 2, "K"), ellipse(23, 3, 2, 3, "J"), ellipse(23, 3, 1, 2, "K"),
  rect(13, 9, 7, 4, "#5a3a22"), rect(13, 9, 7, 1, "#c8a050"),
  glow("J", { r: 6, strength: 0.5 }))

// Things hung on the back wall.
sprite("deco_torch", { w: 10, h: 26, outline: "k" },
  line(5, 12, 5, 24, WOOD.dark, 2), rect(2, 10, 7, 4, "#3a3a40"),
  ellipse(5, 6, 3, 5, "J"), ellipse(5, 5, 2, 3, "K"), glow("J", { r: 6, strength: 0.5 }))

sprite("deco_lantern", { w: 12, h: 24, outline: "k" },
  line(6, 0, 6, 8, "#3a3a40"), rect(2, 8, 9, 11, "#caa05a"), rect(3, 10, 7, 7, "F"),
  rect(2, 8, 9, 2, "#3a3a40"), rect(2, 18, 9, 2, "#3a3a40"), glow("F", { r: 6, strength: 0.5 }))

sprite("deco_window", { w: 28, h: 30, outline: "k" },
  rect(2, 2, 24, 26, WOOD.mid), rect(5, 5, 18, 20, "#9ac4e4"), rect(5, 5, 18, 3, "#c4e0f4"),
  rect(13, 5, 2, 20, WOOD.dark), rect(5, 14, 18, 2, WOOD.dark),
  rect(0, 4, 4, 22, "#4f7fb8"), rect(24, 4, 4, 22, "#3f6a98"),
  glow("F", { r: 2, strength: 0.1 }))

sprite("deco_tapestry", { w: 26, h: 32, outline: "k" },
  rect(1, 0, 24, 3, WOOD.dark), rect(3, 3, 20, 26, "#8a3a30"),
  poly([13, 7, 20, 16, 13, 26, 6, 16], "#d8b86a"), poly([13, 11, 17, 16, 13, 22, 9, 16], "#3f5a84"),
  poly([3, 29, 8, 29, 6, 32], "#8a3a30"), poly([10, 29, 16, 29, 13, 32], "#8a3a30"), poly([18, 29, 23, 29, 20, 32], "#8a3a30"))

sheet("furniture", [
  "furn_bed", "furn_bed_tent", "furn_table", "furn_table_b", "furn_hearth", "furn_chest", "furn_shelf",
  "furn_jar", "furn_fire", "furn_fire_cave", "furn_pillar", "furn_altar",
  "deco_torch", "deco_lantern", "deco_window", "deco_tapestry",
], { pad: 1 })
