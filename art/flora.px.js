// Non-solid flora and props, built with pxl (https://github.com/crsolver/claude-pxl).
// One shared sheet for every zone; client/world/flora.js decides which of
// these grow where (per theme, per terrain). They're scenery you walk past —
// the server knows nothing about them — drawn as instanced billboards that
// sway in the wind (client/world/billboards.js).
//
// `decal_*` frames are different: they're stamped flat into the ground
// texture rather than standing up.
//
// Build: npm run art:flora (from the repo root).

pal({
  k: "#16140f", O: "#1b2a19",                              // outline, plant outline
  a: "#5a9a44", b: "#437a35", c: "#2d5a28", d: "#7cba55",  // leaf light/mid/dark/highlight
  e: "#c0a352", f: "#8f7a38", g: "#dcc477",                // dry grass mid/dark/light
  h: "#4a3f4d", i: "#332b38", j: "#6a5c70",                // dead growth mid/dark/light
  l: "#54a05e", m: "#3e8049", n: "#2d5f38", o: "#ec9fbc",  // cactus light/mid/dark, cactus flower
  p: "#ea88ac", q: "#f4ecf2", r: "#f0dd6e", s: "#a07ad8",  // flowers pink/white/yellow/violet
  t: "#e8664a", u: "#d8483f", v: "#f4efe4", w: "#a98763",  // flower red, mushroom cap/spot, brown cap
  x: "#7a5a3c", y: "#9aa0a3", z: "#7d8285", A: "#5c6164",  // stem, rock light/mid/dark
  B: "#cdbf9c", C: "#8a8378", D: "#7a5535", E: "#5a3d24",  // sand rock light/mid, wood light/dark
  F: "#a07848", G: "#6b6f7c", H: "#4b4f5c", I: "#ffd06e",  // wood highlight, stone, dark stone, lamp light
  J: "#e8965a", K: "#e05a46", L: "#b878ee", M: "#e8e1cd",  // ember, coal, crystal glow, bone
  N: "#bfb69c", P: "#d8b44a", Q: "#b08f32", R: "#2f2b2c",  // bone shade, hay light/dark, iron
  S: "#3f8a4c", T: "#f2b6d0", U: "#86a04e", V: "#d8c97c",  // lily pad, lily flower, reed, reed light
  W: "#a174cc", X: "#7a4f9e", Y: "#b0623a", Z: "#8a4828",  // heather light/dark, pot light/dark
})

// ---------------------------------------------------------------- grass & flowers

function tuft(name, dark, mid, light) {
  sprite(name, { w: 14, h: 11 },
    poly([1, 11, 3, 3, 5, 11], dark),
    poly([4, 11, 7, 0, 10, 11], mid),
    poly([9, 11, 12, 4, 13, 11], dark),
    line(7, 10, 7, 2, light), line(4, 10, 3, 5, light))
}
tuft("tuft_lush", "c", "b", "d")
tuft("tuft_dry", "f", "e", "g")
tuft("tuft_dead", "i", "h", "j")

function tallGrass(name, dark, mid, light) {
  sprite(name, { w: 14, h: 20 },
    poly([0, 20, 2, 6, 4, 20], dark),
    poly([3, 20, 5, 2, 8, 20], mid),
    poly([6, 20, 9, 0, 11, 20], dark),
    poly([9, 20, 12, 7, 14, 20], mid),
    line(5, 18, 5, 4, light), line(9, 18, 9, 3, light))
}
tallGrass("grass_tall", "c", "b", "d")
tallGrass("grass_tall_dry", "f", "e", "g")

function flowerPatch(name, petal, centre, leafDark, leafMid) {
  sprite(name, { w: 14, h: 13 },
    poly([1, 13, 3, 6, 5, 13], leafDark),
    poly([5, 13, 7, 5, 10, 13], leafMid),
    poly([9, 13, 12, 7, 13, 13], leafDark),
    line(3, 6, 3, 2, leafMid), line(7, 5, 7, 1, leafMid), line(12, 7, 11, 3, leafMid),
    circ(3, 2, 2, petal), px(3, 2, centre),
    circ(7, 1, 2, petal), px(7, 1, centre),
    circ(11, 3, 2, petal), px(11, 3, centre))
}
flowerPatch("flowers_yellow", "r", "J", "c", "b")
flowerPatch("flowers_pink", "p", "r", "c", "b")
flowerPatch("flowers_white", "q", "r", "c", "b")
flowerPatch("flowers_violet", "s", "r", "c", "b")
flowerPatch("flowers_red", "t", "r", "c", "b")
flowerPatch("flowers_dry", "g", "f", "f", "e")

