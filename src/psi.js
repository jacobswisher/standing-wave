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
    this.modes.forEach((m, i) => {
      this.phases.value[i] = (m.phase + m.kx * x + m.kz * z - m.omega * t) % TAU;
    });
  }

  /** [value, ∂/∂x, ∂/∂z] at an offset from the observer. */
  at(x, z) {
    let v = 0, gx = 0, gz = 0;
    this.modes.forEach((m, i) => {
      const theta = m.kx * x + m.kz * z + this.phases.value[i];
      const bent = theta + m.skew * Math.sin(theta);
      const slope = -im(m.a, bent) * (1 + m.skew * Math.cos(theta));
      v += re(m.a, bent);
      gx += slope * m.kx;
      gz += slope * m.kz;
    });
    return [v, gx, gz];
  }

  /** The same at a place in the world, at time 0 and at full amplitude: for planning, not for showing. */
  survey(x, z) {
    const s = [0, 0, 0];
    for (const m of this.modes) {
      const theta = m.phase + m.kx * x + m.kz * z, bent = theta + m.skew * Math.sin(theta);
      const slope = -m.a * Math.sin(bent) * (1 + m.skew * Math.cos(theta));
      s[0] += m.a * Math.cos(bent);
      s[1] += slope * m.kx;
      s[2] += slope * m.kz;
    }
    return s;
  }

  get uniforms() {
    return { [`${this.name}Phase`]: this.phases };
  }

  /** `vec4 name(p, dx, dy)`: value, ∂x, ∂z, and the slope variance too fine to resolve. */
  get glsl() {
    const f = (x) => x.toFixed(7);
    return `
uniform float ${this.name}Phase[${this.modes.length}];
vec4 ${this.name}(vec2 p, vec2 dx, vec2 dy) {
  vec4 s = vec4(0.);
${this.modes.map((m, i) =>
    `  s += wave(p, dx, dy, vec2(${f(m.kx)}, ${f(m.kz)}), ${f(m.a)}, ${this.name}Phase[${i}], ${f(m.skew)});`).join('\n')}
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
  float theta = dot(k, p) + phase;
  vec2 gap = vec2(dot(k, dx), dot(k, dy));
  float seen = exp(-.25 * dot(gap, gap));
  vec2 z = psi(a, theta + skew * sin(theta));
  vec2 slope = -z.y * (1. + skew * cos(theta)) * k;
  float steep = uPsi * a * length(k);
  return vec4(seen * z.x, seen * slope, .5 * steep * steep * (1. - seen * seen));
}
`;
