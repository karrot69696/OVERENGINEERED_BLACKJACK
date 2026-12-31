/**
 * A flat picture that behaves like a stiff card in 3D: it tilts, flips and bends
 * with true perspective, catches the light and throws a shadow. Cards and hero
 * portraits are both slabs.
 *
 * The picture is pixel art, so it is sampled in a special way: each art pixel
 * stays a sharp square at any size or angle, with only its edges softened.
 * A portrait has a painting below that picture, which shows wherever the pixel art is transparent and is sampled smoothly.
 */
import { Container, Mesh, MeshGeometry, Rectangle, Shader, Texture, UniformGroup, type TextureSource } from 'pixi.js';
import { Spring } from './spring.ts';

type Rect = readonly [number, number, number, number];

const vertex = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec2 uSize;
uniform vec4 uFront;
uniform vec4 uBack;
uniform vec3 uTurn; // tilt around x, turn around y, bend
out vec2 vUV;
out vec2 vCell;
out float vShade;
const float CAMERA = 300.0;

void main() {
  float cx = cos(uTurn.x), sx = sin(uTurn.x), cy = cos(uTurn.y), sy = sin(uTurn.y);
  float across = aPosition.x * 2.0;
  vec3 p = vec3(aPosition * uSize, uTurn.z * (across * across - 0.35));
  p = vec3(p.x * cy + p.z * sy, p.y, p.z * cy - p.x * sy);
  p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);

  // Dividing by w around the slab's own centre is what makes the near edge larger.
  float w = max(0.2, 1.0 - p.z / CAMERA);
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p.xy, w);
  gl_Position = vec4(clip.xy, 0.0, w);

  bool front = cx * cy >= 0.0;
  vCell = front ? aUV : vec2(1.0 - aUV.x, aUV.y);
  vec4 frame = front ? uFront : uBack;
  vUV = frame.xy + vCell * frame.zw;
  vShade = 1.0 - 0.22 * sy * sign(cy) - 0.16 * sx - 0.012 * uTurn.z * across;
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vUV;
in vec2 vCell;
in float vShade;
uniform sampler2D uTexture;
uniform sampler2D uPainting;
uniform vec4 uWindow; // where the painting is on the sheet, and its size
uniform vec4 uColor;
uniform vec2 uSheet;
uniform vec2 uSize;
uniform vec4 uFlash;
uniform vec4 uOutline;
uniform vec4 uLook; // gloss position, foil, dissolve, dim
uniform vec2 uMode; // shadow strength, time
out vec4 finalColor;

vec4 pixel(vec2 uv) {
  vec2 t = uv * uSheet;
  vec2 seam = floor(t + 0.5);
  vec2 soft = clamp((t - seam) / max(fwidth(t), vec2(1e-4)), -0.5, 0.5);
  return texture(uTexture, (seam + soft) / uSheet);
}

vec4 painting(vec2 uv) {
  if (uWindow.z <= 0.0) return vec4(0.0);
  vec2 at = (uv - uWindow.xy) / uWindow.zw;
  vec2 inside = step(abs(at - 0.5), vec2(0.51)); // a little below its frame, or the seam would show
  return texture(uPainting, at) * inside.x * inside.y;
}

float grain(vec2 p) {
  return fract(sin(dot(floor(p), vec2(41.3, 289.1))) * 43758.5453);
}

