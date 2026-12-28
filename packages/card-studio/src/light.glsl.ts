/** The shadow of the cards on whatever lies behind them, calculated from their real place: close by it is sharp, far away soft. */
export const SHADE = /* glsl */ `
uniform mat4 uCards[4];
uniform float uCardOn[4];
uniform vec3 uSun;
float plateDist(vec2 p) { vec2 q = abs(p) - vec2(4.28, 2.699) + 0.36; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.36; }
float cardShade(vec3 world, float soft, float strength) {
  float lit = 1.0;
  for (int i = 0; i < 4; i++) {
    if (uCardOn[i] < 0.01) continue;
    vec3 o = (uCards[i] * vec4(world, 1.0)).xyz;
    vec3 d = (uCards[i] * vec4(uSun, 0.0)).xyz;
    float t = -o.z / (abs(d.z) < 0.06 ? 0.06 * (d.z < 0.0 ? -1.0 : 1.0) : d.z);
    if (t < 0.03) continue;
    float blur = 0.05 + t * soft;
    float dark = 1.0 - smoothstep(-blur, blur, plateDist(o.xy + d.xy * t));
    lit *= 1.0 - uCardOn[i] * dark * strength / (1.0 + t * soft * 0.55);
  }
  return lit;
}
/** Shadow on something with a colour: the colour gets deeper, not grey. */
vec3 shaded(vec3 colour, float lit) {
  vec3 own = colour / max(max(colour.r, colour.g), max(colour.b, 0.001));
  return colour * pow(vec3(clamp(lit, 0.02, 1.0)), mix(vec3(1.55), vec3(0.62), own));
}
`;

/** The surroundings of each backdrop. They draw their own light, so they cost a phone almost nothing. */
export const NOISE = /* glsl */ `
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
`;