// ---------------------------------------------------------------- bushes & ferns

function fern(name, dark, mid, light) {
  sprite(name, { w: 22, h: 16 },
    poly([11, 16, 2, 6, 5, 4, 11, 12], dark),
    poly([11, 16, 20, 6, 17, 4, 11, 12], dark),
    poly([11, 16, 6, 1, 9, 0, 12, 12], mid),
    poly([11, 16, 16, 1, 13, 0, 10, 12], mid),
    poly([11, 16, 9, 3, 13, 3], light),
    line(11, 15, 11, 5, light))
}
fern("fern", "c", "b", "d")
fern("fern_dark", "n", "c", "b")

function bush(name, dark, mid, light, hi) {
  sprite(name, { w: 24, h: 19, outline: "O" },
    circ(12, 11, 8, mid),
    circ(6, 12, 5, dark), circ(18, 12, 5, dark),
    circ(9, 7, 5, mid), circ(15, 8, 4, mid),
    noise(2, 3, 20, 14, dark, 0.14, 3),
    circ(8, 6, 3, light), circ(14, 5, 2, hi))
}
bush("bush_round", "c", "b", "a", "d")
bush("bush_lush", "n", "c", "b", "a")

function bushFlowering(name, petal) {
  sprite(name, { w: 24, h: 19, outline: "O" },
    circ(12, 11, 8, "b"),
    circ(6, 12, 5, "c"), circ(18, 12, 5, "c"),
    circ(9, 7, 5, "b"), circ(15, 8, 4, "b"),
    noise(2, 3, 20, 14, "c", 0.14, 3),
    circ(8, 6, 3, "a"),
    px(6, 7, petal), px(10, 4, petal), px(14, 6, petal), px(17, 10, petal), px(9, 11, petal),
    px(13, 12, petal), px(5, 12, petal), px(18, 13, petal), px(12, 8, petal))
}
bushFlowering("bush_pink", "p")
bushFlowering("bush_white", "q")
bushFlowering("bush_yellow", "r")

sprite("bush_dry", { w: 24, h: 19, outline: "k" },
  circ(12, 11, 8, "e"),
  circ(6, 12, 5, "f"), circ(18, 12, 5, "f"),
  circ(9, 7, 5, "e"), circ(15, 8, 4, "e"),
  noise(2, 3, 20, 14, "f", 0.25, 6),
  circ(8, 6, 3, "g"),
  line(3, 3, 7, 7, "f"), line(21, 2, 16, 7, "f"), line(12, 0, 12, 5, "f"))

sprite("bush_dead", { w: 24, h: 20, outline: "k" },
  line(12, 19, 12, 8, "i"), line(12, 14, 4, 6, "i"), line(12, 12, 20, 3, "i"),
  line(12, 9, 8, 1, "i"), line(12, 10, 16, 0, "i"), line(4, 6, 1, 4, "i"),
  line(20, 3, 23, 2, "i"), line(8, 1, 6, 0, "i"),
  px(4, 5, "j"), px(20, 4, "j"))

sprite("hedge", { w: 32, h: 18, outline: "O" },
  rect(1, 8, 30, 9, "c"),
  circ(5, 8, 5, "b"), circ(11, 7, 5, "b"), circ(17, 8, 5, "b"), circ(23, 7, 5, "b"), circ(28, 8, 4, "b"),
  rect(1, 10, 30, 7, "b"),
  noise(1, 3, 30, 14, "c", 0.16, 2),
  circ(6, 6, 2, "a"), circ(18, 6, 2, "a"), circ(25, 5, 2, "d"),
  rect(1, 15, 30, 2, "c"))

