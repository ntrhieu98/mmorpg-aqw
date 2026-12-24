// Dual-Backend (WebGL2 GLSL ES 3.00 + WebGPU WGSL) GPU RecolorMaskShader for PixiJS v8.
// Performs 1:1 atlas-space GPU baking into a character RenderTexture (<0.3ms) so rotating/deforming
// Spine 4.3 meshes keep pixel-perfect mask alignment with ZERO per-frame filter overhead!
import {
  Container,
  defaultFilterVert,
  Filter,
  GlProgram,
  GpuProgram,
  RenderTexture,
  Sprite,
  type Renderer,
  type Texture,
} from 'pixi.js';
import { hexToRgbNormalized, type HeroColors } from '@aethelore/shared';

/** The colours the painted items are drawn in. With these, painted art comes out exactly as painted. */
export const PAINT_COLORS: HeroColors = { base: '#bda390', trim: '#a46c3e', acc: '#862e21', hair: '#673b1e', skin: '#e29656', eye: '#754023' };

const RECOLOR_GLSL_FRAG = `#version 300 es
precision highp float;

in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uMaskTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec3 uColorBase;
uniform vec3 uColorTrim;
uniform vec3 uColorAcc;
uniform vec3 uColorHair;
uniform vec3 uColorSkin;
uniform vec3 uColorEye;
uniform vec3 uPaintBase;
uniform vec3 uPaintTrim;
uniform vec3 uPaintAcc;
uniform vec3 uPaintHair;
uniform vec3 uPaintSkin;
uniform vec3 uPaintEye;
uniform float uPainted;

void main() {
  vec4 diff = texture(uTexture, vTextureCoord);
  if (diff.a < 0.004) {
    finalColor = vec4(0.0);
    return;
  }

  // Un-premultiply diffuse for accurate luminance & shading math
  vec3 rgb = clamp(diff.rgb / diff.a, 0.0, 1.0);
  // The filter input is a pooled power-of-two texture, so its UVs do not address the mask.
  vec4 m = texture(uMaskTexture, vTextureCoord * uInputSize.xy / uOutputFrame.zw);

  // Nearest-neighbor discrete chroma-key ID mask (zero anti-aliased boundary bleed):
  // Pure R=Base, G=Trim, B=Acc; R+G=Hair, R+B=Skin, G+B=Eye; Black=Fixed Ink/Steel
  float r = step(0.5, m.r);
  float g = step(0.5, m.g);
  float b = step(0.5, m.b);

  float wHair = r * g * (1.0 - b);
  float wSkin = r * b * (1.0 - g);
  float wEye  = g * b * (1.0 - r);
  float wBase = r * (1.0 - g) * (1.0 - b);
  float wTrim = g * (1.0 - r) * (1.0 - b);
  float wAcc  = b * (1.0 - r) * (1.0 - g);

  float wSum = wBase + wTrim + wAcc + wHair + wSkin + wEye;
  float hasMask = step(0.5, wSum);

  vec3 target = (
    uColorBase * wBase +
    uColorTrim * wTrim +
    uColorAcc  * wAcc  +
    uColorHair * wHair +
    uColorSkin * wSkin +
    uColorEye  * wEye
  ) / max(wSum, 1.0);

  // Painted art: only the paint's own colour is exchanged, so shading and brush strokes stay.
  if (uPainted > 0.5) {
    vec3 own = uPaintBase * wBase + uPaintTrim * wTrim + uPaintAcc * wAcc + uPaintHair * wHair + uPaintSkin * wSkin + uPaintEye * wEye;
    float shade = dot(rgb, vec3(0.299, 0.587, 0.114)) / max(dot(own, vec3(0.299, 0.587, 0.114)), 0.01);
    finalColor = vec4(clamp(rgb + (target - own) * shade * hasMask, 0.0, 1.0) * diff.a, diff.a);
    return;
  }

  // Preserve calligraphic ink (#120f1c) & crisp 3-step Flash cel shading
  float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
  float inkKeep = 1.0 - smoothstep(0.11, 0.21, lum);

  // Core shadow band (< 0.54) shifts slightly cooler toward indigo-violet
  float shadowFactor = clamp(lum / 0.61, 0.0, 1.0);
  vec3 coolShadowTint = mix(vec3(0.80, 0.80, 1.06), vec3(1.0), shadowFactor);
  vec3 shaded = target * mix(0.46, 1.06, shadowFactor) * coolShadowTint;

  // Crisp top-left specular/rim highlight (> 0.78) stays luminous even on dark armor hexes
  float specFactor = smoothstep(0.77, 0.94, lum);
  vec3 recolored = mix(shaded, mix(target, vec3(1.0, 0.99, 0.95), 0.74), specFactor);

  // Restore original tinted ink outlines & non-recolorable pixels
  vec3 outRgb = mix(rgb, recolored, hasMask * (1.0 - inkKeep));
  finalColor = vec4(outRgb * diff.a, diff.a);
}
`;

