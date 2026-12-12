import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  FramebufferTexture,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three';
import { EFFECTS } from '../../config/scene';
import { stepScalar, type ScalarMotion } from '../../lib/cameraMotion';
import { clamp } from '../../lib/math';
import { springFromSmoothTime } from '../../lib/spring';
import { cameraFrame } from '../../store/cameraMotion';
import { useExperience } from '../../store/experience';
import type { ScreenRect } from '../../types/scene';

const RETURN = springFromSmoothTime(EFFECTS.returnTime);
/** Below this an effect is skipped altogether. */
const OFF = 1e-3;

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const VERTEX = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** LED light only: bright, nearly pure red. Four taps cover the 4×4 pixels under each glow pixel. */
const EXTRACT = /* glsl */ `
uniform sampler2D frame;
uniform vec2 frameTexel;
uniform vec2 resolution;
uniform vec2 level;
uniform vec2 purity;
vec3 led(vec2 uv) {
  vec3 c = texture2D(frame, uv).rgb;
  return c * smoothstep(level.x, level.y, c.r) * smoothstep(purity.x, purity.y, c.r - max(c.g, c.b));
}
void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 o = frameTexel;
  vec3 sum = led(uv + vec2(-o.x, -o.y)) + led(uv + vec2(o.x, -o.y)) + led(uv + vec2(-o.x, o.y)) + led(uv + o);
  gl_FragColor = vec4(sum * 0.25, 1.0);
}`;

/** One axis of a 9-tap Gaussian, in five bilinear taps. */
const BLUR = /* glsl */ `
uniform sampler2D source;
uniform vec2 resolution;
uniform vec2 direction;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec3 c = texture2D(source, uv).rgb * 0.2270270270;
  c += (texture2D(source, uv + direction * 1.3846153846).rgb + texture2D(source, uv - direction * 1.3846153846).rgb) * 0.3162162162;
  c += (texture2D(source, uv + direction * 3.2307692308).rgb + texture2D(source, uv - direction * 3.2307692308).rgb) * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const GLOW = /* glsl */ `
