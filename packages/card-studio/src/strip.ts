import { design } from './flat';
import { RATIO, warm } from './paint';
import { learn, learnt, use } from './program';
import type { CardRecipe } from './recipe';

type Look = Pick<CardRecipe, 'style' | 'colours' | 'seed'>;

/** Sizes of the row, in pixels of the page. The buttons that lie over it use the same ones. */
export interface StripSize {
  /** Width of the card in the middle. */
  card: number;
  /** From the middle of one card to the middle of the next. */
  pitch: number;
  height: number;
}
export function stripSize(width: number): StripSize {
  const card = Math.round(Math.min(232, Math.max(168, width * 0.54)));
  return { card, pitch: Math.round(card * 0.84 + 18), height: Math.round((card / RATIO) * 1.12) };
}

const COLUMNS = 4;
const CELL = 384;
const ROW = Math.round(CELL / RATIO);

/**
 * The row of designs: the one in the middle lies flat, its neighbours bend to the edge of the screen like cards behind a
 * thick lens, with a little of the rainbow at their rim. Null when this browser can't draw it: the caller shows plain cards.
 */
export async function createStrip(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) return null;
  const program = learn(gl, `precision highp float; precision highp int;
in vec2 at; out vec4 colour;
uniform sampler2D uAll; uniform vec2 uSize; uniform float uCard; uniform float uPitch; uniform float uAt; uniform float uCount; uniform float uSkip; uniform float uRows; uniform vec3 uPage; uniform float uPixel;
/** One colour of the picture at one point. The rim differs a little for red, green and blue. */
vec4 look(vec2 p, float bend) {
  float half_ = uSize.x * 0.5, x = abs(p.x);
  float from = uCard * 0.5 + 8.0;
  float e = clamp((x - from) / max(half_ - from, 1.0), 0.0, 1.0);
  float lens = 1.0 + bend * e * e;
  float n = floor(uAt + p.x / uPitch + 0.5);
  for (float k = -1.0; k <= 1.0; k += 1.0) {
    float i = n + k;
    if (i < 0.0 || i >= uCount) continue;
    float d = i - uAt;
    float scale = mix(1.0, 0.68, smoothstep(0.0, 1.0, abs(d)));
    vec2 size = vec2(uCard, uCard / ${RATIO}) * scale;
    vec2 q = vec2(p.x - d * uPitch, p.y / lens);
    vec2 r = abs(q) - size * 0.5 + 13.0 * scale;
    float edge = length(max(r, 0.0)) + min(max(r.x, r.y), 0.0) - 13.0 * scale;
    if (edge > uPixel) continue;
    vec2 uv = clamp(q / size + 0.5, vec2(0.004, 0.006), vec2(0.996, 0.994));
    float place = i + uSkip;
    vec2 cell = vec2(mod(place, ${COLUMNS}.0), floor(place / ${COLUMNS}.0));
    vec3 c = texture(uAll, vec2((cell.x + uv.x) / ${COLUMNS}.0, (cell.y + 1.0 - uv.y) / uRows)).rgb;
    // The bent part catches a little more light.
    c += 0.10 * e * e * (1.0 - c);
    return vec4(c, clamp(0.5 - edge / uPixel, 0.0, 1.0));
  }
  return vec4(uPage, 0.0);
}
void main() {
  vec2 p = (at - 0.5) * uSize;
  vec4 r = look(p, 0.50), g = look(p, 0.455), b = look(p, 0.415);
  colour = vec4(mix(uPage.r, r.r, r.a), mix(uPage.g, g.g, g.a), mix(uPage.b, b.b, b.a), 1.0);
}`);
  await Promise.all([learnt(gl, program), warm()]);
  if (!use(gl, program)) return null;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uAt = at('uAt'), uCount = at('uCount'), uSkip = at('uSkip'), uPage = at('uPage');
  const one = document.createElement('canvas');
  let count = 0, made = 0, mine = '';
  let size: StripSize = stripSize(390);
  let width = 0;
  /** Every design has its own place in one picture. The first is for the one that someone made. */
  const put = (i: number, look: Look) => {
    design(one, look, CELL);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * ROW, gl.RGBA, gl.UNSIGNED_BYTE, one);
  };

  return {
    /** Paints our own designs, one at a time, so that the page goes on meanwhile. After that a frame costs almost nothing. */
    async fill(looks: Look[]) {
      const rows = Math.ceil((looks.length + 1) / COLUMNS);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, COLUMNS * CELL, rows * ROW, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.uniform1f(at('uRows'), rows);
      for (const [i, look] of looks.entries()) {
        put(i + 1, look);
        await new Promise((next) => setTimeout(next));
      }
      made = looks.length;
      this.own(null);
    },
    /** The one that someone made stands before ours. */
    own(look: Look | null) {
      const key = look ? [look.style, look.colours, look.seed].join() : '';
      if (look && key !== mine) put(0, look);
      mine = key || mine;
      count = made + (look ? 1 : 0);
      gl.uniform1f(uCount, count);
      gl.uniform1f(uSkip, look ? 0 : 1);
    },
    resize(to: number): StripSize {
      width = to;
      size = stripSize(to);
      const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(to * ratio);
      canvas.height = Math.round(size.height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at('uSize'), to, size.height);
      gl.uniform1f(at('uCard'), size.card);
      gl.uniform1f(at('uPitch'), size.pitch);
      gl.uniform1f(at('uPixel'), 1 / ratio);
      return size;
    },
    /** `where`: 0 is the first design in the middle, 1.5 halfway between the second and the third. `page`: the colour behind it. */
    draw(where: number, page: [number, number, number]) {
      if (!width || !count || gl.isContextLost()) return;
      gl.uniform1f(uAt, where);
      gl.uniform3f(uPage, page[0] / 255, page[1] / 255, page[2] / 255);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

export type Strip = Awaited<ReturnType<typeof createStrip>>;
