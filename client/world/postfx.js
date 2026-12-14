import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// The "HD-2D" finish: the pixel-art world is rendered as a real 3D scene, and
// this is what makes it look like a photograph of a diorama —
//   bloom         lamps, windows and embers bleed light into the air;
//   tilt-shift    the top and bottom of the frame go soft, as if the world
//                 were a miniature in front of a macro lens;
//   grade         a touch of contrast and split-toning (cool shadows, warm
//                 lights), less colour in the dark.
// `?fx=0` turns all of it off, `?fx=1` forces it on. By default it is on, and
// switches itself off on a machine too slow to run it (see client/main.js).

/**
 * One full-screen pass for both the tilt-shift and the grade, rather than one
 * pass each: the blur grows toward the top and bottom of the frame (a cheap
 * separable Gaussian along both axes), then the colour is graded.
 */
const FINISH = {
  uniforms: {
    tDiffuse: { value: null },
    uTexel: { value: new THREE.Vector2(1 / 800, 1 / 600) },
    uBlur: { value: 3.2 },
    uSat: { value: 1.1 },
    uContrast: { value: 1.06 },
    uNight: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform float uBlur;
    uniform float uSat;
    uniform float uContrast;
    uniform float uNight;
    varying vec2 vUv;

    void main() {
      // 0 in the middle of the frame, 1 at its top and bottom edges.
      float k = abs(vUv.y - 0.5) * 2.0;
      float r = uBlur * k * k;
      vec3 c;
      if (r < 0.15) {
        c = texture2D(tDiffuse, vUv).rgb;
      } else {
        vec2 ox = vec2(uTexel.x * r, 0.0);
        vec2 oy = vec2(0.0, uTexel.y * r);
        vec3 h = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
        h += (texture2D(tDiffuse, vUv + ox * 1.3846153846).rgb + texture2D(tDiffuse, vUv - ox * 1.3846153846).rgb) * 0.3162162162;
        h += (texture2D(tDiffuse, vUv + ox * 3.2307692308).rgb + texture2D(tDiffuse, vUv - ox * 3.2307692308).rgb) * 0.0702702703;
        vec3 v = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
        v += (texture2D(tDiffuse, vUv + oy * 1.3846153846).rgb + texture2D(tDiffuse, vUv - oy * 1.3846153846).rgb) * 0.3162162162;
        v += (texture2D(tDiffuse, vUv + oy * 3.2307692308).rgb + texture2D(tDiffuse, vUv - oy * 3.2307692308).rgb) * 0.0702702703;
        c = (h + v) * 0.5;
      }

      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat * (1.0 - 0.16 * uNight));
      c = (c - 0.18) * uContrast + 0.18;
      // Cool shadows, warm lights.
      c += vec3(-0.006, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.5, l)) + vec3(0.012, 0.006, 0.0) * smoothstep(0.3, 1.0, l);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export function createPostFX({ renderer, scene, baseScene, camera, width, height }) {
  const pixelRatio = renderer.getPixelRatio();
  // Multisampled, so the pixel-art edges and 3D geometry stay as clean as the direct path.
  const target = new THREE.WebGLRenderTarget(width * pixelRatio, height * pixelRatio, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  // Interiors draw their room first, then clear depth and draw what stands in it.
  const base = new RenderPass(scene, camera);
  const top = new RenderPass(scene, camera);
  top.clear = false;
  top.clearDepth = true;
  top.enabled = false;

  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.55, 0.86);

  const finish = new ShaderPass(FINISH);
  finish.uniforms.uTexel.value.set(1 / (width * pixelRatio), 1 / (height * pixelRatio));
  finish.uniforms.uBlur.value = 3.2 * pixelRatio;
  const output = new OutputPass();

  for (const pass of [base, top, bloom, finish, output]) composer.addPass(pass);

  return {
    /** Point the first pass at the right scene: the world, or an interior's room. */
    setInterior(interior) {
      base.scene = interior ? baseScene : scene;
      top.enabled = interior;
    },
    /** `night` 0..1 drains a little colour from the dark. */
    setNight(night) {
      finish.uniforms.uNight.value = night;
    },
    render() {
      composer.render();
    },
  };
}
