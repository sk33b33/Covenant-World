// Villagers — twelve looks, each with four facings and a two-frame walk cycle,
// built with pxl (https://github.com/crsolver/claude-pxl).
//
// Same 16x24 frame and walk-cycle logic as the player (art/genesis.px.js), so
// everyone stands at one scale: legs and the opposite arm swing against each
// other. A look is a bundle of colours and accessories fed to one drawing
// function, so there is exactly one place the anatomy lives.
//
// The `look` ids here are the ones server/src/npcs.ts hands out.
//
// Build: npm run art:npcs (from the repo root).

pal({ k: "#17110d" })

function tone(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const ch = (shift) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * k)))
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")
}

/**
 * Everything one look needs:
 *   skin, hair, top, legs, boots        base colours
 *   robe: a long garment instead of trousers (hem colour = `hem`)
 *   hat: none | scarf | hood | turban | cap | straw | helmet   (colour = `hatColor`)
 *   beard: false | "short" | "long"
 *   staff: false | "staff" | "spear"     pack: carries a bundle on the back
 *   child: smaller body
 */
const LOOKS = {
  shepherd: { skin: "#dcae82", hair: "#5a3a22", top: "#b08a5c", legs: "#6a5238", boots: "#3e2a1a", hat: "turban", hatColor: "#e8dcc0", beard: "short", staff: "staff" },
  farmer: { skin: "#d4a276", hair: "#3a2a1a", top: "#7e9a5c", legs: "#5a4a3a", boots: "#3e2a1a", hat: "straw", hatColor: "#d8bc6a", beard: false },
  merchant: { skin: "#e6bc96", hair: "#2a1e16", top: "#8a3a4a", legs: "#3a3a52", boots: "#2a2018", hat: "cap", hatColor: "#c8a040", beard: "short", sash: "#d8b44a" },
  elder: { skin: "#d8b08a", hair: "#e8e8e8", top: "#d8d0c0", hem: "#a89c88", legs: "#a89c88", boots: "#5a4a3a", robe: true, beard: "long", staff: "staff" },
  child: { skin: "#e8bc96", hair: "#6a4a2a", top: "#d8724a", legs: "#6a5a8a", boots: "#4a3626", hat: "none", beard: false, child: true },
  woman: { skin: "#e2b48c", hair: "#3a2418", top: "#8a5aa0", hem: "#6a4280", legs: "#6a4280", boots: "#4a3626", robe: true, hat: "scarf", hatColor: "#efe4cc", beard: false },
  guard: { skin: "#d4a276", hair: "#2a2018", top: "#7a7a88", legs: "#44444e", boots: "#2a2a30", hat: "helmet", hatColor: "#8a8a98", beard: false, staff: "spear", sash: "#8a2a2a" },
  priest: { skin: "#dcb690", hair: "#b8b8b8", top: "#eae4d6", hem: "#cfc7b4", legs: "#cfc7b4", boots: "#6a5a4a", robe: true, hat: "cap", hatColor: "#3f5a9a", beard: "short", sash: "#d8b44a" },
  fisher: { skin: "#d0a074", hair: "#4a3a2a", top: "#4a7a9a", legs: "#6a6a52", boots: "#3a3226", hat: "cap", hatColor: "#8a6a3a", beard: "short" },
  prophet: { skin: "#d2a47c", hair: "#6a5a4a", top: "#8a6a48", hem: "#6a4e32", legs: "#6a4e32", boots: "#3a2a1a", robe: true, beard: "long", staff: "staff", wild: true },
  traveler: { skin: "#dcae82", hair: "#3a2a1a", top: "#5e6e4c", hem: "#4a5a3a", legs: "#4a5a3a", boots: "#3a2a1a", robe: true, hat: "hood", hatColor: "#4a5a3a", beard: false, pack: true },
  survivor: { skin: "#a89a8e", hair: "#2a2428", top: "#6a6068", hem: "#4e464e", legs: "#4e464e", boots: "#2a2428", robe: true, hat: "hood", hatColor: "#4e464e", beard: false, soot: true },
}

