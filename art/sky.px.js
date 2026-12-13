// Things that fly or swim, built with pxl (https://github.com/crsolver/claude-pxl).
// Each has two wing-beat frames (<name>_1 / <name>_2) except the fish. They're
// purely scenery: client/world/fauna.js flies them over the zone at a height,
// with a shadow on the ground that makes the height readable, and leaps fish
// out of water tiles. The server knows nothing about them and nothing collides
// with them.
//
// Build: npm run art:sky (from the repo root).

pal({
  k: "#1b1410",                                           // outline / body
  a: "#f0dd6e", b: "#e8965a",                             // butterfly yellow wings, spots
  c: "#74b4f2", d: "#3f74c0",                             // butterfly blue
  e: "#f4a8c6", f: "#c95a8a",                             // butterfly pink
  g: "#f6f3ec", h: "#cfc9bb", i: "#e8a33c",               // dove/gull light/shade, beak
  j: "#2b2630", l: "#443c4c", m: "#8e7a5e",               // dark bird feather dark/light, beak/talon
  n: "#4a3a5e", o: "#6e5a8a", p: "#ffcf6a",               // bat body/wing, eye
  q: "#2f9a9a", r: "#bfe8f4", s: "#9ab0bc", t: "#d6e4ea", // dragonfly body/wing, fish dark/belly
})

function butterfly(name, wing, spot, flap) {
  // flap 0 = wings spread, 1 = wings half-closed
  const w = flap ? 3 : 5
  sprite(name, { w: 12, h: 9, outline: "k" },
    poly([6 - 0, 4, 6 - w, 0, 6 - w - 1, 4, 6 - 1, 5], wing),
    poly([6, 4, 6 + w, 0, 6 + w + 1, 4, 6 + 1, 5], wing),
    poly([6 - 1, 5, 6 - w + 1, 8, 6 - 1, 8], spot),
    poly([6 + 1, 5, 6 + w - 1, 8, 6 + 1, 8], spot),
    rect(5, 2, 2, 6, "k"))
}
butterfly("butterfly_y_1", "a", "b", 0)
butterfly("butterfly_y_2", "a", "b", 1)
butterfly("butterfly_b_1", "c", "d", 0)
butterfly("butterfly_b_2", "c", "d", 1)
butterfly("butterfly_p_1", "e", "f", 0)
butterfly("butterfly_p_2", "e", "f", 1)

function bird(name, w, h, body, shade, beak, wingsUp) {
  const half = Math.floor(w / 2)
  const tip = wingsUp ? 0 : h - 1
  const root = wingsUp ? h - 6 : h - 5
  sprite(name, { w, h, outline: "k" },
    poly([half - 1, root + 1, 0, tip, 5, tip, half - 3, root], shade),
    poly([half + 1, root + 1, w - 1, tip, w - 6, tip, half + 3, root], shade),
    ellipse(half, h - 4, 4, 2, body),
    circ(half + 4, h - 5, 2, body),
    px(half + 6, h - 5, beak))
}
bird("dove_1", 16, 10, "g", "h", "i", true)
bird("dove_2", 16, 10, "g", "h", "i", false)
bird("raven_1", 22, 12, "j", "l", "m", true)
bird("raven_2", 22, 12, "j", "l", "m", false)

function bat(name, up) {
  const tip = up ? 0 : 8
  sprite(name, { w: 20, h: 10, outline: "k" },
    poly([10, 5, 1, tip, 4, 6, 6, 4], "o"),
    poly([10, 5, 19, tip, 16, 6, 14, 4], "o"),
    ellipse(10, 5, 2, 3, "n"),
    poly([9, 2, 10, 0, 11, 2], "n"),
    px(9, 4, "p"), px(11, 4, "p"))
}
bat("bat_1", true)
bat("bat_2", false)

function dragonfly(name, up) {
  const y = up ? 0 : 5
  sprite(name, { w: 16, h: 7 },
    line(1, 3, 14, 3, "q"), circ(14, 3, 1, "q"),
    poly([6, 3, 4, y, 8, y, 8, 3], "r"),
    poly([9, 3, 8, y, 12, y, 11, 3], "r"),
    px(14, 2, "k"))
}
dragonfly("dragonfly_1", true)
dragonfly("dragonfly_2", false)

sprite("fish", { w: 11, h: 6, outline: "k" },
  ellipse(5, 3, 4, 2, "s"), poly([8, 3, 11, 0, 11, 6], "s"),
  rect(2, 4, 5, 1, "t"), px(3, 2, "k"))

sheet("sky", [
  "butterfly_y_1", "butterfly_y_2", "butterfly_b_1", "butterfly_b_2", "butterfly_p_1", "butterfly_p_2",
  "dove_1", "dove_2", "raven_1", "raven_2", "bat_1", "bat_2", "dragonfly_1", "dragonfly_2", "fish",
], { pad: 1 })
