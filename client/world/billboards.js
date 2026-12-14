import * as THREE from "three";

// Standing scenery (trees, bushes, buildings, lamp posts…) is drawn as camera-
// facing billboards. The camera never rotates — it only translates — so every
// billboard can share one fixed orientation, which lets a whole species of
// them be ONE InstancedMesh (one draw call) instead of a Sprite per plant.
// That's what makes hundreds of swaying plants per zone cheap.

/** Same orientation as the camera; set once from main.js (see setBillboardOrientation). */
export const BILLBOARD_QUATERNION = new THREE.Quaternion();
const FLAT_QUATERNION = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

/**
 * The colour of the light, as a multiplier on everything unlit (sprites don't
 * respond to scene lights). Set by the time of day; see daynight.js.
 */
export const lightTint = new THREE.Color(1, 1, 1);

/** Shared wind clock and light tint — advanced every frame from main.js. */
export const windUniforms = { uTime: { value: 0 }, uTint: { value: lightTint } };

const tinted = new Set();

/** Have this sprite/basic material follow the light tint. Un-registers itself when disposed. */
export function registerTinted(material) {
  tinted.add(material);
  material.color.copy(lightTint);
  material.addEventListener("dispose", () => tinted.delete(material));
  return material;
}

export function setLightTint(color) {
  lightTint.copy(color);
  for (const material of tinted) material.color.copy(color);
}

export function setBillboardOrientation(camera) {
  BILLBOARD_QUATERNION.copy(camera.quaternion);
}

/** World-space point at (ox, oy) pixels from a billboard's centre, along its own right/up axes. */
export function billboardPoint(centre, ox, oy, target = new THREE.Vector3()) {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(BILLBOARD_QUATERNION);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(BILLBOARD_QUATERNION);
  return target.copy(centre).addScaledVector(right, ox).addScaledVector(up, oy);
}

/** Crops a texture atlas down to one frame, keeping pixel-art edges crisp. */
export function frameTexture(img, frame, sheetSize) {
  const texture = new THREE.Texture(img);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.offset.set(frame.x / sheetSize.w, 1 - (frame.y + frame.h) / sheetSize.h);
  texture.repeat.set(frame.w / sheetSize.w, frame.h / sheetSize.h);
  texture.needsUpdate = true;
  return texture;
}

const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

/**
 * A billboard material with two cheap tricks that read as depth:
 *  - `sway`: the top of the sprite drifts in a gust (fraction of its width), the
 *    foot stays planted — gusts travel across the zone, they aren't in lockstep;
 *  - `base`: darkens the foot (1 = off), like ambient occlusion where it meets the ground.
 */
export function swayMaterial(map, { sway = 0, base = 0.84 } = {}) {
  const material = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, fog: true });
  material.customProgramCacheKey = () => "billboard-sway-v2";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uTint = windUniforms.uTint;
    shader.uniforms.uSway = { value: sway };
    shader.uniforms.uBase = { value: base };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uSway;\nvarying float vHeight;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vHeight = position.y + 0.5;
        #ifdef USE_INSTANCING
          vec2 anchor = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 anchor = vec2(modelMatrix[3][0], modelMatrix[3][2]);
        #endif
        float gust = sin(uTime * 1.7 + anchor.x * 0.045 + anchor.y * 0.031) + 0.5 * sin(uTime * 3.1 + anchor.x * 0.11);
        transformed.x += gust * uSway * vHeight * vHeight;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uBase;\nuniform vec3 uTint;\nvarying float vHeight;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        diffuseColor.rgb *= mix(uBase, 1.0, smoothstep(0.0, 0.65, vHeight)) * uTint;`,
      );
  };
  return material;
}

/**
 * One InstancedMesh for every instance of a single sprite frame.
 * Each item is { x, z, scale?, flip?, lift? } in world pixels; the sprite's
 * centre sits at half its height, matching how the Sprite-based version stood.
 */
export function buildBillboardLayer({ img, frame, sheetSize, items, sway = 0, base = 0.84 }) {
  const material = swayMaterial(frameTexture(img, frame, sheetSize), { sway, base });
  const mesh = new THREE.InstancedMesh(UNIT_PLANE, material, items.length);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();

  items.forEach((item, i) => {
    const s = item.scale ?? 1;
    position.set(item.x, (frame.h * s) / 2 + (item.lift ?? 0), item.z);
    scale.set(frame.w * s * (item.flip ? -1 : 1), frame.h * s, 1);
    matrix.compose(position, BILLBOARD_QUATERNION, scale);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  // Instances are spread across the whole zone; per-instance culling isn't done
  // for InstancedMesh, so the single bounding sphere would be the whole zone anyway.
  mesh.frustumCulled = false;
  return mesh;
}

/** Soft ground-contact shadows — one InstancedMesh for all of them. Items: { x, z, w, d? }. */
export function buildShadowLayer({ texture, items, opacity = 0.4 }) {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: 0x0a0604,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(UNIT_PLANE, material, items.length);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();

  items.forEach((item, i) => {
    position.set(item.x, 0.5, item.z);
    scale.set(item.w, item.d ?? item.w * 0.6, 1);
    matrix.compose(position, FLAT_QUATERNION, scale);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
