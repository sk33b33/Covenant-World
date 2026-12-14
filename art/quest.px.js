// Things quests ask you to find, built with pxl (https://github.com/crsolver/claude-pxl).
// Small (16x16) and bright so they read against any ground; the client floats
// them above the grass with a soft glow, see client/main.js (quest items).
//
// Build: npm run art:quest (from the repo root).

pal({ k: "#17110d", F: "#ffe08a", J: "#e8965a" })

sprite("quest_fruit", { w: 14, h: 14, outline: "k" },
  circ(7, 8, 5, "#b83a6a"), circ(5, 6, 2, "#d8648e"), rect(6, 5, 2, 1, "#8a2a50"),
  rect(7, 1, 1, 3, "#5a4026"), poly([8, 2, 12, 1, 10, 4], "#5fa04a"), px(9, 3, "#3f7a36"))

sprite("quest_waterskin", { w: 14, h: 16, outline: "k" },
  poly([4, 5, 10, 5, 12, 11, 11, 15, 3, 15, 2, 11], "#a8743c"),
  poly([4, 5, 7, 5, 6, 14, 3, 14, 2, 11], "#c8924e"),
  rect(5, 2, 4, 4, "#7a5230"), rect(5, 1, 4, 2, "#d8c8a0"),
  line(3, 8, 11, 8, "#5e4026"), px(7, 11, "#6aa8d8"), px(8, 12, "#6aa8d8"))

sprite("quest_scroll", { w: 16, h: 12, outline: "k" },
  rect(2, 2, 12, 8, "#efe0b4"), rect(2, 2, 12, 2, "#fff4d0"), rect(2, 8, 12, 2, "#cdb88a"),
  ellipse(3, 6, 2, 4, "#d8c690"), ellipse(13, 6, 2, 4, "#d8c690"),
  line(5, 5, 11, 5, "#8a7a5a"), line(5, 7, 10, 7, "#8a7a5a"), rect(7, 2, 2, 8, "#b8453a"))

sprite("quest_fish", { w: 16, h: 14, outline: "k" },
  poly([2, 7, 14, 7, 13, 13, 3, 13], "#8a6038"), rect(2, 6, 12, 2, "#a8804c"),
  line(4, 7, 4, 13, "#5e4026"), line(8, 7, 8, 13, "#5e4026"), line(12, 7, 12, 13, "#5e4026"),
  ellipse(7, 4, 4, 2, "#b8c8d4"), poly([10, 4, 14, 1, 14, 6], "#8aa0b4"), px(5, 3, "k"), rect(5, 4, 4, 1, "#e8eef2"))

sprite("quest_lamp", { w: 14, h: 16, outline: "k" },
  ellipse(7, 11, 5, 3, "#c48a52"), ellipse(7, 10, 4, 2, "#e0a868"), rect(10, 9, 3, 2, "#c48a52"),
  poly([7, 1, 9, 5, 7, 8, 5, 5], "J"), poly([7, 3, 8, 5, 7, 7, 6, 5], "F"),
  rect(6, 7, 2, 2, "#3a2616"), glow("F", { r: 4, strength: 0.5 }))

sheet("quest", ["quest_fruit", "quest_waterskin", "quest_scroll", "quest_fish", "quest_lamp"], { pad: 1 })