// ---------------------------------------------------------------- mushrooms, reeds, cacti

function mushrooms(name, cap, spot, stem) {
  sprite(name, { w: 14, h: 11, outline: "k" },
    rect(3, 6, 2, 5, stem), rect(9, 7, 2, 4, stem),
    ellipse(4, 5, 4, 3, cap), ellipse(10, 6, 3, 2, cap),
    px(3, 4, spot), px(5, 5, spot), px(10, 5, spot))
}
mushrooms("mushrooms_red", "u", "v", "v")
mushrooms("mushrooms_brown", "w", "N", "N")
mushrooms("mushrooms_glow", "L", "v", "N")

sprite("reeds", { w: 14, h: 28 },
  line(3, 28, 2, 4, "U"), line(6, 28, 7, 0, "U"), line(9, 28, 11, 6, "U"), line(12, 28, 13, 10, "b"),
  line(4, 28, 4, 8, "V"), line(8, 28, 9, 3, "V"),
  rect(1, 2, 2, 5, "E"), rect(6, 0, 2, 5, "E"), rect(10, 5, 2, 5, "E"))

sprite("cactus_tall", { w: 18, h: 30, outline: "O" },
  rect(7, 4, 5, 26, "l"), rect(10, 4, 2, 26, "m"),
  rect(2, 12, 5, 3, "l"), rect(2, 6, 3, 8, "l"), rect(2, 6, 1, 8, "m"),
  rect(12, 16, 5, 3, "l"), rect(14, 9, 3, 9, "l"), rect(16, 9, 1, 9, "m"),
  circ(9, 3, 2, "o"),
  px(8, 10, "n"), px(10, 16, "n"), px(8, 22, "n"), px(10, 26, "n"))

sprite("cactus_barrel", { w: 16, h: 13, outline: "O" },
  ellipse(8, 7, 6, 5, "l"), rect(9, 3, 3, 8, "m"),
  px(5, 5, "n"), px(8, 8, "n"), px(11, 6, "n"), px(6, 9, "n"),
  circ(8, 2, 2, "o"))

sprite("agave", { w: 24, h: 17, outline: "O" },
  poly([12, 17, 1, 8, 4, 6, 12, 12], "m"),
  poly([12, 17, 23, 8, 20, 6, 12, 12], "m"),
  poly([12, 17, 6, 1, 9, 0, 13, 12], "l"),
  poly([12, 17, 18, 1, 15, 0, 11, 12], "l"),
  poly([12, 17, 10, 3, 14, 3], "n"),
  line(12, 16, 12, 4, "m"))

sprite("thistle", { w: 12, h: 16 },
  line(6, 16, 6, 6, "c"), line(6, 12, 2, 9, "c"), line(6, 11, 10, 8, "c"),
  poly([2, 9, 0, 6, 4, 7], "b"), poly([10, 8, 12, 5, 8, 6], "b"),
  circ(6, 4, 3, "s"), circ(6, 3, 2, "W"), px(6, 1, "q"))

sprite("heather", { w: 16, h: 11 },
  line(3, 11, 3, 5, "c"), line(8, 11, 8, 2, "c"), line(13, 11, 13, 6, "c"),
  circ(3, 4, 2, "W"), circ(8, 2, 2, "X"), circ(13, 5, 2, "W"),
  px(2, 6, "X"), px(9, 5, "W"), px(14, 8, "X"), px(5, 7, "W"))

// ---------------------------------------------------------------- stones, bones, vents

function stone(name, light, mid, dark, w, h) {
  sprite(name, { w, h, outline: "k" },
    poly([1, h - 1, 2, 3, w - 5, 1, w - 1, h - 1], mid),
    poly([2, 3, w - 5, 1, w - 8, 5, 4, 6], light),
    poly([w - 6, h - 1, w - 5, 5, w - 1, h - 1], dark))
}
stone("rock_small", "y", "z", "A", 14, 9)
stone("rock_small_b", "y", "z", "A", 10, 7)
stone("rock_sand", "B", "C", "A", 14, 9)
stone("rock_dark", "j", "h", "i", 14, 9)