void main() {
  vec4 c = pixel(vUV);
  c += painting(vUV) * (1.0 - c.a);
  vec2 cell = floor(vCell * uSize);

  if (uLook.z > 0.0) {
    float n = 0.65 * grain(cell / 4.0) + 0.35 * grain(cell);
    if (n < uLook.z) c = vec4(0.0);
    else if (n < uLook.z + 0.1) c.rgb = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.9, 0.4), grain(cell + 7.0)) * c.a;
  }
  if (uMode.x > 0.0) {
    finalColor = vec4(0.0, 0.0, 0.0, c.a * uMode.x) * uColor.a;
    return;
  }

  float diagonal = cell.x + cell.y * 0.6;
  if (uLook.y > 0.0) {
    vec3 rainbow = 0.55 + 0.45 * cos(6.2832 * (diagonal / 46.0 + uMode.y * 0.25 + vec3(0.0, 0.33, 0.67)));
    float weave = 0.75 + 0.25 * mod(cell.x + cell.y, 2.0);
    c.rgb = mix(c.rgb, c.rgb * rainbow * 1.5 + rainbow * 0.12 * c.a, uLook.y * weave * 0.6);
  }
  float sheen = fract(diagonal / 150.0 - uLook.x);
  c.rgb += c.a * 0.22 * (step(0.90, sheen) - 0.6 * step(0.965, sheen));
  c.rgb *= vShade;
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.52, 0.46, 0.66), uLook.w);
  c.rgb = mix(c.rgb, uFlash.rgb * c.a, uFlash.a);

  if (uOutline.a > 0.0 && c.a < 0.99) {
    vec2 step1 = 2.0 / uSheet;
    float near = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854;
      vec2 beside = vUV + vec2(cos(a), sin(a)) * step1;
      near = max(near, max(pixel(beside).a, painting(beside).a));
    }
    c = mix(vec4(uOutline.rgb, 1.0) * near * uOutline.a, vec4(c.rgb, 1.0), c.a);
  }
  finalColor = c * uColor;
}`;

/** One grid, shared by every slab. Bending needs the extra columns. */
const geometry = (() => {
  const [cols, rows] = [8, 4];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= cols; x++) {
      positions.push(x / cols - 0.5, y / rows - 0.5);
      uvs.push(x / cols, y / rows);
      if (x === cols || y === rows) continue;
      const a = y * (cols + 1) + x;
      indices.push(a, a + 1, a + cols + 2, a, a + cols + 2, a + cols + 1);
    }
  }
  return new MeshGeometry({
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
  });
})();

const vec = (n: 2 | 3 | 4, values: number[] = []) => ({
  value: Float32Array.from({ length: n }, (_, i) => values[i] ?? 0),
  type: `vec${n}<f32>` as const,
});

function makeUniforms(shadow: number) {
  return new UniformGroup({
    uSize: vec(2),
    uSheet: vec(2),
    uWindow: vec(4),
    uFront: vec(4),
    uBack: vec(4),
    uTurn: vec(3),
    uFlash: vec(4),
    uOutline: vec(4),
    uLook: vec(4),
    uMode: vec(2, [shadow, 0]),
  });
}

export class Slab {
  readonly root = new Container();
  readonly x = new Spring(0, 2.6, 0.72);
  readonly y = new Spring(0, 2.6, 0.72);
  readonly angle = new Spring(0, 2.6, 0.55);
  readonly scale = new Spring(1, 3.4, 0.5);
  /** 0 shows the front, PI the back. */
  readonly flip = new Spring(0, 2.1, 0.58);
  readonly tiltX = new Spring(0, 3, 0.5);
  readonly tiltY = new Spring(0, 3, 0.5);
  /** Height above the table. Moves the shadow and brings the slab closer. */
  readonly lift = new Spring(0, 3.2, 0.6);

  flash = { colour: [1, 1, 1] as [number, number, number], amount: 0 };
  outline = { colour: [1, 0.8, 0.2] as [number, number, number], on: false };
  foil = 0;
  dissolve = 0;
  dim = 0;
  /** How much it drifts while idle. */
  float = 1;
  readonly phase = Math.random() * 100;

  #outlineShown = 0;
  #dimShown = 0;
  readonly #body: ReturnType<typeof makeUniforms>;
  readonly #cast: ReturnType<typeof makeUniforms>;
  readonly #shadow: Mesh;
  readonly #shaders: Shader[] = [];
  w: number;
  h: number;

  constructor(source: TextureSource, w: number, h: number) {
    [this.w, this.h] = [w, h];
    this.#body = makeUniforms(0);
    this.#cast = makeUniforms(0.36);
    const mesh = (uniforms: UniformGroup): Mesh => {
      const shader = Shader.from({ gl: { vertex, fragment }, resources: { uTexture: source, uSampler: source.style, uPainting: Texture.EMPTY.source, slab: uniforms } });
      this.#shaders.push(shader);
      return new Mesh({ geometry, shader: shader as never });
    };
    this.#shadow = mesh(this.#cast);
    this.root.addChild(this.#shadow, mesh(this.#body));
    for (const u of [this.#body, this.#cast]) u.uniforms.uSheet.set([source.width, source.height]);
  }

  /** Puts a painting below the sheet, at this place on it. */
  paint(painting: Texture, [x, y, w, h]: Rect): void {
    for (const shader of this.#shaders) shader.resources.uPainting = painting.source;
    for (const { uniforms: u } of [this.#body, this.#cast]) {
      const [sw, sh] = u.uSheet as unknown as [number, number];
      u.uWindow.set([x / sw, y / sh, w / sw, h / sh]);
    }
  }

  /** Which parts of the sheet to show, in pixels, and how big the slab is. */
  frames(front: Rect, back: Rect, w: number, h: number): void {
    [this.w, this.h] = [w, h];
    for (const { uniforms: u } of [this.#body, this.#cast]) {
      const [sw, sh] = u.uSheet as unknown as [number, number];
      u.uSize.set([w, h]);
      u.uFront.set([front[0] / sw, front[1] / sh, front[2] / sw, front[3] / sh]);
      u.uBack.set([back[0] / sw, back[1] / sh, back[2] / sw, back[3] / sh]);
    }
  }

  interactive(cursor = 'pointer'): void {
    this.root.eventMode = 'static';
    this.root.cursor = cursor;
    this.root.hitArea = new Rectangle(-this.w / 2, -this.h / 2, this.w, this.h);
  }

  /** The little squash and wobble that says "this one". */
  juice(strength = 1): void {
    this.scale.kick(2.6 * strength);
    this.angle.kick((Math.random() < 0.5 ? -1 : 1) * 2.4 * strength);
    this.tiltX.kick(-6 * strength);
  }

  hit(colour: [number, number, number] = [1, 1, 1], amount = 1): void {
    this.flash = { colour, amount };
  }

  update(dt: number, time: number): void {
    const { x, y, angle, scale, flip, tiltX, tiltY, lift } = this;
    for (const s of [x, y, angle, scale, flip, tiltX, tiltY, lift]) s.step(dt);
    this.flash.amount = Math.max(0, this.flash.amount - dt * 3.5);
    this.#outlineShown += ((this.outline.on ? 1 : 0) - this.#outlineShown) * Math.min(1, dt * 14);
    this.#dimShown += (this.dim - this.#dimShown) * Math.min(1, dt * 10);

    // Speed leans the card into its movement and bends it like a flicked one.
    const speed = Math.hypot(x.v, y.v);
    const lean = Math.max(-0.5, Math.min(0.5, x.v * 0.0009));
    const t = time + this.phase;
    const drift = this.float * (1 - Math.min(1, speed / 200));
    const rx = tiltX.x + y.v * -0.0007 + Math.sin(t * 1.3) * 0.055 * drift;
    const ry = tiltY.x + flip.x + x.v * 0.0011 + Math.cos(t * 1.1) * 0.075 * drift;
    const bend = Math.min(12, speed * 0.012) + Math.sin(Math.min(Math.PI, Math.max(0, flip.x))) * 9;

    this.root.position.set(x.x, y.x - lift.x + Math.sin(t * 1.7) * 0.7 * drift);
    this.root.rotation = angle.x + lean;
    this.root.scale.set(scale.x * (1 + lift.x * 0.004));

    for (const { uniforms: u } of [this.#body, this.#cast]) {
      u.uTurn.set([rx, ry, bend]);
      u.uLook.set([rx * 0.7 + ry * 0.55 + 0.35, this.foil, this.dissolve, this.#dimShown]);
      u.uMode[1] = time;
    }
    this.#body.uniforms.uFlash.set([...this.flash.colour, Math.min(1, this.flash.amount)]);
    this.#body.uniforms.uOutline.set([...this.outline.colour, this.#outlineShown]);

    // The light hangs above the middle of the table, so shadows fall down and outwards.
    const height = 3 + lift.x * 0.45;
    const c = Math.cos(-this.root.rotation);
    const s = Math.sin(-this.root.rotation);
    const [dx, dy] = [height * 0.35, height];
    this.#shadow.position.set(dx * c - dy * s, dx * s + dy * c);
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
