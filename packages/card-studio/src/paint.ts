import { ART } from './art.glsl';
import { lab } from './colour';
import { learn, learnt, use } from './program';
import { STYLES, type CardRecipe } from './recipe';

/** The card's width compared with its height, as on every bank card. */
export const RATIO = 1.586;

type Art = Pick<CardRecipe, 'style' | 'colours' | 'seed'>;
const DRAWING = `precision highp float; precision highp int;
in vec2 at; out vec4 colour;
${ART}
void main() {
  vec3 c = cardArt(vec2(at.x * ${RATIO}, at.y)).rgb;
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  colour = vec4(c + (h21(gl_FragCoord.xy) - 0.5) / 128.0, 1.0);
}`;

/** One canvas out of sight paints for everybody. */
interface Painter {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  /** Where the colours, the seed, the time and the style go. Null until the first painting. */
  to: Record<'uLab' | 'uSeed' | 'uTime' | 'uStyle', WebGLUniformLocation | null> | null;
}
let shared: Painter | null | undefined;

function begin(): Painter | null {
  // A phone can take its memory away while the page is out of sight. Then a new one starts.
  if (shared?.gl.isContextLost()) shared = undefined;
  if (shared !== undefined) return shared;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  return (shared = gl && { canvas, gl, program: learn(gl, DRAWING), to: null });
}

function painter(): Painter | null {
  const p = begin();
  if (!p || p.to) return p;
  if (!use(p.gl, p.program)) return (shared = null);
  const at = (name: string) => p.gl.getUniformLocation(p.program, name);
  p.to = { uLab: at('uLab'), uSeed: at('uSeed'), uTime: at('uTime'), uStyle: at('uStyle') };
  return p;
}

/** Waits until the designs can be painted, without holding up the page. */
export async function warm(): Promise<void> {
  const p = begin();
  if (p && !p.to) await learnt(p.gl, p.program);
}

/** Paints the flat design into a canvas. False when this browser can't: the caller then keeps its plain colours. */
export function paint(target: HTMLCanvasElement, art: Art, time = 0): boolean {
  const p = painter();
  const flat = target.getContext('2d');
  if (!p?.to || !flat) return false;
  const { canvas, gl, to } = p;
  const { width, height } = target;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  gl.viewport(0, 0, width, height);
  gl.uniform3fv(to.uLab, art.colours.flatMap(lab));
  gl.uniform1f(to.uSeed, art.seed);
  gl.uniform1f(to.uTime, time);
  gl.uniform1i(to.uStyle, STYLES.indexOf(art.style));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  flat.drawImage(canvas, 0, 0);
  return true;
}