sprite("pebbles", { w: 14, h: 6 },
  ellipse(3, 4, 2, 1, "z"), ellipse(8, 3, 2, 1, "y"), ellipse(11, 4, 1, 1, "A"), px(6, 5, "A"))

sprite("bones", { w: 18, h: 8, outline: "k" },
  rect(1, 4, 12, 2, "M"), circ(1, 4, 1, "M"), circ(1, 6, 1, "M"), circ(13, 4, 1, "M"), circ(13, 6, 1, "M"),
  line(4, 3, 9, 0, "N"), line(8, 3, 14, 0, "N"), px(16, 5, "M"))

sprite("skull", { w: 12, h: 10, outline: "k" },
  ellipse(6, 5, 5, 4, "M"), rect(3, 7, 6, 3, "M"),
  px(4, 5, "k"), px(5, 5, "k"), px(7, 5, "k"), px(8, 5, "k"), rect(5, 8, 2, 1, "N"))

sprite("ember_vent", { w: 18, h: 11, outline: "k" },
  poly([1, 10, 3, 4, 8, 1, 14, 3, 17, 10], "i"),
  poly([3, 4, 8, 1, 14, 3, 9, 5], "h"),
  rect(7, 5, 3, 4, "K"), rect(11, 7, 2, 3, "J"), rect(4, 8, 2, 2, "J"),
  glow("K", { r: 5, strength: 0.7 }))

sprite("crystals", { w: 16, h: 20, outline: "k" },
  poly([4, 19, 2, 8, 5, 1, 8, 8, 8, 19], "L"),
  poly([8, 19, 8, 6, 12, 3, 14, 10, 13, 19], "s"),
  poly([5, 1, 8, 8, 4, 7], "q"),
  poly([12, 3, 14, 10, 11, 9], "q"),
  glow("L", { r: 6, strength: 0.65 }))

// ---------------------------------------------------------------- settlement props

sprite("barrel", { w: 13, h: 15, outline: "k" },
  rect(1, 2, 11, 12, "D"), ellipse(6, 2, 5, 2, "F"), ellipse(6, 13, 5, 2, "E"),
  rect(1, 5, 11, 1, "R"), rect(1, 10, 11, 1, "R"),
  rect(3, 3, 1, 10, "F"), rect(9, 3, 1, 10, "E"))

sprite("crate", { w: 15, h: 15, outline: "k" },
  rect(1, 1, 13, 13, "D"), rect(1, 1, 13, 2, "F"), rect(1, 12, 13, 2, "E"),
  line(1, 1, 13, 13, "E"), line(13, 1, 1, 13, "E"),
  rect(1, 1, 2, 13, "E"), rect(12, 1, 2, 13, "E"))

sprite("hay_bale", { w: 18, h: 13, outline: "k" },
  rect(1, 2, 16, 10, "P"), ellipse(9, 2, 8, 2, "P"),
  rect(5, 2, 1, 10, "Q"), rect(12, 2, 1, 10, "Q"),
  noise(1, 2, 16, 10, "Q", 0.2, 8))

sprite("lamp_post", { w: 10, h: 36, outline: "k" },
  rect(4, 10, 2, 26, "R"), rect(2, 33, 6, 3, "R"),
  rect(1, 2, 8, 9, "R"), rect(2, 3, 6, 7, "I"),
  poly([0, 2, 5, -1, 10, 2], "R"),
  glow("I", { r: 9, strength: 0.7 }))

sprite("planter", { w: 16, h: 17, outline: "k" },
  poly([2, 8, 14, 8, 12, 16, 4, 16], "Y"), rect(2, 8, 12, 2, "Z"),
  circ(8, 5, 5, "b"), circ(5, 6, 3, "c"), circ(11, 6, 3, "c"),
  px(6, 3, "p"), px(9, 2, "r"), px(11, 5, "p"), px(4, 5, "q"))

sprite("signpost", { w: 14, h: 22, outline: "k" },
  rect(6, 4, 2, 18, "E"),
  rect(1, 3, 12, 6, "D"), rect(1, 3, 12, 1, "F"),
  px(3, 6, "E"), px(5, 6, "E"), px(8, 6, "E"), px(10, 6, "E"))

