import type { Aura } from "./aura.ts";
import type { Field } from "./field.ts";
import type { Rgb } from "./math.ts";

/*
  Turns heat into fire. The heat itself is worked out on a small grid, see field.ts. Here the
  graphics chip gives it shape: noise that climbs through the picture tears it into tongues, and
  colors go from the depths of the flame to its white core with sharp steps in between. The great
  flame around the figure, the rays, and the smoke on the ground are made in the same pass.

  There is one of these for the whole app. Without WebGL the painter uses the plain grid instead.
*/

const VERTEX = `
attribute vec2 corner;
varying vec2 at;
void main() {
  at = vec2(corner.x * .5 + .5, .5 - corner.y * .5);
  gl_Position = vec4(corner, 0., 1.);
}`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 at;
uniform sampler2D heat, grain, shade;
uniform vec2 span, feet, chest;
uniform vec4 climb;   // how far each layer of noise has moved, always below 1
uniform vec4 fire;    // on the body: strength, sharpness, white heat, power
uniform vec4 great;   // around it: strength, half width, height, middle
uniform vec2 air;     // smoke, rays
uniform vec4 loom;    // the Presence: strength, size, and where its feet are
uniform vec3 deep, body, bright, core;

void main() {
  vec2 p = at * span - feet;
  float up = -p.y;
  vec3 color = vec3(0.);
  float solid = 0.;

  // Smoke creeps over the ground and is darker than the night.
  if (air.x > 0.) {
    float low = texture2D(grain, vec2(p.x * .0062 + climb.x * 2., p.y * .013 + climb.x)).a;
    float more = texture2D(grain, vec2(p.x * .014 - climb.x, p.y * .024 + climb.y)).r;
    float bank = exp(-pow((up - 5.) / 15., 2.)) * smoothstep(118., 40., abs(p.x));
    float veil = smoothstep(.36, .82, low * .62 + more * .44) * bank * air.x;
    color = mix(deep * .34, body * .4, more * veil) * veil * .82;
    solid = veil * .7;
  }

  // Rays stand still behind the shoulders, and the noise only dims them.
  if (air.y > 0.) {
    vec2 v = p - chest;
    float angle = atan(v.x, -v.y) * .31831;
    float far = length(v);
    float ray = texture2D(grain, vec2(angle * 1.5 + climb.x * .5, .13)).r * texture2D(grain, vec2(angle * 2.5 - climb.x * .5, .71)).g;
    ray = smoothstep(.2, .52, ray) * exp(-far / 74.) * smoothstep(8., 34., far) * smoothstep(-20., 30., up);
    color += body * ray * air.y * .62;
    solid += ray * air.y * .16;
  }

  // The great flame: a tall drop around the whole figure, with a bright skin and a clear inside.
  if (great.x > 0.) {
    float t = up / great.z;
    float big = texture2D(grain, vec2(p.x * .0052 + .37, p.y * .0027 + climb.z)).r;
    float fine = texture2D(grain, vec2(p.x * .0125 + big * .34, p.y * .0062 + climb.w)).g;
    float swell = pow(clamp(t + .055, 0., 1.), .4) * pow(clamp(1.04 - t, 0., 1.), .66) * 1.12;
    float loose = mix(.12, .78, clamp(t, 0., 1.));
    float inside = swell - abs(p.x - great.w * clamp(t * 1.4, 0., 1.)) / great.y + (big - .5) * loose * 1.7 + (fine - .5) * loose * 1.15;
    float skin = smoothstep(0., .035, inside);
    float rim = skin * (1. - smoothstep(.03, .2, inside));
    float glow = skin * (1. - smoothstep(.1, .8, inside));
    float stream = texture2D(grain, vec2(p.x * .0145 + fine * .1, p.y * .0034 + climb.w)).b;
    float flow = skin * smoothstep(.52, .92, stream) * smoothstep(1.02, .3, t);
    float a = (glow * .42 + rim * .4 + flow * .26) * great.x * smoothstep(-3., 16., up);
    vec3 c = mix(deep, body, clamp(glow * .5 + rim * .8 + flow * .7, 0., 1.));
    c = mix(c, bright, rim * rim * .75 * fire.y);
    color = color * (1. - a * .7) + c * a;
    solid = solid + a * .72 * (1. - solid);
  }

  vec2 q = vec2(p.x, p.y * .5);
  float slow = texture2D(grain, q * .0078 + vec2(climb.x, climb.y)).r;
  float fast = texture2D(grain, q * .0205 + vec2(slow * .3, climb.w)).g;
  float lace = texture2D(grain, q * .031 + vec2(-slow * .2, climb.z * 2.)).b;

  // The Presence: the outline of the warrior, larger, dark inside and burning at the edge.
  float dark = 0.;
  if (loom.x > 0.) {
    vec2 g = (p - loom.zw) / loom.y;
    float high = smoothstep(74., 122., -g.y);
    vec2 sway = vec2((fast - .5) * 7., (slow - .5) * 12. + 2.) * mix(2.2, .8, high);
    float s = texture2D(shade, (g + sway + feet) / span).a;
    dark = smoothstep(.4, .62, s) * high * loom.x;
    float rim = smoothstep(.04, .4, s) * (1. - smoothstep(.44, .74, s)) * high * loom.x;
    color = color * (1. - dark * .93) + deep * .13 * dark;
    solid = solid + dark * .9 * (1. - solid);
    float a = clamp(rim * (.5 + fast), 0., 1.);
    color = color * (1. - a * .8) + mix(body, bright, smoothstep(.45, .95, a)) * a;
    solid = solid + a * .8 * (1. - solid);
  }

  // The fire on the body itself. Young fire is only thin wisps.
  vec2 pull = vec2((fast - .5) * 15., (slow - .4) * 30.) * mix(.55, 1., fire.y);
  float h = texture2D(heat, at + pull / span).r;
  float thin = 1. - fire.y;
  float f = h * mix(1.02 + slow * .5, .92 + slow * .4, fire.y) - (1. - fast) * mix(.5, .12, h) - lace * .1 * fire.y - (1. - lace) * thin * .36 + thin * .1;
  float skin = smoothstep(.015, mix(.42, .1, fire.y), f);
  vec3 c = mix(deep, body, smoothstep(.02, mix(.42, .22, fire.y), f));
  c = mix(c, bright, smoothstep(mix(.42, .56, fire.y), mix(.9, .98, fire.y), f) * mix(.5, .95, fire.z));
  // At full power everything is hot. Darker streams climbing through it keep it from turning into one flat patch.
  float stream = texture2D(grain, vec2(p.x * .0165 + fast * .16, p.y * .0052 + climb.w)).b;
  c = mix(c, mix(deep, body, .62), smoothstep(.6, .98, f) * smoothstep(.56, .3, stream) * .7);
  // White only runs in thin threads through the hottest part.
  c = mix(c, core, smoothstep(.84, 1.12, f + (lace - .5) * .55) * fire.z);
  float a = skin * mix(.36, .94, clamp(f * 1.7 + .15, 0., 1.)) * fire.x * smoothstep(-5., 4., up);
  // Inside the Presence only the flames right on the body are left.
  a *= mix(1., smoothstep(.5, .92, h), dark);
  color = color * (1. - a) + c * a;
  solid = solid * (1. - a * .9) + a * .9;

  // Nothing may end in a straight line at the edge of the picture.
  vec2 edge = min(at, 1. - at) * span;
  float fade = smoothstep(0., 26., edge.x) * smoothstep(0., 22., at.y * span.y) * smoothstep(-20., -4., up);
  gl_FragColor = vec4(min(color, vec3(1.)), clamp(solid, 0., 1.)) * fade;
}`;

/* ------------------------------------------------------------------ noise that repeats without a seam */

const SIZE = 128;

function makeGrain(): Uint8Array {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const slopes = Array.from({ length: 1024 }, () => {
    const turn = random() * Math.PI * 2;
    return [Math.cos(turn), Math.sin(turn)] as const;
  });
  const order = Array.from({ length: 256 }, () => Math.floor(random() * 1024));
  const corner = (cx: number, cy: number, cells: number, salt: number, dx: number, dy: number) => {
    const [gx, gy] = slopes[order[(order[((cx % cells) + salt) & 255]! + (cy % cells) * 57) & 255]!]!;
    return gx * dx + gy * dy;
  };
  const layer = (x: number, y: number, cells: number, salt: number) => {
    const [cx, cy] = [Math.floor(x * cells), Math.floor(y * cells)];
    const [dx, dy] = [x * cells - cx, y * cells - cy];
    const [u, v] = [dx * dx * dx * (dx * (dx * 6 - 15) + 10), dy * dy * dy * (dy * (dy * 6 - 15) + 10)];
    const top = corner(cx, cy, cells, salt, dx, dy) * (1 - u) + corner(cx + 1, cy, cells, salt, dx - 1, dy) * u;
    const bottom = corner(cx, cy + 1, cells, salt, dx, dy - 1) * (1 - u) + corner(cx + 1, cy + 1, cells, salt, dx - 1, dy - 1) * u;
    return top * (1 - v) + bottom * v;
  };
  const cloud = (x: number, y: number, cells: number, steps: number, salt: number, ridge = false) => {
    let sum = 0;
    let much = 0.5;
    for (let i = 0; i < steps; i++, much *= 0.52, cells *= 2) {
      const value = layer(x, y, cells, salt + i * 31);
      sum += (ridge ? 0.5 - Math.abs(value) * 2 : value) * much;
    }
    return sum;
  };
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i += 4) {
      const [u, v] = [x / SIZE, y / SIZE];
      data[i] = byte(0.5 + cloud(u, v, 4, 4, 3) * 1.25);
      data[i + 1] = byte(0.5 + cloud(u, v, 6, 3, 91) * 1.3);
      data[i + 2] = byte(0.42 + cloud(u, v, 5, 3, 147, true) * 1.15);
      data[i + 3] = byte(0.5 + cloud(u, v, 3, 4, 201) * 1.3);
    }
  }
  return data;
}

/* ------------------------------------------------------------------ */

/** What one picture of the fire needs. Lengths are in units of the figure. */
export type Blaze = {
  time: number;
  aura: Aura;
  power: number;
  /** What the picture covers, and where the feet are in it. */
  span: [number, number];
  feet: [number, number];
  /** The middle of the shoulders, as seen from the feet. */
  chest: [number, number];
  flip: boolean;
  /** The outline the Presence is made of, how solid it is, how large, and where its feet are. */
  loom: { shade: HTMLCanvasElement; much: number; size: number; at: [number, number] } | null;
};

const UNIFORMS = ["heat", "grain", "shade", "span", "feet", "chest", "climb", "fire", "great", "air", "loom", "deep", "body", "bright", "core"] as const;

class Flames {
  readonly canvas = document.createElement("canvas");
  private readonly gl: WebGLRenderingContext;
  private places!: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private warmth!: WebGLTexture;
  private outline!: WebGLTexture;
  private grid = "";
  private bytes = new Uint8Array(0);
  /** A phone may take the graphics chip away for a while. The plain fire takes over until it is back. */
  lost = false;

  constructor() {
    const gl = this.canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) throw new Error("No WebGL");
    this.gl = gl;
    this.prepare();
    this.canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.lost = true;
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      try {
        this.prepare();
        this.lost = false;
      } catch (error) {
        console.error(error);
      }
    });
  }

  private prepare(): void {
    const { gl } = this;
    const program = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Program");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    this.places = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as typeof this.places;

    const texture = (unit: number, wrap: number) => {
      const one = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, one);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      return one;
    };
    texture(1, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeGrain());
    gl.uniform1i(this.places.grain, 1);
    this.outline = texture(2, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(this.places.shade, 2);
    this.warmth = texture(0, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.places.heat, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.grid = "";
    gl.disable(gl.BLEND);
  }

  /** Draws the fire into the upper left corner of the canvas. */
  draw(width: number, height: number, field: Field, { time, aura, power, span, feet, chest, flip, loom }: Blaze): void {
    const { gl, places, canvas } = this;
    // The canvas only ever grows, so pictures of different sizes can share it.
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    gl.viewport(0, canvas.height - height, width, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, canvas.height - height, width, height);

    const cells = field.width * field.height;
    if (this.bytes.length !== cells) this.bytes = new Uint8Array(cells);
    field.read(this.bytes);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.warmth);
    const grid = `${field.width} ${field.height}`;
    if (grid === this.grid) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, field.width, field.height, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.bytes);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, field.width, field.height, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.bytes);
    this.grid = grid;

    if (loom) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.outline);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, loom.shade);
    }
    gl.uniform4f(places.loom, loom?.much ?? 0, loom?.size ?? 1, (loom?.at[0] ?? 0) * (flip ? -1 : 1), loom?.at[1] ?? 0);

    const speed = 0.8 + aura.crisp * 0.45;
    const part = (value: number) => value - Math.floor(value);
    const live = Math.min(1, power);
    const over = Math.max(0, power - 1);
    const color = (place: WebGLUniformLocation | null, [r, g, b]: Rgb) => gl.uniform3f(place, r / 255, g / 255, b / 255);
    gl.uniform2f(places.span, ...span);
    gl.uniform2f(places.feet, ...feet);
    gl.uniform2f(places.chest, flip ? -chest[0] : chest[0], chest[1]);
    gl.uniform4f(places.climb, part(time * 0.031 * speed), part(time * 0.27 * speed), part(time * 0.2 * speed), part(time * 0.46 * speed));
    gl.uniform4f(places.fire, Math.min(1, aura.fire * live), aura.crisp, Math.min(1, aura.hot * live + over * 0.25), power);
    // A surge lifts the great flame, and lends one to those who do not have it yet.
    const tall = aura.tall * (0.62 + 0.38 * live) + over * 26;
    gl.uniform4f(places.great, Math.min(1.15, aura.great * live * live + over * (0.5 + aura.crisp * 0.3)), aura.wide * (0.86 + 0.14 * live + over * 0.3), tall, (flip ? -1 : 1) * (chest[0] * 0.7 + (loom ? loom.at[0] * 0.5 * loom.much : 0)));
    gl.uniform2f(places.air, aura.smoke * live, Math.min(1.4, aura.rays * live + over * 0.7));
    color(places.deep, aura.tones.deep);
    color(places.body, aura.tones.body);
    color(places.bright, aura.tones.bright);
    color(places.core, aura.tones.core);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

let only: Flames | null | undefined;
/** The one that draws all fire, or null where the browser cannot. */
export function flames(): Flames | null {
  if (only === undefined) {
    try {
      only = new Flames();
    } catch (error) {
      console.warn("The aura is drawn without WebGL.", error);
      only = null;
    }
  }
  return only && !only.lost ? only : null;
}
