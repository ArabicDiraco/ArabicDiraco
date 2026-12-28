import {
  CanvasTexture, Color, DirectionalLight, DoubleSide, Group, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  NeutralToneMapping, NoColorSpace, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3,
  WebGLRenderer, BackSide, type BufferGeometry, type IUniform
} from 'three';
import { ART } from './art.glsl';
import { backdrops, type Backdrop, type Pose } from './backdrops';
import { lab } from './colour';
import { CHIP, drawBack, drawChip, drawFront, inks, type Assets, type BackWords } from './face';
import { SHADE } from './light.glsl';
import { warm } from './paint';
import { STYLES, goldChip, type CardRecipe, type FinishName } from './recipe';
import { CARD, plate } from './shape';

export interface StageOptions {
  assets: Assets;
  /** Shown faintly on the card while the name is empty. */
  emptyName: string;
  words: BackWords;
  /** For people who ask for less motion: the card moves only under their finger. */
  still?: boolean;
  /** Sharpness: at most this many points per pixel. */
  sharpness?: number;
  onplaying?: (playing: boolean) => void;
}

const STACK = 4;
/** One round of "Play", in seconds. */
export const ROUND = 9;

const FINISH: Record<FinishName, Partial<MeshPhysicalMaterial> & { grain: number }> = {
  satin: { metalness: 0, roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.42, envMapIntensity: 0.9, anisotropy: 0, grain: 0 },
  glass: { metalness: 0, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1, anisotropy: 0, grain: 0 },
  metal: { metalness: 1, roughness: 0.36, clearcoat: 0, clearcoatRoughness: 0.3, envMapIntensity: 1.25, anisotropy: 0.55, grain: 1 }
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };

/** The lamps of a photo studio, for the reflections. Nobody sees them directly. */
function studioLight(renderer: WebGLRenderer) {
  const room = new Scene();
  const lamp = (w: number, h: number, x: number, y: number, z: number, power: number, tint = 0xffffff) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const sky = new Mesh(new SphereGeometry(30, 32, 16), new ShaderMaterial({
    side: BackSide,
    vertexShader: 'varying vec3 at; void main() { at = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 at; void main() { float h = at.y * 0.5 + 0.5; gl_FragColor = vec4(mix(vec3(0.34, 0.34, 0.36), vec3(0.98, 0.99, 1.0), smoothstep(0.1, 0.95, h)), 1.0); }'
  }));
  room.add(sky);
  lamp(16, 7, -4, 13, 5, 3.4);
  lamp(2.2, 15, -13, 2, 6, 7);
  lamp(1.1, 14, 14, 1, 3, 7.5);
  lamp(9, 5, 5, 4, 15, 1.5);
  lamp(18, 3, 0, -13, 4, 0.5);
  const maker = new PMREMGenerator(renderer);
  const made = maker.fromScene(room, 0.012, 0.1, 100);
  maker.dispose();
  room.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return made;
}