const RECOLOR_WGSL = `
struct GlobalFilterUniforms {
  uInputSize: vec4<f32>,
  uInputPixel: vec4<f32>,
  uInputClamp: vec4<f32>,
  uOutputFrame: vec4<f32>,
  uGlobalFrame: vec4<f32>,
  uOutputTexture: vec4<f32>,
};

struct RecolorUniforms {
  uColorBase: vec3<f32>,
  uColorTrim: vec3<f32>,
  uColorAcc: vec3<f32>,
  uColorHair: vec3<f32>,
  uColorSkin: vec3<f32>,
  uColorEye: vec3<f32>,
  uPaintBase: vec3<f32>,
  uPaintTrim: vec3<f32>,
  uPaintAcc: vec3<f32>,
  uPaintHair: vec3<f32>,
  uPaintSkin: vec3<f32>,
  uPaintEye: vec3<f32>,
  uPainted: f32,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> rec: RecolorUniforms;
@group(1) @binding(1) var uMaskTexture: texture_2d<f32>;
@group(1) @binding(2) var uMaskSampler: sampler;

struct VSOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn mainVertex(@location(0) aPosition: vec2<f32>) -> VSOutput {
  var out: VSOutput;
  let pos = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;
  let clip = vec2<f32>(
    pos.x * (2.0 / gfu.uOutputTexture.x) - 1.0,
    pos.y * (2.0 * gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z
  );
  out.position = vec4<f32>(clip, 0.0, 1.0);
  out.uv = aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
  return out;
}

@fragment
fn mainFragment(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let diff = textureSample(uTexture, uSampler, uv);
  if (diff.a < 0.004) {
    return vec4<f32>(0.0);
  }
  let rgb = clamp(diff.rgb / diff.a, vec3<f32>(0.0), vec3<f32>(1.0));
  let m = textureSample(uMaskTexture, uMaskSampler, uv * gfu.uInputSize.xy / gfu.uOutputFrame.zw);

  let r = step(0.5, m.r);
  let g = step(0.5, m.g);
  let b = step(0.5, m.b);

  let wHair = r * g * (1.0 - b);
  let wSkin = r * b * (1.0 - g);
  let wEye  = g * b * (1.0 - r);
  let wBase = r * (1.0 - g) * (1.0 - b);
  let wTrim = g * (1.0 - r) * (1.0 - b);
  let wAcc  = b * (1.0 - r) * (1.0 - g);

  let wSum = wBase + wTrim + wAcc + wHair + wSkin + wEye;
  let hasMask = step(0.5, wSum);

  let target = (
    rec.uColorBase * wBase +
    rec.uColorTrim * wTrim +
    rec.uColorAcc  * wAcc  +
    rec.uColorHair * wHair +
    rec.uColorSkin * wSkin +
    rec.uColorEye  * wEye
  ) / max(wSum, 1.0);

  if (rec.uPainted > 0.5) {
    let own = rec.uPaintBase * wBase + rec.uPaintTrim * wTrim + rec.uPaintAcc * wAcc + rec.uPaintHair * wHair + rec.uPaintSkin * wSkin + rec.uPaintEye * wEye;
    let shade = dot(rgb, vec3<f32>(0.299, 0.587, 0.114)) / max(dot(own, vec3<f32>(0.299, 0.587, 0.114)), 0.01);
    return vec4<f32>(clamp(rgb + (target - own) * shade * hasMask, vec3<f32>(0.0), vec3<f32>(1.0)) * diff.a, diff.a);
  }

  let lum = dot(rgb, vec3<f32>(0.299, 0.587, 0.114));
  let inkKeep = 1.0 - smoothstep(0.11, 0.21, lum);

  let shadowFactor = clamp(lum / 0.61, 0.0, 1.0);
  let coolShadowTint = mix(vec3<f32>(0.80, 0.80, 1.06), vec3<f32>(1.0), shadowFactor);
  let shaded = target * mix(0.46, 1.06, shadowFactor) * coolShadowTint;

  let specFactor = smoothstep(0.77, 0.94, lum);
  let recolored = mix(shaded, mix(target, vec3<f32>(1.0, 0.99, 0.95), 0.74), specFactor);

  let outRgb = mix(rgb, recolored, hasMask * (1.0 - inkKeep));
  return vec4<f32>(outRgb * diff.a, diff.a);
}
`;

