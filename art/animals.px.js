// Ambient wildlife, built with pxl (https://github.com/crsolver/claude-pxl).
// One shared sheet across every zone (like characters). Which species live in
// a zone, and where they walk, is server state — see server/src/animals.ts —
// so they're solid: players and animals can't share a tile. This file is only
// the art; species names here must match the ones the server hands out.
//
// Each species has an idle pose plus two walk frames (<name>_walk1/_walk2),
// generated from the same primitives with the legs shifted in diagonal pairs
// (a lifted leg is one pixel shorter), the same trick the player sprite uses.
//
// Build: npm run art:animals (from the repo root).

pal({
  k: "#241f1a",                          // outline
  w: "#f2ece0", x: "#ddd5c5",            // sheep wool / chicken body light/shade
  f: "#2e2721",                          // legs/face/mane, shared dark
  c: "#c9a06a", e: "#b58d54",            // camel coat light/shade
  g: "#a89a86", h: "#8f8270",            // goat coat light/shade
  d: "#8a6a4a", j: "#6f5238",            // dog coat light/shade
  r: "#1c1a22", b: "#e8a33c",            // crow feather, beak/chicken legs
  q: "#d8cfc4", v: "#b9ad9f", p: "#e6a3a8", // rabbit fur light/shade, inner ear
  n: "#a8774a", m: "#8a5f3a", i: "#d9c7a0", // deer coat light/shade, antler/belly
  o: "#7a4a2a", l: "#5c3820",            // horse coat light/shade
  s: "#d0382c",                          // chicken comb
  y: "#5a5a64", z: "#43434c",            // wolf coat light/shade
  a: "#d9772e", t: "#b3571c",            // fox coat light/shade
  u: "#9a8f86", A: "#7a7068",            // donkey coat light/shade
  B: "#6a9a3a", C: "#4a7a28",            // lizard skin light/shade
})
ramps("kxw", "kec", "khg", "kjd", "kvq", "kmn", "klo", "kzy", "kta", "kAu", "kCB")

// Side profile, facing right — client/main.js flips the billboard for a
// left-facing animal rather than needing mirrored frames.

// Legs at the given x positions, swung in diagonal pairs by s pixels; the leg
// swung forward is lifted a pixel so the stride reads at this scale.
function legs(xs, y, w, h, color, s) {
  return xs.map((x, i) => {
    const d = i % 2 === 0 ? s : -s
    return rect(x + d, y, w, d > 0 ? h - 1 : h, color)
  })
}

function sheep(name, s) {
  sprite(name, { w: 36, h: 26, outline: "k" },
    ...legs([6, 14, 20, 27], 18, 3, 7, "f", s),
    ellipse(18, 14, 15, 9, "w"),
    circ(9, 11, 3, "w"), circ(29, 11, 3, "w"), circ(13, 7, 4, "w"), circ(23, 7, 4, "w"),
    shade([3, 6, 30, 16], 1, 0.35),
    circ(32, 13, 5, "f"))
}

function camel(name, s) {
  sprite(name, { w: 44, h: 34, outline: "k" },
    ...legs([8, 16, 26, 34], 24, 3, 8, "f", s),
    ellipse(22, 18, 16, 8, "c"),
    circ(14, 10, 8, "c"),
    rect(33, 4, 4, 18, "c"),
    circ(37, 4, 4, "c"),
    shade([6, 10, 30, 14], 1, 0.35))
}

function goat(name, s) {
  sprite(name, { w: 30, h: 22, outline: "k" },
    ...legs([5, 11, 17, 23], 15, 3, 6, "f", s),
    ellipse(15, 11, 12, 7, "g"),
    circ(25, 8, 5, "g"),
    line(26, 4, 29, 0, "f"), line(23, 4, 21, 0, "f"),
    shade([3, 5, 24, 12], 1, 0.4))
}

function dog(name, s) {
  sprite(name, { w: 26, h: 18, outline: "k" },
    ...legs([4, 9, 14, 19], 12, 2, 5, "j", s),
    ellipse(13, 9, 10, 5, "d"),
    circ(21, 7, 4, "d"),
    poly([24, 4, 26, 1, 25, 6], "j"),
    shade([3, 5, 18, 8], 1, 0.4))
}

function crow(name, s) {
  sprite(name, { w: 20, h: 16, outline: "k" },
    ...legs([8, 12], 13, 1, 3, "f", s),
    ellipse(10, 9, 7, 5, "r"),
    circ(16, 6, 3, "r"),
    poly([18, 5, 20, 6, 18, 7], "b"))
}

function rabbit(name, s) {
  sprite(name, { w: 24, h: 20, outline: "k" },
    ...legs([5, 15], 15, 3, 4, "v", s),
    ellipse(10, 12, 7, 5, "q"),
    circ(18, 10, 4, "q"),
    poly([16, 6, 17, 0, 19, 6], "q"), poly([19, 6, 21, 1, 22, 7], "q"),
    px(17, 3, "p"), px(21, 4, "p"),
    circ(3, 11, 2, "w"),
    shade([3, 6, 18, 12], 1, 0.35))
}

