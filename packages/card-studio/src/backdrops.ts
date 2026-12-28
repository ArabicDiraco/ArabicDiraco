import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type IUniform } from 'three';
import { ART } from './art.glsl';
import { inGamut, lab, type Lab } from './colour';
import { NOISE, SHADE } from './light.glsl';
import type { BackdropName, CardRecipe } from './recipe';

/** Where the card stands, in centimetres and radians, and how much of the scene the camera sees. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** The three cards behind the first: 0 is none, 1 is all. */
  stack: number;
  /** How far they stand apart. */
  fan: number;
  /** How far the card has slid to its own left: into the glass. */
  inside: number;
  cameraX: number;
  cameraY: number;
  lookY: number;
  /** The camera shows at least this many card widths and card heights. */
  wide: number;
  tall: number;
}

export interface Backdrop {
  group: Group;
  /** `t` runs from 0 to 1 in one round of Play, and is null when the card stands still. The first and last moment are the same. */
  pose(t: number | null, aspect: number): Pose;
  /** Only during Play: one whole turn, from 0 to 1. */
  turn(t: number): number;
  colour(recipe: CardRecipe): void;
  dispose(): void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, v: number) => {
  const x = clamp((v - from) / (to - from), 0, 1);
  return x * x * (3 - 2 * x);
};
/** Up between a and b, down between c and d. */
const hill = (t: number, a: number, b: number, c: number, d: number) => smooth(a, b, t) * (1 - smooth(c, d, t));

const chroma = (c: Lab) => Math.hypot(c[1], c[2]);

/** The same colour, lighter or darker, with as much colour as a screen can show there. */
function at(c: Lab, l: number, strength = 1): Lab {
  let out: Lab = [l, c[1] * strength, c[2] * strength];
  for (let i = 0; i < 24 && !inGamut(out); i++) out = [l, out[1] * 0.93, out[2] * 0.93];
  return out;
}

/** How much a colour draws the eye: nearly black does it less. */
const pull = (c: Lab) => chroma(c) * (0.6 + Math.min(c[0], 0.75) / 2);

/** The strongest colour of the card. The surroundings take it over, so that card and picture belong together. */
function strongest(recipe: CardRecipe): Lab {
  return recipe.colours.map(lab).reduce((best, c) => (pull(c) > pull(best) ? c : best));
}

const FULL_SCREEN = 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }';
const IN_WORLD = 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/** Fine noise against stripes in soft colours, and from linear light to the screen. */
const FINISH = 'gl_FragColor = vec4(colour, 1.0);\n#include <colorspace_fragment>\ngl_FragColor.rgb += (h21(gl_FragCoord.xy * 0.71) - 0.5) / 200.0;';

/** Where the ribbed glass stands, in the space of the card: its ribs run along the card's height. */
const GLASS = { radius: 7, slat: 0.142, deep: 0.36, crossing: 0.87, x: -3.98, half: 19 } as const;