/** `paint`: the colours a painted item is drawn in; without it the art is cel-shaded grey. */
export function createRecolorFilter(maskTexture: Texture, colors: HeroColors, paint?: HeroColors): Filter {
  const own = paint ?? PAINT_COLORS;
  const glProgram = GlProgram.from({
    vertex: defaultFilterVert,
    fragment: RECOLOR_GLSL_FRAG,
    name: 'aethelore-recolor-mask',
  });

  const gpuProgram = GpuProgram.from({
    vertex: { source: RECOLOR_WGSL, entryPoint: 'mainVertex' },
    fragment: { source: RECOLOR_WGSL, entryPoint: 'mainFragment' },
    name: 'aethelore-recolor-mask-wgsl',
  });

  maskTexture.source.scaleMode = 'nearest';
  return new Filter({
    glProgram,
    gpuProgram,
    padding: 0,
    resources: {
      recolorUniforms: {
        uColorBase: { value: new Float32Array(hexToRgbNormalized(colors.base)), type: 'vec3<f32>' },
        uColorTrim: { value: new Float32Array(hexToRgbNormalized(colors.trim)), type: 'vec3<f32>' },
        uColorAcc: { value: new Float32Array(hexToRgbNormalized(colors.acc)), type: 'vec3<f32>' },
        uColorHair: { value: new Float32Array(hexToRgbNormalized(colors.hair)), type: 'vec3<f32>' },
        uColorSkin: { value: new Float32Array(hexToRgbNormalized(colors.skin)), type: 'vec3<f32>' },
        uColorEye: { value: new Float32Array(hexToRgbNormalized(colors.eye)), type: 'vec3<f32>' },
        uPaintBase: { value: new Float32Array(hexToRgbNormalized(own.base)), type: 'vec3<f32>' },
        uPaintTrim: { value: new Float32Array(hexToRgbNormalized(own.trim)), type: 'vec3<f32>' },
        uPaintAcc: { value: new Float32Array(hexToRgbNormalized(own.acc)), type: 'vec3<f32>' },
        uPaintHair: { value: new Float32Array(hexToRgbNormalized(own.hair)), type: 'vec3<f32>' },
        uPaintSkin: { value: new Float32Array(hexToRgbNormalized(own.skin)), type: 'vec3<f32>' },
        uPaintEye: { value: new Float32Array(hexToRgbNormalized(own.eye)), type: 'vec3<f32>' },
        uPainted: { value: paint ? 1 : 0, type: 'f32' },
      },
      uMaskTexture: maskTexture.source,
      uMaskSampler: maskTexture.source.style,
    },
  });
}

export function updateRecolorFilterColors(filter: Filter, colors: HeroColors): void {
  const u = (filter.resources as { recolorUniforms: { uniforms: Record<string, Float32Array> } }).recolorUniforms.uniforms;
  u.uColorBase!.set(hexToRgbNormalized(colors.base));
  u.uColorTrim!.set(hexToRgbNormalized(colors.trim));
  u.uColorAcc!.set(hexToRgbNormalized(colors.acc));
  u.uColorHair!.set(hexToRgbNormalized(colors.hair));
  u.uColorSkin!.set(hexToRgbNormalized(colors.skin));
  u.uColorEye!.set(hexToRgbNormalized(colors.eye));
}

/**
 * Reusable offscreen GPU baker: applies RecolorMaskShader in atlas UV space once per color change
 * into `target` RenderTexture (<0.3ms). Zero per-frame shader cost during 60 FPS Spine animation!
 */
export class AtlasRecolorBaker {
  private readonly filter: Filter;
  private readonly container: Container;
  private readonly sprite: Sprite;

  constructor(diffuseTexture: Texture, maskTexture: Texture, initialColors: HeroColors, paint?: HeroColors) {
    this.filter = createRecolorFilter(maskTexture, initialColors, paint);
    this.sprite = new Sprite(diffuseTexture);
    this.container = new Container();
    this.container.addChild(this.sprite);
    this.container.filters = [this.filter];
  }

  /** With `x`, the picture is added to what the target already holds. */
  bake(renderer: Renderer, colors: HeroColors, target: RenderTexture, x = 0): number {
    const t0 = performance.now();
    updateRecolorFilterColors(this.filter, colors);
    this.sprite.x = x;
    renderer.render({ container: this.container, target, clear: x === 0 });
    return performance.now() - t0;
  }

  destroy(): void {
    this.container.destroy({ children: true });
    this.filter.destroy();
  }
}

// Lightweight White Hit-Flash filter (80ms impact feedback)
const FLASH_GLSL_FRAG = `#version 300 es
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uFlash;

void main() {
  vec4 c = texture(uTexture, vTextureCoord);
  vec3 rgb = mix(c.rgb, vec3(1.0, 0.97, 0.92) * c.a, uFlash * 0.85);
  finalColor = vec4(rgb, c.a);
}
`;

export function createHitFlashFilter(): Filter {
  return new Filter({
    glProgram: GlProgram.from({
      vertex: defaultFilterVert,
      fragment: FLASH_GLSL_FRAG,
      name: 'aethelore-hit-flash',
    }),
    resources: {
      flashUniforms: {
        uFlash: { value: 0, type: 'f32' },
      },
    },
  });
}

export function setHitFlashAmount(filter: Filter, amount: number): void {
  const u = (filter.resources as { flashUniforms: { uniforms: { uFlash: number } } }).flashUniforms.uniforms;
  u.uFlash = Math.max(0, Math.min(1, amount));
}