function deer(name, s) {
  sprite(name, { w: 40, h: 34, outline: "k" },
    ...legs([8, 12, 24, 28], 20, 2, 12, "m", s),
    ellipse(18, 16, 13, 6, "n"),
    ellipse(18, 19, 10, 3, "i"),
    rect(28, 6, 4, 12, "n"),
    ellipse(33, 6, 5, 3, "n"),
    line(32, 4, 30, 0, "i"), line(35, 4, 37, 0, "i"),
    poly([5, 12, 2, 10, 5, 15], "i"),
    shade([5, 10, 26, 10], 1, 0.35))
}

function horse(name, s) {
  sprite(name, { w: 46, h: 38, outline: "k" },
    ...legs([8, 12, 26, 30], 23, 3, 13, "l", s),
    ellipse(21, 18, 15, 7, "o"),
    poly([32, 12, 38, 3, 42, 6, 36, 18], "o"),
    ellipse(41, 6, 4, 3, "o"),
    poly([36, 3, 38, 3, 35, 14, 32, 14], "f"),
    poly([6, 14, 0, 24, 3, 26, 8, 18], "f"),
    shade([6, 11, 30, 14], 1, 0.35))
}

function chicken(name, s) {
  sprite(name, { w: 20, h: 18, outline: "k" },
    ...legs([7, 10], 15, 1, 3, "b", s),
    ellipse(8, 11, 6, 5, "w"),
    circ(14, 6, 3, "w"),
    rect(13, 2, 2, 2, "s"),
    poly([17, 6, 19, 7, 17, 8], "b"),
    poly([2, 8, 0, 4, 4, 9], "x"))
}

function wolf(name, s) {
  sprite(name, { w: 42, h: 26, outline: "k" },
    ...legs([8, 12, 24, 28], 17, 3, 8, "z", s),
    ellipse(19, 13, 13, 6, "y"),
    ellipse(33, 10, 5, 4, "y"),
    poly([36, 9, 41, 11, 36, 13], "y"),
    poly([30, 5, 31, 1, 33, 6], "z"),
    poly([6, 10, 0, 6, 2, 13], "y"),
    shade([6, 8, 26, 10], 1, 0.35))
}

function fox(name, s) {
  sprite(name, { w: 36, h: 22, outline: "k" },
    ...legs([9, 13, 22, 26], 15, 2, 6, "t", s),
    poly([7, 10, 0, 3, 2, 14, 9, 15], "a"),
    poly([0, 3, 3, 6, 1, 9], "w"),
    ellipse(17, 11, 10, 5, "a"),
    ellipse(17, 13, 7, 2, "w"),
    circ(28, 9, 4, "a"),
    poly([29, 12, 34, 13, 29, 14], "w"),
    poly([26, 6, 27, 1, 29, 6], "a"), poly([29, 6, 31, 2, 32, 7], "a"),
    px(30, 9, "k"),
    shade([7, 6, 20, 10], 1, 0.35))
}

function cow(name, s) {
  sprite(name, { w: 48, h: 32, outline: "k" },
    ...legs([9, 14, 30, 35], 22, 3, 9, "f", s),
    ellipse(23, 16, 17, 9, "w"),
    ellipse(15, 13, 5, 4, "f"), ellipse(30, 17, 5, 4, "f"), ellipse(22, 21, 3, 2, "f"),
    ellipse(41, 14, 5, 4, "w"), ellipse(44, 16, 3, 2, "p"),
    poly([38, 9, 38, 4, 41, 8], "f"),
    line(40, 10, 42, 6, "i"), line(44, 10, 46, 7, "i"),
    poly([6, 12, 1, 18, 5, 23, 7, 16], "f"),
    shade([6, 8, 34, 16], 1, 0.3))
}

function donkey(name, s) {
  sprite(name, { w: 42, h: 34, outline: "k" },
    ...legs([9, 13, 28, 32], 22, 2, 11, "A", s),
    ellipse(21, 17, 13, 6, "u"),
    poly([31, 14, 36, 6, 40, 9, 35, 18], "u"),
    ellipse(39, 10, 5, 3, "u"), ellipse(42, 11, 2, 2, "i"),
    poly([35, 6, 35, 0, 38, 5], "u"), poly([38, 5, 41, 0, 41, 7], "u"),
    poly([8, 14, 2, 22, 5, 25, 9, 18], "A"),
    shade([8, 11, 26, 12], 1, 0.35))
}

function lizard(name, s) {
  sprite(name, { w: 26, h: 10, outline: "k" },
    ...legs([6, 10, 16, 20], 6, 1, 4, "C", s),
    ellipse(13, 5, 7, 2, "B"),
    poly([6, 5, 0, 8, 6, 7], "B"),
    circ(21, 5, 2, "B"), poly([22, 4, 25, 5, 22, 6], "B"),
    px(21, 4, "k"),
    shade([6, 3, 14, 4], 1, 0.35))
}

const species = { sheep, camel, goat, dog, crow, rabbit, deer, horse, chicken, wolf, fox, cow, donkey, lizard }
const frames = []
const small = new Set(["crow", "rabbit", "chicken", "dog", "lizard"])
for (const [id, build] of Object.entries(species)) {
  const stride = small.has(id) ? 1 : 2
  build(id, 0)
  build(id + "_walk1", stride)
  build(id + "_walk2", -stride)
  frames.push(id, id + "_walk1", id + "_walk2")
}

sheet("animals", frames, { pad: 1 })