sprite("log", { w: 22, h: 9, outline: "k" },
  rect(1, 2, 20, 6, "D"), rect(1, 2, 20, 2, "F"), rect(1, 6, 20, 2, "E"),
  ellipse(1, 5, 1, 3, "F"), px(1, 5, "E"), circ(20, 4, 1, "x"))

sprite("stump", { w: 14, h: 11, outline: "k" },
  rect(1, 3, 12, 7, "D"), ellipse(7, 3, 6, 2, "F"), ellipse(7, 3, 3, 1, "E"),
  rect(2, 5, 1, 5, "F"), rect(10, 5, 1, 5, "E"))

// ---------------------------------------------------------------- ground decals
// Flat marks painted into the ground texture — no outline, small, soft.

sprite("decal_pebbles", { w: 10, h: 6 },
  px(1, 3, "z"), px(2, 3, "y"), px(5, 1, "A"), px(6, 1, "z"), px(7, 4, "y"), px(3, 5, "A"))
sprite("decal_leaves", { w: 10, h: 8 },
  px(1, 2, "b"), px(2, 2, "a"), px(5, 4, "c"), px(6, 4, "b"), px(3, 6, "a"), px(8, 1, "c"), px(8, 6, "b"))
sprite("decal_leaves_dry", { w: 10, h: 8 },
  px(1, 2, "e"), px(2, 2, "g"), px(5, 4, "f"), px(6, 4, "e"), px(3, 6, "g"), px(8, 1, "f"), px(8, 6, "e"))
sprite("decal_flowers", { w: 12, h: 8 },
  px(1, 2, "r"), px(4, 5, "p"), px(7, 1, "q"), px(9, 6, "r"), px(10, 3, "p"), px(3, 7, "q"))
sprite("decal_crack", { w: 14, h: 6 },
  line(0, 2, 5, 3, "i"), line(5, 3, 8, 1, "i"), line(8, 1, 13, 2, "i"), line(5, 3, 6, 5, "i"))
sprite("decal_ripple", { w: 14, h: 5 },
  line(0, 2, 4, 1, "g"), line(4, 1, 8, 2, "g"), line(8, 2, 13, 1, "g"), line(2, 4, 7, 4, "B"))
sprite("decal_ash", { w: 10, h: 6 },
  px(1, 2, "j"), px(2, 2, "h"), px(5, 1, "j"), px(7, 3, "h"), px(4, 4, "i"), px(8, 5, "j"))
sprite("decal_moss", { w: 12, h: 8 },
  ellipse(6, 4, 5, 3, "b"), ellipse(5, 3, 3, 2, "a"), px(9, 5, "c"), px(3, 5, "c"))
sprite("decal_lily", { w: 14, h: 10 },
  ellipse(7, 5, 6, 4, "S"), poly([7, 5, 13, 3, 13, 6], "l"), circ(5, 4, 1, "T"), px(5, 4, "r"))
sprite("decal_ember", { w: 12, h: 6 },
  line(0, 3, 4, 2, "K"), line(4, 2, 8, 4, "J"), line(8, 4, 11, 3, "K"))

sheet("flora", [
  "tuft_lush", "tuft_dry", "tuft_dead", "grass_tall", "grass_tall_dry",
  "flowers_yellow", "flowers_pink", "flowers_white", "flowers_violet", "flowers_red", "flowers_dry",
  "fern", "fern_dark", "bush_round", "bush_lush", "bush_pink", "bush_white", "bush_yellow",
  "bush_dry", "bush_dead", "hedge", "mushrooms_red", "mushrooms_brown", "mushrooms_glow",
  "reeds", "cactus_tall", "cactus_barrel", "agave", "thistle", "heather",
  "rock_small", "rock_small_b", "rock_sand", "rock_dark", "pebbles", "bones", "skull", "ember_vent", "crystals",
  "barrel", "crate", "hay_bale", "lamp_post", "planter", "signpost", "log", "stump",
  "decal_pebbles", "decal_leaves", "decal_leaves_dry", "decal_flowers", "decal_crack",
  "decal_ripple", "decal_ash", "decal_moss", "decal_lily", "decal_ember",
], { pad: 1 })