export function createStage(canvas: HTMLCanvasElement, first: CardRecipe, options: StageOptions) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('This browser has no 3D.');
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: false });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 120);
  let surroundings = studioLight(renderer);
  scene.environment = surroundings.texture;
  const sun = new DirectionalLight(0xffffff, 0.9);
  sun.position.set(-5, 8, 9);
  scene.add(sun);

  let recipe = first;
  const inkCanvas = document.createElement('canvas'), backCanvas = document.createElement('canvas');
  const paper = (from: HTMLCanvasElement) => {
    const t = new CanvasTexture(from);
    t.colorSpace = NoColorSpace;
    t.premultiplyAlpha = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  let ink = paper(inkCanvas), back = paper(backCanvas);
  const art: Record<string, IUniform> = {
    uLab: { value: recipe.colours.map((c) => new Vector3(...lab(c))) },
    uSeed: { value: recipe.seed },
    uTime: { value: 0 },
    uStyle: { value: STYLES.indexOf(recipe.style) }
  };
  const shade: Record<string, IUniform> = {
    uCards: { value: Array.from({ length: STACK }, () => new Matrix4()) },
    uCardOn: { value: [1, 0, 0, 0] },
    uSun: { value: new Vector3(-0.42, 0.72, 0.62).normalize() }
  };
  const look = { uInk: { value: ink }, uBack: { value: back }, uGrain: { value: 0 }, uRelief: { value: 1 }, uEdge: { value: 0 }, uBend: { value: 0 }, uAcross: { value: new Vector3() }, uUp: { value: new Vector3() } };

  /** Our designs on the material of three.js, which does the light. */
  function material(part: 'front' | 'back' | 'edge') {
    const m = new MeshPhysicalMaterial({ color: 0xffffff });
    m.defines = { ...m.defines, USE_UV: '' };
    m.customProgramCacheKey = () => `card-${part}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, art, shade, look);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vAt; uniform sampler2D uInk; uniform sampler2D uBack; uniform float uGrain; uniform float uRelief; uniform float uEdge; uniform float uBend; uniform vec3 uAcross; uniform vec3 uUp;
${ART}${SHADE}
vec3 fromScreen(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`)
        .replace('#include <color_fragment>', `
vec4 art = cardArt(vec2(vUv.x * 1.586, vUv.y));
vec4 ink = ${part === 'front' ? 'texture2D(uInk, vUv)' : part === 'back' ? 'texture2D(uBack, vUv)' : 'vec4(0.0)'};
vec3 inkColour = ink.a > 0.003 ? fromScreen(clamp(ink.rgb / ink.a, 0.0, 1.0)) : vec3(0.0);
${part === 'back' ? 'art.rgb *= 0.86;' : ''}
${part === 'edge' ? 'art.rgb = mix(art.rgb, vec3(1.0), uEdge);' : ''}
diffuseColor.rgb = mix(art.rgb, inkColour, ink.a);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
roughnessFactor += uGrain * 0.10 * (h21(vec2(floor(vUv.y * 900.0), floor(vUv.x * 7.0))) - 0.5);
roughnessFactor = mix(roughnessFactor, 0.42, ink.a);`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - ink.a);')
        .replace('#include <normal_fragment_maps>', `
${part === 'edge' ? '' : `
float high = art.w * uRelief;
vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition);
vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
float det = dot(sx, r1);
vec2 dh = vec2(dFdx(high), dFdy(high)) * 5.4;
normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
// A card is never quite flat: a very slight bend lets the light run over it. And the letters stand a hair above it.
vec2 bend = (vUv - 0.5) * uBend;
${part === 'front' ? 'bend -= vec2(texture2D(uInk, vUv + vec2(0.0011, 0.0)).a - texture2D(uInk, vUv - vec2(0.0011, 0.0)).a, texture2D(uInk, vUv + vec2(0.0, 0.0017)).a - texture2D(uInk, vUv - vec2(0.0, 0.0017)).a) * 0.22;' : ''}
normal = normalize(normal + (viewMatrix * vec4(uAcross * bend.x + uUp * bend.y, 0.0)).xyz);`}`)
        .replace('#include <opaque_fragment>', `outgoingLight = shaded(outgoingLight, cardShade(vAt, 0.30, 0.66));
#include <opaque_fragment>`);
    };
    return m;
  }

  const shape: BufferGeometry = plate(CARD.width, CARD.height, CARD.radius, CARD.depth, 0.032);
  const materials = [material('front'), material('back'), material('edge')];
  const chipShape = plate(CHIP.width * CARD.width, CHIP.height * CARD.width, 0.16, 0.03, 0.012);
  const chipCanvas = document.createElement('canvas');
  drawChip(chipCanvas);
  const chipLines = new CanvasTexture(chipCanvas);
  chipLines.anisotropy = 4;
  const chipMaterial = new MeshPhysicalMaterial({ color: 0xe9d3a4, metalness: 1, roughness: 0.3, map: chipLines, bumpMap: chipLines, bumpScale: 1.2, envMapIntensity: 1.25 });

  /** A card with a chip. The first is the one people make, the others lie behind it. */
  const cards = Array.from({ length: STACK }, () => {
    const g = new Group();
    const chip = new Mesh(chipShape, chipMaterial);
    chip.position.set((CHIP.left + CHIP.width / 2 - 0.5) * CARD.width, CARD.height / 2 - CHIP.middle * CARD.width, CARD.depth / 2 + 0.004);
    g.add(new Mesh(shape, materials), chip);
    scene.add(g);
    return g;
  });

  const places: Record<CardRecipe['backdrop'], Backdrop> = backdrops(shade, art);
  for (const p of Object.values(places)) scene.add(p.group);

  // ---- Where the card is -------------------------------------------------------------------------------------------
  /** What people do with their finger, on top of the pose. */
  const turn = { yaw: 0, pitch: 0, speed: 0, held: false };
  /** Half turns: odd shows the back. */
  let halves = 0, flip = 0;
  let playing = false, clock = 0, artClock = 0;
  /** What is left of a whole turn, from 1 to 0, or from -1 to 0. */
  let spin = 0;
  /** The first second and a half: the card swings once, so that everybody sees that it can turn. */
  let opened = options.still ? 1 : 0;
  let aspect = 1;

  const target = (): Pose => places[recipe.backdrop].pose(playing ? (clock % ROUND) / ROUND : null, aspect);
  /** Where it is now. It follows the target softly, so nothing jumps when someone stops it or takes another background. */
  let now: Pose = target();
  let settled = false;

  function follow(dt: number) {
    const to = target();
    const part = options.still || dt < 0 ? 1 : 1 - Math.exp(-dt * (playing ? 9 : 4.5));
    let most = 0;
    for (const key of Object.keys(to) as (keyof Pose)[]) {
      most = Math.max(most, Math.abs(to[key] - now[key]));
      now[key] = mix(now[key], to[key], part);
    }
    settled = most < 0.0008;
    if (settled) now = to;
  }

  const off = new Vector3();
  function pose() {
    const p = now;
    const place = places[recipe.backdrop];
    // Out of the glass it comes nearer, so there a smaller swing keeps its corners in the picture.
    const swing = recipe.backdrop === 'glass' ? 0.42 : 0.62;
    const own = turn.yaw - swing * Math.sin(Math.PI * ease(opened)) + flip * Math.PI + (spin + (playing ? place.turn((clock % ROUND) / ROUND) : 0)) * Math.PI * 2;
    const front = cards[0];
    front.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
    // Out of the glass before it turns: a card can't turn halfway through a wall.
    const side = Math.abs(Math.sin(own)) + Math.max(0, -Math.cos(own)) * 0.5 + Math.abs(turn.pitch) * 1.4;
    const free = p.stack > 0 || recipe.backdrop === 'glass' ? ease(side * 1.7) : 0;
    off.set(-p.inside + free * 1.5, 0, free * 3.1).applyEuler(front.rotation);
    front.position.set(p.x + off.x, p.y + off.y, p.z + off.z);
    front.rotation.set(p.pitch + turn.pitch, p.yaw + own, p.roll, 'YXZ');
    for (let i = 1; i < STACK; i++) {
      const g = cards[i];
      g.visible = p.stack > 0.02;
      shade.uCardOn.value[i] = g.visible ? p.stack : 0;
      // The others stay where they are: only the first turns with the finger.
      g.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
      off.set(i * 0.98 * p.fan - p.inside, -i * 0.52 * p.fan, -i * (0.24 + 0.52 * p.fan)).applyEuler(g.rotation);
      g.position.set(p.x + off.x, p.y + off.y, p.z + off.z);
    }
    const half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(p.cameraX, p.cameraY, Math.max((CARD.width * p.wide) / (2 * half * aspect), (CARD.height * p.tall) / (2 * half)));
    camera.lookAt(p.cameraX * 0.35, p.lookY, 0);
    look.uAcross.value.set(1, 0, 0).applyEuler(front.rotation);
    look.uUp.value.set(0, 1, 0).applyEuler(front.rotation);
    cards.forEach((g, i) => {
      g.updateMatrixWorld();
      shade.uCards.value[i].copy(g.matrixWorld).invert();
    });
    // The glass stands as the card does, and stays when the card moves.
    const wall = places.glass.group.children[1];
    wall.position.set(p.x, p.y, p.z);
    wall.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
  }

  function apply() {
    recipe.colours.forEach((c, i) => art.uLab.value[i].set(...lab(c)));
    art.uSeed.value = recipe.seed;
    art.uStyle.value = STYLES.indexOf(recipe.style);
    const { grain, ...finish } = FINISH[recipe.finish];
    for (const m of materials) Object.assign(m, finish);
    look.uGrain.value = grain;
    look.uBend.value = recipe.finish === 'metal' ? 0.5 : 0.16;
    look.uRelief.value = recipe.finish === 'metal' ? 1.4 : recipe.finish === 'glass' ? 0.55 : 1;
    look.uEdge.value = recipe.finish === 'glass' ? 0.42 : recipe.finish === 'metal' ? 0.1 : 0.06;
    chipMaterial.color.set(goldChip(recipe) ? CHIP.gold : CHIP.silver);
    for (const [name, p] of Object.entries(places)) {
      p.group.visible = name === recipe.backdrop;
      if (p.group.visible) p.colour(recipe);
    }
  }

  // ---- Drawing -----------------------------------------------------------------------------------------------------
  let frame = 0, last = 0, seen = true, gone = false;
  /** The graphics chip knows how to draw this. Until then there is nothing to see, but the page doesn't stand still. */
  let able = false;
  /** What part of the sharpness a picture gets while it moves. A slow phone gets less, and always a sharp one at the end. */
  let part = 1, run = 0, since = 0;
  const busy = () => playing || !settled || turn.held || Math.abs(turn.speed) > 0.002 || Math.abs(turn.yaw) > 0.001 || Math.abs(turn.pitch) > 0.001 || flip !== halves || spin !== 0 || opened < 1;

  function move(dt: number) {
    if (playing) { clock += dt; artClock += dt; }
    if (opened < 1) opened = Math.min(1, opened + dt / 1.9);
    if (spin) {
      // Fast in the middle and soft at the end.
      const left = Math.abs(spin);
      spin = left < 0.002 ? 0 : Math.sign(spin) * Math.max(0, left - dt * (0.12 + 2.6 * Math.min(1, left * 1.6)));
    }
    if (!turn.held) {
      turn.yaw += turn.speed * dt;
      turn.speed *= Math.exp(-dt * 3.2);
      // More than a quarter turn: it goes on to the other side.
      const over = Math.round(turn.yaw / Math.PI);
      if (over) { halves += over; flip += over; turn.yaw -= over * Math.PI; }
      const back = 1 - Math.exp(-dt * (Math.abs(turn.speed) > 0.6 ? 0.6 : 4.2));
      turn.yaw -= turn.yaw * back;
      turn.pitch -= turn.pitch * back;
    }
    flip += (halves - flip) * (1 - Math.exp(-dt * 6.5));
    if (Math.abs(halves - flip) < 0.0005) { flip = halves % 2; halves = flip; }
    art.uTime.value = artClock;
    follow(dt);
  }

  function draw() {
    pose();
    renderer.render(scene, camera);
  }

  /** Ten pictures took more than 0.4 seconds: from now on fewer dots. (A phone that saves power makes 30 a second; that is fine.) */
  function pace(now: number) {
    run += 1;
    if (run === 4) since = now;
    if (run < 14) return;
    const slow = now - since > 400;
    if (slow && part > 0.5) part = Math.max(0.5, part * 0.75);
    run = slow ? 0 : 4;
    since = now;
  }

  function tick(now: number) {
    frame = 0;
    if (gone || !able) return;
    // A slow phone skips moments in a video, so that the whole round is in it. On the page nothing may jump.
    const dt = clamp((now - last) / 1000, 0, film ? 1 : 0.05);
    last = now;
    move(dt);
    const on = busy();
    if (!film) {
      pace(now);
      sharp(on ? part : 1);
    }
    draw();
    if (on && seen) next();
  }
  function next() {
    if (frame || gone) return;
    frame = requestAnimationFrame(tick);
  }
  /** Draws again; the clock doesn't count the time that nothing moved. */
  function wake() {
    settled = false;
    if (!frame) {
      last = performance.now();
      run = 0;
    }
    next();
  }

  /** While a video is made: its size, whatever the size on the page. */
  let film: { width: number; height: number } | null = null;
  /** The size on the page, and the sharpness of the last picture. */
  let box = { width: 0, height: 0 }, shown = 1;

  function fit(width: number, height: number, ratio: number) {
    aspect = width / height;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  function sharp(to: number, always = false) {
    if (!box.width || !box.height || (to === shown && !always)) return;
    shown = to;
    fit(box.width, box.height, Math.min(window.devicePixelRatio || 1, options.sharpness ?? 2) * to);
  }
  function resize() {
    box = canvas.parentElement!.getBoundingClientRect();
    if (film) fit(film.width, film.height, 1);
    else sharp(shown, true);
    wake();
  }
  /** After a phone took the memory of the 3D picture away and gave it back. The old light went with it. */
  function restore() {
    surroundings = studioLight(renderer);
    scene.environment = surroundings.texture;
    wake();
  }
  canvas.addEventListener('webglcontextrestored', restore);

  let drawing = 0, drawn = '';
  /** Logo, name and sticker. The newest wins when someone types fast. */
  async function letters(): Promise<void> {
    await warm();
    if (gone) return;
    const what = [recipe.name, recipe.sticker, recipe.style === 'wing', JSON.stringify(inks(recipe))].join('|');
    if (what === drawn) return;
    drawn = what;
    const mine = ++drawing;
    const a = document.createElement('canvas'), b = document.createElement('canvas');
    await Promise.all([drawFront(a, recipe, options.assets, options.emptyName), drawBack(b, recipe, options.assets, options.words)]);
    if (mine !== drawing || gone) return;
    ink.dispose();
    back.dispose();
    look.uInk.value = ink = paper(a);
    look.uBack.value = back = paper(b);
    wake();
  }

  apply();
  resize();
  /** The browser can say when a program is ready. Where it can't, there is nothing to win by asking early. */
  const tells = renderer.extensions.has('KHR_parallel_shader_compile');
  const learn = (what: Group) => (gone || !tells ? null : renderer.compileAsync(what, camera, scene));
  const ready = Promise.all([learn(cards[0]), learn(places[recipe.backdrop].group), letters()]).then(() => {
    able = true;
    wake();
    // The other backgrounds after that, one by one, so that choosing one doesn't hold up the page either.
    void Object.values(places).reduce<Promise<unknown>>((before, p) => before.then(() => learn(p.group)), Promise.resolve());
  });
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas.parentElement!);

  return {
    /** When the card can be seen, with its logo and letters. */
    ready,
    /** Changes the card. With `spin` it turns round once, and has the new design when it is back. */
    set(to: CardRecipe, { spin: turning = false } = {}) {
      recipe = to;
      if (turning && !options.still) spin = 1;
      apply();
      wake();
      return letters();
    },
    /** Shows the other side. */
    turnOver() {
      halves += 1;
      if (options.still) flip = halves;
      wake();
    },
    get playing() { return playing; },
    play(on: boolean) {
      if (on === playing) return;
      // What is left of the turn it was making.
      if (!on) spin = places[recipe.backdrop].turn((clock % ROUND) / ROUND) % 1;
      if (spin > 0.5) spin -= 1;
      playing = on;
      if (on) clock = 0;
      options.onplaying?.(on);
      wake();
    },
    hold() { turn.held = true; turn.speed = 0; wake(); },
    drag(dx: number, dy: number, dt: number) {
      const yaw = dx * 0.0105;
      turn.yaw += yaw;
      turn.pitch = clamp(turn.pitch + dy * 0.006, -0.6, 0.6);
      turn.speed = dt > 0 ? clamp(mix(turn.speed, yaw / dt, 0.4), -14, 14) : turn.speed;
      wake();
    },
    letGo() { turn.held = false; if (options.still) turn.speed = 0; wake(); },
    /** Only draws while the card can be seen. */
    show(on: boolean) { seen = on; if (on) wake(); },
    /** For pictures: one moment, at any size. */
    still(at: { width: number; height: number; time?: number | null; yaw?: number; pitch?: number; art?: number }) {
      const was = { playing, clock, artClock, yaw: turn.yaw, pitch: turn.pitch, opened, spin, now: { ...now } };
      if (at.time !== undefined) { playing = at.time !== null; clock = (at.time ?? 0) * ROUND; }
      if (at.art !== undefined) art.uTime.value = at.art;
      if (at.yaw !== undefined) turn.yaw = at.yaw;
      if (at.pitch !== undefined) turn.pitch = at.pitch;
      opened = 1; spin = 0;
      fit(at.width, at.height, 1);
      now = target();
      draw();
      return () => {
        ({ playing, clock, artClock, opened, spin, now } = was);
        Object.assign(turn, { yaw: was.yaw, pitch: was.pitch });
        art.uTime.value = artClock;
        resize();
      };
    },
    /** Plays one round from the start at this size, for a video. Call what comes back to stop. */
    film(size: { width: number; height: number }) {
      film = size;
      opened = 1;
      spin = 0;
      playing = false;
      resize();
      this.play(true);
      now = target();
      return () => {
        film = null;
        this.play(false);
        resize();
      };
    },
    canvas,
    dispose() {
      gone = true;
      canvas.removeEventListener('webglcontextrestored', restore);
      cancelAnimationFrame(frame);
      watcher.disconnect();
      for (const x of [shape, chipShape, chipMaterial, chipLines, ink, back, surroundings, ...materials]) x.dispose();
      for (const p of Object.values(places)) p.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}

export type Stage = ReturnType<typeof createStage>;