uniform sampler2D glow;
uniform vec2 resolution;
uniform float strength;
void main() {
  gl_FragColor = vec4(texture2D(glow, gl_FragCoord.xy / resolution).rgb * strength, 1.0);
}`;

/**
 * The screen being approached stays exactly as rendered; around it the frame
 * softens with distance from its edge (a 12-tap disc).
 */
const FOCUS = /* glsl */ `
uniform sampler2D frame;
uniform vec2 resolution;
uniform vec4 rect;
uniform float radius;
uniform float falloff;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 d = max(max(rect.xy - uv, uv - rect.zw), 0.0);
  d.x *= resolution.x / resolution.y;
  float r = radius * smoothstep(0.0, falloff, length(d));
  if (r < 0.3) {
    gl_FragColor = texture2D(frame, uv);
    return;
  }
  vec2 px = 1.0 / resolution;
  vec3 sum = texture2D(frame, uv).rgb;
  for (int i = 0; i < 12; i++) {
    float f = float(i);
    float s = sqrt((f + 0.5) / 12.0) * r;
    float a = f * 2.3999632;
    sum += texture2D(frame, uv + vec2(cos(a), sin(a)) * s * px).rgb;
  }
  gl_FragColor = vec4(sum / 13.0, 1.0);
}`;

const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, additive = false) =>
  new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NoBlending,
    transparent: additive,
  });

/** GPU resources for the passes, resized with the drawing buffer. */
function createKit() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new Mesh(geometry);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new Vector2();
  const glowSize = new Vector2();
  let frame: FramebufferTexture | null = null;
  const targets: WebGLRenderTarget[] = [];

  const extract = pass(EXTRACT, {
    frame: { value: null },
    frameTexel: { value: new Vector2() },
    resolution: { value: glowSize },
    level: { value: new Vector2(...EFFECTS.bloom.level) },
    purity: { value: new Vector2(...EFFECTS.bloom.purity) },
  });
  const blur = pass(BLUR, {
    source: { value: null },
    resolution: { value: glowSize },
    direction: { value: new Vector2() },
  });
  const glow = pass(GLOW, { glow: { value: null }, resolution: { value: size }, strength: { value: 0 } }, true);
  const focus = pass(FOCUS, {
    frame: { value: null },
    resolution: { value: size },
    rect: { value: new Vector4(0, 0, 1, 1) },
    radius: { value: 0 },
    falloff: { value: EFFECTS.focus.falloff },
  });

  const draw = (gl: WebGLRenderer, material: ShaderMaterial, target: WebGLRenderTarget | null): void => {
    quad.material = material;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
  };

  return {
    extract,
    blur,
    glow,
    focus,
    failed: false,
    checked: false,
    /** Copies what was just rendered, (re)sizing the copy and the glow targets to the drawing buffer. */
    capture(gl: WebGLRenderer): FramebufferTexture {
      gl.getDrawingBufferSize(size);
      if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
        frame?.dispose();
        targets.forEach((target) => target.dispose());
        frame = new FramebufferTexture(size.x, size.y);
        frame.minFilter = LinearFilter;
        frame.magFilter = LinearFilter;
        glowSize.set(
          Math.max(1, Math.round(size.x * EFFECTS.bloom.scale)),
          Math.max(1, Math.round(size.y * EFFECTS.bloom.scale)),
        );
        targets.length = 0;
        for (let i = 0; i < 2; i += 1) {
          targets.push(
            new WebGLRenderTarget(glowSize.x, glowSize.y, {
              depthBuffer: false,
              minFilter: LinearFilter,
              magFilter: LinearFilter,
            }),
          );
        }
        extract.uniforms.frameTexel!.value = new Vector2(1 / size.x, 1 / size.y);
      }
      gl.copyFramebufferToTexture(frame);
      return frame;
    },
    /** Glow: extract the LEDs, blur them at low resolution, add them onto the screen. */
    bloom(gl: WebGLRenderer, source: FramebufferTexture, strength: number): void {
      const [a, b] = targets;
      if (!a || !b) return;
      extract.uniforms.frame!.value = source;
      draw(gl, extract, a);
      const step = blur.uniforms.direction!.value as Vector2;
      for (const spread of [1, 2]) {
        blur.uniforms.source!.value = a.texture;
        step.set(spread / glowSize.x, 0);
        draw(gl, blur, b);
        blur.uniforms.source!.value = b.texture;
        step.set(0, spread / glowSize.y);
        draw(gl, blur, a);
      }
      glow.uniforms.glow!.value = a.texture;
      glow.uniforms.strength!.value = strength;
      draw(gl, glow, null);
    },
    /** Softens everything around `rect` (uv) by up to `radius` pixels. */
    soften(gl: WebGLRenderer, source: FramebufferTexture, rect: Vector4, radius: number): void {
      focus.uniforms.frame!.value = source;
      (focus.uniforms.rect!.value as Vector4).copy(rect);
      focus.uniforms.radius!.value = radius;
      draw(gl, focus, null);
    },
    dispose(): void {
      frame?.dispose();
      targets.forEach((target) => target.dispose());
      [extract, blur, glow, focus].forEach((material) => material.dispose());
      geometry.dispose();
    },
  };
}

const corner = new Vector3();
const right = new Vector3();
const up = new Vector3();
const normal = new Vector3();

/** The screen's bounding box on the canvas, in uv; the whole canvas if it can't be projected. */
function screenOnCanvas(screen: ScreenRect | null, camera: Camera, out: Vector4): Vector4 {
  out.set(0, 0, 1, 1);
  if (!screen) return out;
  up.set(...screen.up);
  normal.set(...screen.normal);
  right.crossVectors(up, normal);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const sx of [-0.5, 0.5]) {
    for (const sy of [-0.5, 0.5]) {
      corner
        .set(...screen.center)
        .addScaledVector(right, sx * screen.width)
        .addScaledVector(up, sy * screen.height)
        .project(camera);
      if (corner.z < -1 || corner.z > 1) return out;
      minX = Math.min(minX, corner.x);
      maxX = Math.max(maxX, corner.x);
      minY = Math.min(minY, corner.y);
      maxY = Math.max(maxY, corner.y);
    }
  }
  return out.set((minX + 1) / 2, (minY + 1) / 2, (maxX + 1) / 2, (maxY + 1) / 2);
}

/**
 * High-tier polish over the normal render: a soft vignette (CSS, over the
 * canvas), a faint glow around the red LEDs, and a focus blur around the
 * screen while the camera flies into it. The scene is rendered exactly as
 * without effects first; the passes only add to that frame, run only on frames
 * that render anyway, and all reach zero by arrival, so the frame the desktop
 * crossfades from is the plain render.
 */
export function SceneEffects({ vignette }: { vignette: RefObject<HTMLDivElement | null> }) {
  const kit = useMemo(() => createKit(), []);
  useEffect(() => () => kit.dispose(), [kit]);
  const glowLevel = useRef<ScalarMotion>({ value: 1, velocity: 0 });
  const shadeLevel = useRef<ScalarMotion>({ value: 1, velocity: 0 });
  const rect = useMemo(() => new Vector4(), []);

  // Priority 1: this callback does the rendering, after the camera and scene have updated.
  useFrame(({ gl, scene, camera, invalidate }, delta) => {
    gl.render(scene, camera);

    const phase = useExperience.getState().phase;
    let glow: number;
    let shade: number;
    let blur = 0;
    if (phase === 'entering-monitor' || phase === 'desktop') {
      const t = cameraFrame.approach;
      glow = 1 - smoothstep(0, EFFECTS.bloom.fadeBy, t);
      shade = 1 - smoothstep(0, EFFECTS.vignette.fadeBy, t);
      if (t < EFFECTS.focus.endBy) blur = Math.sin((Math.PI * t) / EFFECTS.focus.endBy) ** 2;
      glowLevel.current = { value: glow, velocity: 0 };
      shadeLevel.current = { value: shade, velocity: 0 };
    } else {
      // The drawing board stays clean; everywhere else they ease back in.
      const goal = phase === 'viewing-board' ? 0 : 1;
      const glowMoving = stepScalar(RETURN, glowLevel.current, goal, delta, OFF);
      const shadeMoving = stepScalar(RETURN, shadeLevel.current, goal, delta, OFF);
      if (glowMoving || shadeMoving) invalidate();
      glow = glowLevel.current.value;
      shade = shadeLevel.current.value;
    }

    const layer = vignette.current;
    if (layer) {
      const opacity = (shade * EFFECTS.vignette.opacity).toFixed(3);
      if (layer.style.opacity !== opacity) layer.style.opacity = opacity;
    }

    if (kit.failed || (glow < OFF && blur < OFF)) return;
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    const frame = kit.capture(gl);
    if (blur >= OFF) {
      const radius = blur * EFFECTS.focus.radius * frame.image.height;
      kit.soften(gl, frame, screenOnCanvas(cameraFrame.focus, camera, rect), radius);
    }
    if (glow >= OFF) kit.bloom(gl, frame, glow * EFFECTS.bloom.strength);
    gl.setRenderTarget(null);
    gl.autoClear = autoClear;
    if (!kit.checked) {
      // One check: if the copy or a pass failed here, stay with the plain render.
      kit.checked = true;
      const context = gl.getContext();
      if (context.getError() !== context.NO_ERROR) kit.failed = true;
    }
  }, 1);

  return null;
}