/** A wall of overlapping glass slats: straight on the left, and turning away behind the card on the right. */
function slats(): BufferGeometry {
  const { radius: r, slat, deep, crossing, half } = GLASS;
  const cx = GLASS.x - (r - deep / 2) * Math.sin(crossing);
  const cz = -(r - deep / 2) * Math.cos(crossing);
  const position: number[] = [], rib: number[] = [], index: number[] = [];
  const line = (a: number, out: number, f: number) => {
    const n = a > 0 ? [Math.sin(a), Math.cos(a)] : [0, 1];
    const x = (a > 0 ? cx + r * n[0] : cx + r * a) + n[0] * out;
    const z = cz + r * n[1] + n[1] * out;
    for (const y of [-half, half]) {
      position.push(x, y, z);
      rib.push(f, a, y);
    }
    return position.length / 3 - 2;
  };
  const strip = (a: number, b: number) => index.push(a, b, b + 1, a, b + 1, a + 1);
  for (let k = -38; k < 11; k++) {
    const from = crossing + k * slat, to = from + slat;
    strip(line(from, -deep, 0), line(to, 0, 1));
    // The thickness of the slat, at its right side.
    strip(line(to, 0, 1), line(to, -deep, 2));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('rib', new Float32BufferAttribute(rib, 3));
  g.setIndex(index);
  return g;
}

export function backdrops(shade: Record<string, IUniform>, art: Record<string, IUniform>): Record<BackdropName, Backdrop> {
  const screen = new PlaneGeometry(2, 2);
  const labs = (n: number) => ({ value: Array.from({ length: n }, () => new Vector3()) });
  const put = (u: IUniform, colours: Lab[]) => colours.forEach((c, i) => u.value[i].set(...c));

  function piece(shape: BufferGeometry, vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>, order: number, more: Partial<ShaderMaterial> = {}) {
    const m = new Mesh(shape, Object.assign(new ShaderMaterial({ vertexShader, fragmentShader: `${ART}${NOISE}${SHADE}${fragmentShader}`, uniforms: { ...art, ...shade, ...uniforms } }), more));
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  }
  function backdrop(meshes: Mesh[], rest: Omit<Backdrop, 'group' | 'dispose'>): Backdrop {
    const group = new Group();
    group.add(...meshes);
    return {
      ...rest,
      group,
      dispose: () => meshes.forEach((m) => { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); })
    };
  }

  // ---- Ribbed glass ------------------------------------------------------------------------------------------------
  const uGlass = labs(4);
  const TONE = `
uniform vec3 uGlass[4];
vec3 glass(float x) { x = clamp(x, 0.0, 1.0) * 3.0; return mix(mix(mix(uGlass[0], uGlass[1], min(x, 1.0)), uGlass[2], clamp(x - 1.0, 0.0, 1.0)), uGlass[3], clamp(x - 2.0, 0.0, 1.0)); }
float spot(vec2 p, vec2 at, vec2 size) { vec2 q = (p - at) / size; return exp(-dot(q, q)); }`;
  const space = piece(screen, FULL_SCREEN, `${TONE}
varying vec2 vAt;
void main() {
  float t = 0.47 - 0.42 * smoothstep(0.35, 1.45, vAt.x * 0.75 + (1.0 - vAt.y) * 0.75);
  t += 0.24 * spot(vAt, vec2(0.71, 0.80), vec2(0.15, 0.17)) - 0.17 * spot(vAt, vec2(0.84, 0.68), vec2(0.13, 0.15));
  vec3 colour = labToRgb(glass(t));
  ${FINISH}
}`, { uGlass }, -2, { depthWrite: false });
  const wall = piece(slats(), 'attribute vec3 rib; varying vec3 vRib; varying vec3 vWorld; void main() { vRib = rib; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', `${TONE}
varying vec3 vRib; varying vec3 vWorld;
void main() {
  float f = min(vRib.x, 1.0), side = vRib.x - 1.0;
  float away = smoothstep(-0.35, 1.25, vRib.y), up = vRib.z / 10.0;
  float t = mix(0.80, 0.13, away) + 0.20 * up * (1.0 - away * 0.85);
  t += mix(0.62, 0.17, smoothstep(0.1, 1.25, vRib.y)) * (pow(f, 1.7) - 0.40);
  t += 0.022 * (n2(vec2(f * 34.0 + vRib.y * 90.0, vRib.z * 0.35)) - 0.5);
  t += 0.15 * (1.0 - away * 0.7) * smoothstep(0.965, 1.0, f);
  if (side > 0.0) t += mix(0.12, -0.35, side);
  vec3 lab = glass(t);
  // The cards that are behind the glass shine through it, softer the deeper they are.
  vec3 eye = normalize(vWorld - cameraPosition);
  float seen = 0.0; vec2 at = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    if (uCardOn[i] < 0.01) continue;
    vec3 o = (uCards[i] * vec4(vWorld, 1.0)).xyz, d = (uCards[i] * vec4(eye, 0.0)).xyz;
    float far = -o.z / (abs(d.z) < 0.05 ? 0.05 : d.z);
    if (far < 0.0 || far > 14.0) continue;
    vec2 p = o.xy + d.xy * far;
    float blur = 0.22 + far * 0.34;
    float s = uCardOn[i] * (1.0 - smoothstep(-blur, blur, plateDist(p))) * exp(-far * 0.42);
    if (s > seen) { seen = s; at = p; }
  }
  vec2 q = vec2((at.x + (f - 0.5) * 1.3) / 5.398 + 0.793, at.y / 5.398 + 0.5);
  vec3 behind = uStyle > 4 ? uLab[0] : glowLab(q);
  behind = mix(behind, vec3(clamp(glass(0.72).x, 0.0, 0.9), glass(0.72).yz * 1.15), 0.45);
  lab = mix(lab, behind + vec3(0.05 * (f - 0.4), 0.0, 0.0), clamp(seen * 1.05, 0.0, 0.92));
  vec3 colour = shaded(labToRgb(lab), cardShade(vWorld, 0.42, 0.6));
  ${FINISH}
}`, { uGlass }, -1, { side: 2 });
  const glassGroup = new Group();
  glassGroup.add(wall);

  const glass: Backdrop = {
    ...backdrop([space], {
      pose(t, aspect) {
        const narrow = 1 - smooth(0.85, 1.5, aspect);
        const p: Pose = {
          x: mix(-1.3, -0.85, narrow), y: mix(0.7, 0.55, narrow), z: 0, yaw: -0.44, pitch: 0.23, roll: -0.29,
          stack: 1, fan: mix(0.92, 0.58, narrow), inside: 0, cameraX: 0, cameraY: 0, lookY: 0, wide: mix(1.58, 1.36, narrow), tall: 1.84
        };
        if (t === null) return p;
        // Together into the glass, out again alone, once round, and the others come out from behind it.
        p.inside = 6.6 * hill(t, 0.05, 0.24, 0.29, 0.5) - 0.5 * hill(t, 0.44, 0.54, 0.76, 0.95);
        p.fan *= 1 - hill(t, 0.02, 0.2, 0.75, 0.94);
        p.stack = 1 - hill(t, 0.15, 0.24, 0.73, 0.78);
        p.cameraX = 1.6 * Math.sin(t * Math.PI * 2);
        return p;
      },
      turn: (t) => smooth(0.47, 0.75, t),
      colour(recipe) {
        const c = strongest(recipe);
        const l = clamp(c[0], 0.5, chroma(c) < 0.04 ? 0.9 : 0.8) - 0.03;
        put(uGlass, [at(c, l - 0.21), at(c, l - 0.08), at(c, l + 0.05), at(c, Math.min(0.96, l + 0.24), 0.7)]);
      }
    })
  };
  glass.group.add(glassGroup);

  // ---- A card above the dunes ---------------------------------------------------------------------------------------
  const uSand = labs(4);
  const LAND = `
float land(vec2 p) {
  return -4.35 + 0.95 * sin(p.x * 0.23 + 0.6 + 0.5 * sin(p.y * 0.21)) * sin(p.y * 0.19 + 1.1) + 0.42 * sin(p.x * 0.47 - p.y * 0.33 + 2.0) - 0.065 * p.y
    + 0.16 * sin(p.x * 0.9 + p.y * 0.7);
}`;
  const room = piece(new PlaneGeometry(150, 90), IN_WORLD, `
uniform vec3 uSand[4]; varying vec3 vWorld;
/** The shadow of one palm leaf: a bent rib with long, thin leaflets that point to its tip. */
float leaf(vec2 p, float a, float size) {
  p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p / size;
  p.y += 0.055 * p.x * p.x;
  float x = p.x - abs(p.y) * 0.85;
  float on = clamp(x, 0.0, 9.0) / 9.0;
  float reach = 3.1 * pow(on, 0.4) * pow(1.0 - on, 0.55) + 0.02;
  float comb = abs(fract(x * 1.25) - 0.5) * 2.0;
  float thin = mix(0.80, 0.10, clamp(abs(p.y) / reach, 0.0, 1.0));
  float leaflets = smoothstep(thin + 0.22, thin - 0.22, comb) * smoothstep(reach + 0.25, reach - 0.25, abs(p.y));
  float rib = smoothstep(0.16, 0.02, abs(p.y));
  return max(leaflets, rib) * smoothstep(-0.1, 0.3, p.x) * smoothstep(9.2, 8.6, p.x);
}
void main() {
  vec2 p = vWorld.xy; p += vec2(0.34 * p.y, 0.05 * p.x);
  float w = 0.55;
  float panes = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 q = abs(p - vec2(-13.0 + float(i) * 11.4, 5.4)) - vec2(4.6, 7.6);
    float bar = smoothstep(-w, w, abs(p.y - 5.9) - 0.42);
    panes += (1.0 - smoothstep(-w, w, max(q.x, q.y))) * bar;
  }
  float sway = 0.03 * sin(uTime * 0.7);
  float leaves = max(leaf(p - vec2(-19.5, 8.5), 0.10 + sway, 1.25), leaf(p - vec2(-19.0, 13.5), 0.55 - sway, 1.15));
  leaves = max(leaves, max(leaf(p - vec2(19.0, 14.0), 2.75 - sway, 1.2), leaf(p - vec2(20.0, 8.5), 3.12 + sway * 1.4, 1.1)));
  panes *= 1.0 - 0.8 * leaves;
  vec3 lab = mix(uSand[3] - vec3(0.085, -uSand[3].yz * 0.3), vec3(0.972, uSand[3].yz * 0.7), panes);
  lab.x += 0.012 * clamp((vWorld.y - 2.0) / 10.0, -1.0, 1.0);
  vec3 colour = labToRgb(lab);
  ${FINISH}
}`, { uSand }, -3);
  room.position.set(0, 6, -26);
  // Far enough to the camera for a picture as tall as a phone.
  const ground = new PlaneGeometry(90, 66, 150, 140);
  ground.rotateX(-Math.PI / 2);
  ground.translate(0, 0, 13);
  const dunesLand = piece(ground, `${LAND} varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y += land(w.xz); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `${LAND}
uniform vec3 uSand[4]; varying vec3 vWorld;
void main() {
  vec2 p = vWorld.xz;
  float e = 0.05;
  float h = land(p);
  // The camera is sharp near the card and soft before and behind it.
  float soft = clamp(abs(p.y + 1.0) / 9.0, 0.0, 1.0);
  float wave = sin(p.x * 0.31 + 1.9 * sin(p.y * 0.24 + 0.7) + 0.8) + 0.75 * sin(p.y * 0.42 - p.x * 0.12 + 1.2 * sin(p.x * 0.19));
  float other = smoothstep(-0.03 - 0.5 * soft, 0.03 + 0.5 * soft, wave - 0.25);
  float lines = sin((p.y * 0.86 + p.x * 0.28 + 0.55 * sin(p.x * 0.5 + p.y * 0.3)) * 11.0);
  float fine = (1.0 - smoothstep(0.25, 0.8, soft)) * smoothstep(0.75, 0.2, fwidth(p.y) * 5.0);
  vec3 n = normalize(vec3(h - land(p + vec2(e, 0.0)), e, h - land(p + vec2(0.0, e))));
  n = normalize(n + vec3(0.02, 0.0, 0.10) * lines * fine * mix(0.55, 1.0, other));
  float sun = clamp(dot(n, normalize(vec3(-0.62, 0.66, -0.16))) * 1.12, 0.0, 1.0);
  float edge = exp(-pow((wave - 0.25) / (0.10 + 0.4 * soft), 2.0));
  vec3 lab = mix(uSand[0], uSand[1], other);
  lab.x += 0.36 * (sun - 0.72) + 0.03 * edge * (1.0 - soft);
  lab = mix(lab, uSand[2], 0.35 * smoothstep(0.55, 0.05, sun));
  vec3 colour = shaded(labToRgb(lab), cardShade(vWorld, 0.34, 0.5));
  vec3 eye = normalize(cameraPosition - vWorld);
  // The far edge goes over into the wall, as in a photo with little depth.
  float a = mix(1.0, smoothstep(0.02, 0.18, dot(n, eye)), smoothstep(-10.0, -15.0, p.y)) * smoothstep(-19.5, -14.0, p.y);
  gl_FragColor = vec4(colour, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy * 0.71) - 0.5) / 200.0;
}`, { uSand }, -2, { transparent: true });
  const close = piece(screen, FULL_SCREEN, `
uniform vec3 uSand[4]; varying vec2 vAt;
void main() {
  float top = 0.105 + 0.05 * sin(vAt.x * 5.2 + 0.4) + 0.02 * sin(vAt.x * 11.0 + 2.0);
  float a = 1.0 - smoothstep(top - 0.085, top + 0.06, vAt.y);
  float other = smoothstep(0.35, 0.75, vAt.x + 0.12 * sin(vAt.y * 9.0));
  vec3 lab = mix(uSand[0], uSand[1], other); lab.x += 0.05 - 0.5 * max(0.0, 0.09 - vAt.y);
  gl_FragColor = vec4(labToRgb(lab), a * 0.96);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy * 0.71) - 0.5) / 200.0;
}`, { uSand }, 5, { transparent: true, depthTest: false, depthWrite: false });

  const dunes = backdrop([room, dunesLand, close], {
    pose(t, aspect) {
      const narrow = 1 - smooth(0.85, 1.5, aspect);
      const p: Pose = { x: 0, y: 0.75, z: 0, yaw: 0.1, pitch: -0.03, roll: 0, stack: 0, fan: 0, inside: 0, cameraX: 0.6, cameraY: 0.5, lookY: -0.35, wide: mix(2, 1.24, narrow), tall: mix(2.2, 1.9, narrow) };
      if (t === null) return p;
      const s = Math.sin(t * Math.PI * 2);
      p.y += 0.16 * (1 - Math.cos(t * Math.PI * 4));
      p.cameraX += 2.6 * s;
      p.cameraY += 0.5 * (1 - Math.cos(t * Math.PI * 2));
      p.pitch += 0.09 * s;
      p.yaw += 0.22 * Math.sin(t * Math.PI * 4) * (1 - smooth(0.3, 0.4, t) * (1 - smooth(0.75, 0.85, t)));
      return p;
    },
    turn: (t) => smooth(0.3, 0.72, t),
    colour(recipe) {
      const c = strongest(recipe);
      const sand: Lab = [0.83, 0.022, 0.058];
      // A grey card has no colour to give: it gets the green of palms.
      const other = chroma(c) < 0.035 ? ([0.66, -0.07, 0.085] as Lab) : at(c, clamp(c[0], 0.52, 0.72), 0.9);
      const own = at([0.83, mix(sand[1], c[1], 0.12), mix(sand[2], c[2], 0.12)], 0.83);
      put(uSand, [own, other, at(other, other[0] - 0.26), at([0.9, other[1] * 0.1, other[2] * 0.1 + 0.006], 0.9)]);
    }
  });

  // ---- A quiet studio ------------------------------------------------------------------------------------------------
  /** The light grey of the page around it. */
  const uPaper = { value: new Color(0xf5f5f7) };
  const paperWall = piece(new PlaneGeometry(160, 160), IN_WORLD, `
