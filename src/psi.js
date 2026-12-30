// The one source. Everything this app shows or plays is computed from sums of
//
//     ψ(x, t) = Σ A · e^{i(k·x − ωt + φ)}
//
// read as Re ψ (a height, a letter stroke, a loudspeaker position) or as |ψ|² (a brightness).
// `vacuum.amplitude` scales every ψ, here and in the shaders. At 0 nothing may be left to
// see or hear; test/vacuum.cjs holds the whole app to that.

export const TAU = 2 * Math.PI;
export const vacuum = { amplitude: 1 };

export const re = (a, theta) => vacuum.amplitude * a * Math.cos(theta);
export const im = (a, theta) => vacuum.amplitude * a * Math.sin(theta);

/** Repeatable scatter in 0..1: a wave sampled far too coarsely to follow. */
export const scatter = (n) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};

/** One plane wave. `skew` bends its phase by its own sine: sharp crests, broad troughs. */
export const mode = (a, wavelength, heading, { phase = 0, omega = 0, skew = 0 } = {}) => {
  const k = TAU / wavelength;
  return { a, kx: k * Math.cos(heading), kz: k * Math.sin(heading), phase, omega, skew };
};

/**
 * A superposition of plane waves over the ground, evaluated identically in JS and GLSL.
 *
 * Positions are relative to the observer. observe() folds the observer's own position and
 * the time into each phase in double precision, so the world has no edge and stays exact
 * however far or long you walk.
 */
export class Field {
  constructor(name, modes) {
    this.name = name;
    this.modes = modes;
    this.phases = { value: new Float32Array(modes.length) };
  }

  observe(x, z, t) {
    const { modes, phases: { value } } = this;
    for (let i = 0; i < modes.length; i++) value[i] = (modes[i].phase + modes[i].kx * x + modes[i].kz * z - modes[i].omega * t) % TAU;
  }

  /** [value, ∂/∂x, ∂/∂z] at an offset from the observer. `from`, `to`: of these modes only. */
  at(x, z, from = 0, to = this.modes.length) {
    const { modes, phases: { value } } = this, { amplitude } = vacuum;
    let v = 0, gx = 0, gz = 0;
    for (let i = from; i < to; i++) {
      const { a, kx, kz, skew } = modes[i], theta = kx * x + kz * z + value[i], s = Math.sin(theta), c = Math.cos(theta);
      const d = skew * s, q = d * d;   // how far its phase is bent: so little that a few terms of sine and cosine will do
      const sd = d * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72)))), cd = 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56 * (1 - q / 90))));
      const slope = -a * (s * cd + c * sd) * (1 + skew * c);
      v += a * (c * cd - s * sd);
      gx += slope * kx;
      gz += slope * kz;
    }
    return [amplitude * v, amplitude * gx, amplitude * gz];
  }

  /** The same at a place in the world, at time 0 and at full amplitude: for planning, not for showing. */
  survey(x, z, from = 0, to = this.modes.length) {
    let v = 0, gx = 0, gz = 0;
    for (let i = from; i < to; i++) {
      const { a, kx, kz, phase, skew } = this.modes[i];
      const theta = phase + kx * x + kz * z, bent = theta + skew * Math.sin(theta);
      const slope = -a * Math.sin(bent) * (1 + skew * Math.cos(theta));
      v += a * Math.cos(bent);
      gx += slope * kx;
      gz += slope * kz;
    }
    return [v, gx, gz];
  }

  get uniforms() {
    return { [`${this.name}Phase`]: this.phases };
  }

  /** `vec4 name(p, dx, dy)`: value, ∂x, ∂z, and the slope variance too fine to resolve. */
  get glsl() {
    return `
uniform float ${this.name}Phase[${this.modes.length}];
${this.part(this.name)}`;
  }

  /** That function alone, by another name, of some of the modes only. */
  part(name, from = 0, to = this.modes.length) {
    const f = (x) => x.toFixed(7);
    return `vec4 ${name}(vec2 p, vec2 dx, vec2 dy) {
  vec4 s = vec4(0.);
${this.modes.slice(from, to).map((m, i) =>
    `  s += wave(p, dx, dy, vec2(${f(m.kx)}, ${f(m.kz)}), ${f(m.a)}, ${this.name}Phase[${from + i}]${m.skew ? `, ${f(m.skew)}` : ''});`).join('\n')}
  return s;
}`;
  }
}

export const psiGLSL = /* glsl */ `
precision highp float;
const float TAU = 6.283185307;
uniform float uPsi;

vec2 psi(float a, float theta) { return uPsi * a * vec2(cos(theta), sin(theta)); }

// A wave packet, given cos θ: e^{κ(cos θ − 1)} = Σ e^{−κ} Iₙ(κ) e^{inθ}, endless waves that
// agree only near θ = 0. The larger κ, the narrower.
float packet(float kappa, float cosine) { return exp(kappa * (cosine - 1.)); }

// Steps dx, dy lead to the neighbouring samples. A wave fades out as they approach its
// wavelength, which is exact antialiasing; what fades is returned as slope variance.
vec4 wave(vec2 p, vec2 dx, vec2 dy, vec2 k, float a, float phase, float skew) {
  vec2 gap = vec2(dot(k, dx), dot(k, dy));
  float fine = .25 * dot(gap, gap), steep = uPsi * a * length(k);
  if (fine > 6.) return vec4(0., 0., 0., .5 * steep * steep);
  float theta = dot(k, p) + phase, seen = exp(-fine);
  vec2 z = psi(a, theta + skew * sin(theta));
  return vec4(seen * z.x, -seen * z.y * (1. + skew * cos(theta)) * k, .5 * steep * steep * (1. - seen * seen));
}
vec4 wave(vec2 p, vec2 dx, vec2 dy, vec2 k, float a, float phase) {
  vec2 gap = vec2(dot(k, dx), dot(k, dy));
  float fine = .25 * dot(gap, gap), steep = uPsi * a * length(k);
  if (fine > 6.) return vec4(0., 0., 0., .5 * steep * steep);
  float seen = exp(-fine);
  vec2 z = psi(a, dot(k, p) + phase);
  return vec4(seen * z.x, -seen * z.y * k, .5 * steep * steep * (1. - seen * seen));
}
`;
