export const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

export const FRAGMENT_SHADER_SRC = `
  precision highp float;

  varying vec2 v_uv;

  uniform vec2 u_res;
  uniform float u_time;
  uniform float u_isDark;
  uniform float u_reveal;
  uniform vec3 u_base;
  uniform vec3 u_c0;
  uniform vec3 u_c1;
  uniform vec3 u_c2;
  uniform vec3 u_c3;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      val += amp * noise(p);
      p = rot * p * 2.02 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  float starGlint(vec2 uv, vec2 center, float size) {
    vec2 d = (uv - center) / max(size, 0.0001);
    float core = exp(-dot(d, d) * 10.0);
    float crossX = exp(-abs(d.x) * 2.4) * exp(-abs(d.y) * 14.0);
    float crossY = exp(-abs(d.y) * 2.4) * exp(-abs(d.x) * 14.0);
    return clamp(core + (crossX + crossY) * 0.72, 0.0, 1.0);
  }

  void main() {
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 uv = v_uv;
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    float t = u_time;

    // Two-stage domain-warped FBM for silky fluid nebula motion
    vec2 q = vec2(
      fbm(p * 1.45 + vec2(t * 0.14, -t * 0.10)),
      fbm(p * 1.45 + vec2(-t * 0.11 + 5.2, t * 0.13 + 1.3))
    );
    vec2 r = vec2(
      fbm(p * 1.85 + 2.1 * q + vec2(t * 0.18 + 1.7, 9.2)),
      fbm(p * 1.85 + 2.1 * q + vec2(8.3, -t * 0.16 + 2.8))
    );
    float flow = fbm(p * 1.55 + 1.85 * r);

    // Orbiting Gemini-style color clouds
    vec2 o0 = vec2(0.32 + 0.22 * sin(t * 0.52), 0.35 + 0.19 * cos(t * 0.41));
    vec2 o1 = vec2(0.68 + 0.20 * cos(t * 0.45 + 1.1), 0.42 + 0.21 * sin(t * 0.37 + 2.2));
    vec2 o2 = vec2(0.45 + 0.23 * sin(t * 0.35 + 2.8), 0.70 + 0.18 * cos(t * 0.49 + 0.7));
    vec2 o3 = vec2(0.62 + 0.18 * cos(t * 0.57 + 4.1), 0.62 + 0.19 * sin(t * 0.43 + 1.5));

    vec2 warpedUv = uv + (r - 0.5) * 0.18;
    float w0 = exp(-pow(length((warpedUv - o0) * vec2(aspect, 1.0)), 2.0) * 2.4);
    float w1 = exp(-pow(length((warpedUv - o1) * vec2(aspect, 1.0)), 2.0) * 2.6);
    float w2 = exp(-pow(length((warpedUv - o2) * vec2(aspect, 1.0)), 2.0) * 2.5);
    float w3 = exp(-pow(length((warpedUv - o3) * vec2(aspect, 1.0)), 2.0) * 3.1);

    vec3 col = u_base;
    float darkGain = mix(0.62, 1.0, u_isDark);

    if (u_isDark > 0.5) {
      // Screen-like additive luminescence on dark surfaces
      vec3 glow =
        u_c0 * w0 * (0.62 + 0.35 * flow) +
        u_c1 * w1 * (0.56 + 0.35 * q.x) +
        u_c2 * w2 * (0.52 + 0.35 * q.y) +
        u_c3 * w3 * (0.44 + 0.30 * r.x);
      col = 1.0 - (1.0 - col) * (1.0 - clamp(glow * 0.92, 0.0, 0.96));
    } else {
      // Soft pastel translucent blend on light surfaces
      col = mix(col, u_c0, clamp(w0 * (0.42 + 0.22 * flow), 0.0, 0.62));
      col = mix(col, u_c1, clamp(w1 * (0.38 + 0.20 * q.x), 0.0, 0.56));
      col = mix(col, u_c2, clamp(w2 * (0.36 + 0.20 * q.y), 0.0, 0.52));
      col = mix(col, u_c3, clamp(w3 * (0.28 + 0.18 * r.x), 0.0, 0.44));
    }

    // Subtle iridescent internal veil folds
    float fold = smoothstep(0.32, 0.78, flow);
    vec3 foldTint = mix(u_c0, u_c1, r.x);
    col += foldTint * fold * (u_isDark > 0.5 ? 0.12 : 0.08);

    // Diagonal luminous shimmer sweep
    float sweepPhase = fract(t * 0.22);
    float diag = (uv.x * 0.72 + (1.0 - uv.y) * 0.52);
    float sweepPos = mix(-0.35, 1.55, sweepPhase);
    float sweep = exp(-pow((diag - sweepPos) * 5.2, 2.0));
    col += vec3(1.0) * sweep * (u_isDark > 0.5 ? 0.13 : 0.34);

    // Twinkling 4-point starlight glints
    float stars = 0.0;
    for (int i = 0; i < 14; i++) {
      float fi = float(i);
      float sx = fract(fi * 0.6180339 + t * (0.008 + mod(fi, 3.0) * 0.003) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0));
      float sy = fract((fi + 7.0) * 0.3819660 + t * (0.011 + mod(fi, 4.0) * 0.0025));
      float pulse = 0.2 + 0.8 * pow(0.5 + 0.5 * sin(t * (1.5 + mod(fi, 4.0) * 0.55) + fi * 1.9), 2.2);
      float sz = (0.012 + mod(fi, 3.0) * 0.006);
      vec2 sc = vec2(0.08 + sx * 0.84, 0.08 + sy * 0.84);
      stars += starGlint(uv * vec2(aspect, 1.0), sc * vec2(aspect, 1.0), sz) * pulse;
    }
    col += vec3(0.95, 0.98, 1.0) * stars * (u_isDark > 0.5 ? 0.55 : 0.45) * darkGain;

    // Soft bloom when transitioning into "revealing"
    vec3 bloomTarget = u_isDark > 0.5 ? mix(col, vec3(0.92, 0.95, 1.0), 0.28) : mix(col, vec3(1.0), 0.42);
    col = mix(col, bloomTarget, u_reveal);

    // Micro-dither to prevent 8-bit banding
    float dither = (hash21(gl_FragCoord.xy + fract(t) * 100.0) - 0.5) / 180.0;
    col = clamp(col + dither, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;