uniform vec3 uPaper; varying vec3 vWorld;
void main() {
  vec3 o = (uCards[0] * vec4(vWorld, 1.0)).xyz, d = (uCards[0] * vec4(normalize(vec3(-0.08, 0.5, 0.86)), 0.0)).xyz;
  float far = -o.z / (abs(d.z) < 0.08 ? 0.08 : d.z);
  vec2 p = o.xy + d.xy * far;
  float all = 0.0; float dist = plateDist(p);
  all += 0.50 * (1.0 - smoothstep(-1.6, 1.9, dist)) + 0.30 * (1.0 - smoothstep(-0.7, 0.7, dist)) + 0.2 * (1.0 - smoothstep(-2.4, 4.2, dist));
  // Seen from its side a card hardly has a shadow.
  all *= far > 0.0 ? smoothstep(0.02, 0.5, abs(d.z)) : 0.0;
  vec3 tint = labToRgb(uStyle > 4 ? mix(uLab[0], uLab[3], 0.25) : glowLab(p / 5.398 + vec2(0.793, 0.5)));
  tint = mix(vec3(dot(tint, vec3(0.3, 0.6, 0.1))), tint, 1.15);
  vec3 colour = uPaper * mix(vec3(1.0), clamp(tint, 0.0, 1.0) * 0.55 + 0.22, all * 0.52);
  ${FINISH}
}`, { uPaper }, -2);
  paperWall.position.z = -4.9;

  const studio = backdrop([paperWall], {
    pose(t, aspect) {
      const narrow = 1 - smooth(0.85, 1.5, aspect);
      const p: Pose = { x: 0, y: 0.2, z: 0, yaw: -0.3, pitch: 0.17, roll: 0.045, stack: 0, fan: 0, inside: 0, cameraX: 0, cameraY: 0, lookY: 0, wide: mix(1.5, 1.2, narrow), tall: 1.62 };
      if (t === null) return p;
      const s = Math.sin(t * Math.PI * 2);
      p.yaw += 0.62 * hill(t, 0.02, 0.22, 0.3, 0.42);
      p.pitch -= 0.26 * s;
      p.roll -= 0.05 * hill(t, 0.05, 0.25, 0.7, 0.95);
      p.y += 0.12 * (1 - Math.cos(t * Math.PI * 4));
      return p;
    },
    turn: (t) => smooth(0.36, 0.74, t),
    colour() {}
  });

  return { glass, dunes, studio };
}
