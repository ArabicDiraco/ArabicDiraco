/**
 * The designs of the card, calculated for every point instead of stored as pictures: they stay sharp at any size, take any
 * colours, and can move. The 3D card (scene.ts) and the flat one (paint.ts) use this same text.
 *
 * `cardArt(p)`: p.x from 0 to 1.586 (left to right), p.y from 0 to 1 (bottom to top). Gives the colour (linear light) and,
 * in the last number, how high the surface is there, for light that falls over a pattern.
 */
export const ART = /* glsl */ `
uniform vec3 uLab[4];
uniform float uSeed;
uniform float uTime;
uniform int uStyle;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float s1(float n) { return fract(sin(uSeed * 12.9898 + n * 78.233) * 43758.5453); }
vec3 labToRgb(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return max(vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
                 -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
                 -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0.0);
}
/** Along the four colours: 0 is the first, 1 the last. */
vec3 ramp(float x) {
  x = clamp(x, 0.0, 1.0) * 3.0;
  vec3 a = mix(uLab[0], uLab[1], smoothstep(0.0, 1.0, x));
  a = mix(a, uLab[2], smoothstep(1.0, 2.0, x));
  return mix(a, uLab[3], smoothstep(2.0, 3.0, x));
}

/** Four soft lights that lean into each other. */
vec3 glowLab(vec2 p) {
  float t = uTime * 0.35;
  p += 0.17 * vec2(sin(p.y * 2.3 + t * 0.7 + s1(1.0) * 6.28), cos(p.x * 2.1 - t * 0.6 + s1(2.0) * 6.28));
  p += 0.07 * vec2(sin(p.y * 5.1 - t * 0.5 + s1(3.0) * 6.28), cos(p.x * 4.3 + t * 0.4 + s1(4.0) * 6.28));
  vec3 sum = vec3(0.0); float all = 0.0;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    vec2 at = vec2(0.793, 0.5) + vec2(0.86, 0.56) * vec2(cos(f * 1.571 + s1(5.0) * 6.28 + 0.4 * sin(t * 0.3 + f)), sin(f * 1.571 + s1(5.0) * 6.28 + 0.4 * cos(t * 0.27 + f)));
    float d = dot(p - at, p - at);
    float w = 1.0 / pow(d + 0.035, 1.75);
    sum += uLab[i] * w; all += w;
  }
  return sum / all;
}

/** Cloth in the wind: how deep the fold is at p. */
float fold(vec2 p) {
  float t = uTime * 0.22;
  float a = s1(1.0) * 6.28;
  vec2 q = mat2(cos(0.5 + a * 0.12), -sin(0.5 + a * 0.12), sin(0.5 + a * 0.12), cos(0.5 + a * 0.12)) * p * 1.55 + a;
  for (float i = 1.0; i < 5.0; i++) {
    q.x += 0.62 / i * cos(i * 1.7 * q.y + t + s1(i) * 6.28);
    q.y += 0.46 / i * cos(i * 1.45 * q.x - t * 0.8 + s1(i + 9.0) * 6.28);
  }
  return 0.5 + 0.5 * sin(q.x * 1.9 + q.y * 1.1);
}

/** One eight-pointed star: two squares, one turned. Negative inside. */
float star(vec2 p, float a) {
  vec2 q = abs(p); vec2 r = abs(vec2(p.x + p.y, p.y - p.x) * 0.70710678);
  return min(max(q.x, q.y), max(r.x, r.y)) - a;
}

/** Inside a four-cornered shape (corners in order): 1 inside, soft at the edge. */
float inside(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  vec4 e = vec4((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x), (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x),
                (d.x - c.x) * (p.y - c.y) - (d.y - c.y) * (p.x - c.x), (a.x - d.x) * (p.y - d.y) - (a.y - d.y) * (p.x - d.x));
  e /= vec4(distance(a, b), distance(b, c), distance(c, d), distance(d, a)) + 1e-5;
  float m = min(min(e.x, e.y), min(e.z, e.w));
  float w = max(fwidth(m), 1e-4);
  return smoothstep(-w, w, m);
}

vec4 cardArt(vec2 p) {
  vec3 lab; float high = 0.0;
  if (uStyle == 0) {                     // glow
    lab = glowLab(p);
  } else if (uStyle == 1) {              // silk
    float f = fold(p);
    vec2 e = vec2(0.006, 0.0);
    vec2 g = vec2(fold(p + e.xy) - f, fold(p + e.yx) - f) / e.x;
    vec3 n = normalize(vec3(-g * 0.55, 1.0));
    float light = dot(n, normalize(vec3(-0.45, 0.62, 0.72)));
    lab = ramp(0.04 + 0.92 * f);
    lab.x += 0.26 * (light - 0.66) + 0.17 * pow(max(light, 0.0), 22.0);
    high = f * 0.05;
  } else if (uStyle == 2) {              // reeded glass
    float n = 15.0;
    float x = p.x * n / 1.586;
    float f = fract(x) - 0.5;
    vec2 q = vec2(p.x + (f * abs(f) * 2.0 - f * 0.4) * 0.85, p.y + 0.05 * f);
    lab = glowLab(q);
    lab.x += 0.10 * (0.32 - f * 0.9) * (0.65 + 0.35 * p.y) - 0.05 * smoothstep(0.42, 0.5, f) + 0.05 * smoothstep(-0.44, -0.5, f);
    high = 0.0032 * cos(f * 6.2832);
  } else if (uStyle == 3) {              // stars
    lab = glowLab(p);
    float size = 0.236; vec2 q = p - vec2(0.793, 0.5);
    vec2 cell = mod(q + size * 0.5, size) - size * 0.5;
    float a = size * 0.35355;
    float d = star(cell, a);
    float w = max(fwidth(d), 1e-4);
    float line = 1.0 - smoothstep(0.0021, 0.0021 + w * 1.4, abs(d));
    float inner = 1.0 - smoothstep(0.0013, 0.0013 + w * 1.4, abs(star(cell * mat2(0.9239, 0.3827, -0.3827, 0.9239), a * 0.56)));
    lab.x += mix(-0.012, 0.022, smoothstep(w, -w, d));
    lab = mix(lab, mix(uLab[2], vec3(0.95, uLab[2].yz * 0.6), 0.22), max(line * 0.72, inner * 0.38));
    high = 0.004 * (1.0 - smoothstep(0.0, 0.006 + w * 2.0, abs(d)));
  } else if (uStyle == 4) {              // dunes
    float t = uTime * 0.12;
    lab = mix(uLab[1], uLab[0], smoothstep(0.35, 1.15, p.y + 0.12 * p.x));
    for (int i = 0; i < 6; i++) {
      float f = float(i);
      float y = 0.80 - f * 0.150 + 0.085 * sin(p.x * (1.5 + 0.35 * f) + s1(f) * 6.28 + t * (0.5 + 0.2 * f)) + 0.03 * sin(p.x * (3.4 + f) + s1(f + 7.0) * 6.28 - t);
      float d = y - p.y;
      float w = max(fwidth(d), 1e-4);
      vec3 sand = ramp(0.30 + f * 0.128);
      float slope = cos(p.x * (1.5 + 0.35 * f) + s1(f) * 6.28 + t * (0.5 + 0.2 * f));
      sand.x += 0.10 * exp(-d * 9.0) - 0.09 * smoothstep(0.0, 0.32, d) + 0.05 * slope * exp(-d * 5.0);
      lab = mix(lab, sand, smoothstep(-w, w, d));
    }
  } else if (uStyle == 5) {              // the ribbons of the logo's wing
    lab = uLab[0];
    lab.x += 0.03 * (p.y - 0.5) + 0.02 * sin(p.x * 2.0);
    vec2 q = vec2(p.x / 1.586, 1.0 - p.y);
    for (int i = 0; i < 3; i++) {
      float f = float(i);
      float sway = 0.012 * sin(uTime * 0.5 + f * 1.1);
      float x0 = 0.47 + f * 0.195, top = 0.84 - f * 0.21 + sway, peak = x0 + 0.115;
      vec2 a = vec2(x0, top + 0.075), b = vec2(peak, top), c = vec2(peak + (1.0 - top) * 0.38, 1.02), d = vec2(x0 + 0.02, 1.02), e = vec2(peak + (1.0 - top), 1.02);
      vec3 from = uLab[i + 1], to = i < 2 ? mix(uLab[i + 1], uLab[i + 2], 0.62) : uLab[3] - vec3(0.10, -0.004, 0.05);
      vec2 lo = vec2(x0, top), hi = vec2(c.x, 1.0);
      float along = clamp(((q.x - lo.x) / (hi.x - lo.x) + (hi.y - q.y) / (hi.y - lo.y)) * 0.5, 0.0, 1.0);
      vec3 face = mix(from, to, along);
      lab = mix(lab, face - vec3(0.13, 0.0, 0.0), inside(q, b, e, c, c));
      lab = mix(lab, face, inside(q, a, b, c, d));
    }
  } else {                               // plain
    lab = mix(uLab[0], uLab[1], smoothstep(-0.2, 1.3, p.y * 0.55 + p.x * 0.4));
  }
  return vec4(labToRgb(lab), high);
}
`;
