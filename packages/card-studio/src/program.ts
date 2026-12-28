/** One triangle that is larger than the canvas: `at` runs from 0 to 1 over it. */
const WHOLE = `#version 300 es
out vec2 at; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; at = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

/** Gives the graphics chip a drawing to learn. It does so in the background: wait with `learnt` before using it. */
export function learn(gl: WebGL2RenderingContext, drawing: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [type, text] of [[gl.VERTEX_SHADER, WHOLE], [gl.FRAGMENT_SHADER, `#version 300 es\n${drawing}`]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

/** Asking too early makes the whole page wait, so where the browser can tell, this asks whether it is time to ask. */
export async function learnt(gl: WebGL2RenderingContext, program: WebGLProgram): Promise<void> {
  const later = gl.getExtension('KHR_parallel_shader_compile');
  while (later && !gl.isContextLost() && !gl.getProgramParameter(program, later.COMPLETION_STATUS_KHR)) await new Promise((next) => setTimeout(next, 12));
}

/** Takes the program into use. False when this device can't draw it. */
export function use(gl: WebGL2RenderingContext, program: WebGLProgram): boolean {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.error('[card]', gl.getProgramInfoLog(program));
    return false;
  }
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  return true;
}