const STAFF_WOOD = "#8a6038"

/** One frame. dir: down | up | right. swing: 0 idle, +2 / -2 the two stride frames. */
function frame(name, p, dir, swing) {
  const child = !!p.child
  const T = child ? 6 : 9                // torso height
  const L = 8 + T                        // where the legs start
  const H = L + (child ? 5 : 7)          // overall height
  const bootH = child ? 2 : 3
  const dark = tone(p.top, 0.78)
  const hem = p.hem ?? p.top
  const items = []

  // --- lower body
  if (p.robe) {
    const skirt = dir === "right" ? [3, 9, 13, 9, 14, H - 3, 2, H - 3] : [2, 9, 14, 9, 15, H - 3, 1, H - 3]
    items.push(
      poly(skirt, p.top),
      rect(dir === "right" ? 2 : 1, H - 4, dir === "right" ? 12 : 14, 2, hem),
      // Feet peeking out from under the hem, alternating.
      ...(dir === "right"
        ? [rect(5 + swing, H - 2, 4, 2, p.boots), rect(8 - swing, H - 2, 4, 2, p.boots)]
        : [rect(3, H - 2 + (swing > 0 ? -1 : 0), 4, 2, p.boots), rect(9, H - 2 + (swing < 0 ? -1 : 0), 4, 2, p.boots)]),
    )
  } else if (dir === "right") {
    items.push(rect(6 + swing, L, 5, H - 1 - L, p.legs), rect(6 + swing, H - bootH, 5, bootH, p.boots))
  } else {
    items.push(
      rect(3, L + swing, 4, H - 1 - L - swing, p.legs), rect(9, L - swing, 4, H - 1 - L + swing, p.legs),
      rect(3, H - bootH, 4, bootH, p.boots), rect(9, H - bootH, 4, bootH, p.boots),
    )
  }

  // --- torso, belt, arms
  const armLen = child ? 5 : 7
  if (dir === "right") {
    items.push(
      ...(p.pack ? [rect(1, 9, 4, 9, "#7a5a38"), rect(1, 9, 4, 1, "#9a7a52")] : []),
      rect(4, 9, 9, T, p.robe ? p.top : p.top),
      rect(4, 9, 3, T, dark),
      ...(p.robe ? [] : [rect(4, 9 + T - 2, 9, 1, tone(p.legs, 0.8))]),
      ...(p.sash ? [rect(4, 9 + T - 3, 9, 2, p.sash)] : []),
      rect(11 - swing, 11, 3, armLen - 1, p.robe ? p.top : p.skin),
      px(12 - swing, 11 + armLen - 2, p.skin),
    )
  } else {
    items.push(
      ...(p.pack && dir === "up" ? [rect(3, 9, 10, 9, "#7a5a38"), rect(3, 9, 10, 2, "#9a7a52"), rect(3, 16, 10, 2, "#5e4428")] : []),
      rect(2, 9, 12, T, p.top),
      rect(10, 9, 4, T, dark),
      ...(p.robe ? [] : [rect(2, 9 + T - 2, 12, 1, tone(p.legs, 0.8))]),
      ...(p.sash ? [rect(2, 9 + T - 3, 12, 2, p.sash)] : []),
      // Arms: sleeve then hand; long sleeves on robes.
      rect(0, 10 - swing, 2, armLen, p.top), rect(14, 10 + swing, 2, armLen, p.top),
      rect(0, 10 - swing + armLen - 2, 2, 2, p.skin), rect(14, 10 + swing + armLen - 2, 2, 2, p.skin),
      ...(dir === "down" && !p.robe ? [poly([6, 9, 8, 11, 10, 9], tone(p.top, 1.25))] : []),
    )
  }

  // --- head
  items.push(circ(8, 5, 5, p.skin))
  const hair = p.hair
  const hat = p.hat ?? "none"
  const covered = hat === "scarf" || hat === "hood"

  if (dir === "up") {
    items.push(circ(8, 5, 5, covered ? p.hatColor : hair))
  } else if (dir === "right") {
    items.push(poly([3, 1, 13, 1, 13, 5, 9, 2, 4, 4], hair), rect(3, 1, 4, 7, hair))
    if (covered) items.push(poly([2, 0, 12, 0, 13, 7, 12, 11, 3, 11, 2, 6], p.hatColor), ellipse(11, 6, 3, 4, p.skin))
    items.push(px(11, 6, "k"), px(13, 7, tone(p.skin, 0.85)))
  } else {
    items.push(poly([2, 0, 14, 0, 14, 4, 2, 4], hair))
    if (covered) {
      items.push(poly([1, 0, 15, 0, 15, 9, 12, 12, 4, 12, 1, 9], p.hatColor), ellipse(8, 6, 3.6, 4.4, p.skin))
    }
    items.push(px(6, 6, "k"), px(10, 6, "k"))
    if (p.soot) items.push(px(5, 9, "#4a4248"), px(11, 4, "#4a4248"))
  }

  // --- beards (not on a head wrapped in cloth)
  if (p.beard && dir !== "up" && !covered) {
    const len = p.beard === "long" ? 6 : 3
    items.push(dir === "right" ? rect(8, 8, 5, len, hair) : rect(4, 8, 8, len, hair))
  }
  if (p.wild && dir !== "up") items.push(px(2, 3, hair), px(14, 3, hair), px(1, 5, hair), px(15, 5, hair))

  // --- hats
  const hc = p.hatColor
  if (hat === "turban") {
    items.push(ellipse(8, 2, 7, 3, hc), ellipse(8, 3, 7, 1, tone(hc, 0.8)), line(3, 3, 13, 1, tone(hc, 0.7)))
  } else if (hat === "cap") {
    items.push(rect(3, 0, 10, 3, hc), rect(2, 3, 12, 1, tone(hc, 0.75)), px(8, 0, tone(hc, 1.2)))
  } else if (hat === "straw") {
    items.push(ellipse(8, 2, 9, 2, hc), poly([4, 2, 6, -1, 10, -1, 12, 2], hc), rect(4, 1, 8, 1, tone(hc, 0.7)))
  } else if (hat === "helmet") {
    items.push(poly([3, 4, 4, 0, 12, 0, 13, 4], hc), rect(3, 3, 10, 1, tone(hc, 0.7)), ...(dir === "down" ? [rect(7, 3, 2, 4, tone(hc, 0.8))] : []))
  }

  // --- held things
  if (p.staff) {
    const x = dir === "right" ? 13 : 15
    items.push(rect(x, 1, 1, H - 2, STAFF_WOOD))
    if (p.staff === "spear") items.push(poly([x - 1, 1, x + 1, 1, x, -3], "#c8c8d4"))
    else items.push(rect(x - 1, 1, 3, 2, STAFF_WOOD))
  }

  sprite(name, { w: 16, h: H, outline: "k" }, ...items)
}

const POSES = [["", 0], ["_walk1", 2], ["_walk2", -2]]
const names = []

for (const [look, p] of Object.entries(LOOKS)) {
  for (const dir of ["down", "up", "right"]) {
    for (const [suffix, swing] of POSES) {
      const name = `npc_${look}_${dir}${suffix}`
      frame(name, p, dir, swing)
      names.push(name)
    }
  }
  for (const [suffix] of POSES) {
    sprite(`npc_${look}_left${suffix}`, { base: `npc_${look}_right${suffix}`, flip: "x" })
    names.push(`npc_${look}_left${suffix}`)
  }
}

sheet("npcs", names, { pad: 1 })
