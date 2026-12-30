/**
 * The swirl behind the table. Slow bands of ink stirred around the middle, in
 * three flat colours mixed by a dither pattern instead of smooth blending.
 * It is painted at half the art resolution and scaled up, which keeps it both
 * chunky and cheap. Every other diamond of a harlequin pattern lies in the dark, as
 * behind the girls in their pictures.
 */
import { Mesh, MeshGeometry, RenderTexture, Shader, Sprite, UniformGroup, type Renderer } from 'pixi.js';
import { C } from './art/palette.ts';

const vertex = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform vec2 uClock; // drift, spin
uniform vec3 uDark;
uniform vec3 uMid;
uniform vec3 uLight;
uniform float uPulse;
out vec4 finalColor;

float bayer(ivec2 p) {
  const int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  float r = length(p);

  // Stir: the closer to the middle, the further round it has been dragged.
  float turn = 2.4 * exp(-r * 1.7) + uClock.y;
  p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;

  // Fold the plane over itself a few times to draw out marbled strands.
  vec2 q = p * 2.6;
  for (int i = 0; i < 4; i++) {
    float k = float(i) + 1.0;
    q += vec2(sin(q.y * 1.35 + uClock.x * 0.9 + k * 1.7), cos(q.x * 1.15 - uClock.x * 0.7 + k * 2.3)) * (0.62 / k + 0.16);
  }
  float strands = 0.5 + 0.5 * sin(q.x * 1.5 + q.y * 0.8);
  float veil = 0.5 + 0.5 * sin(length(q) * 1.25 - uClock.x * 0.6);
  float v = mix(strands, veil, 0.42) + uPulse * 0.35 * exp(-r * 2.5);
  v = v * 1.06 - 0.2 * r * r;

  float level = clamp(v, 0.0, 1.0) * 5.0;
  float band = floor(level + (bayer(ivec2(gl_FragCoord.xy)) - 0.5) * 0.85 + 0.5) / 5.0;
  vec3 c = band < 0.5 ? mix(uDark, uMid, band * 2.0) : mix(uMid, uLight, band * 2.0 - 1.0);

  vec2 g = (gl_FragCoord.xy - 0.5 * uResolution) / vec2(36.0, 54.0);
  float unlit = mod(floor(g.x + g.y) + floor(g.x - g.y), 2.0);
  c = mix(c, uDark * 0.45, unlit * 0.78);
  finalColor = vec4(c, 1.0);
}`;

export type Mood = 'calm' | 'players' | 'host' | 'battle' | 'win';

const MOODS: Record<Mood, [string, string, string]> = {
  calm: ['#160f24', '#2f1d4d', '#4b2c6e'],
  players: ['#0b1b29', '#123c4c', '#1b6068'],
  host: ['#220a1a', '#5c122c', '#8f2136'],
  battle: ['#280b0d', '#7a1c1c', '#c4482a'],
  win: ['#3a2408', '#a86a14', C.gold],
};
const CELL = 2;

const rgb = (colour: string): number[] => [1, 3, 5].map((i) => Number.parseInt(colour.slice(i, i + 2), 16) / 255);

export class Background {
  readonly sprite = new Sprite();
  mood: Mood = 'calm';
  /** Briefly quickens and brightens the swirl. */
  pulse = 0;
  /** The light of the music, from 0 to 1. It does not stir anything. */
  beat = 0;

  // `dynamic` makes the sprite follow when the texture changes size with the window.
  #texture = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest', dynamic: true });
  #drift = Math.random() * 50;
  #spin = 0;
  readonly #now = MOODS.calm.map(rgb);
  readonly #mesh: Mesh;
  readonly #uniforms = new UniformGroup({
    uResolution: { value: new Float32Array(2), type: 'vec2<f32>' },
    uClock: { value: new Float32Array(2), type: 'vec2<f32>' },
    uDark: { value: new Float32Array(3), type: 'vec3<f32>' },
    uMid: { value: new Float32Array(3), type: 'vec3<f32>' },
    uLight: { value: new Float32Array(3), type: 'vec3<f32>' },
    uPulse: { value: 0, type: 'f32' },
  });

  constructor() {
    const geometry = new MeshGeometry({
      positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.#mesh = new Mesh({
      geometry,
      shader: Shader.from({ gl: { vertex, fragment }, resources: { swirl: this.#uniforms } }) as never,
    });
    this.sprite.texture = this.#texture;
    this.sprite.scale.set(CELL);
  }

  resize(w: number, h: number): void {
    const [cols, rows] = [Math.ceil(w / CELL) + 1, Math.ceil(h / CELL) + 1];
    this.#texture.resize(cols, rows);
    this.#mesh.scale.set(cols, rows);
    this.#uniforms.uniforms.uResolution.set([cols, rows]);
  }

  update(dt: number, renderer: Renderer): void {
    this.pulse = Math.max(0, this.pulse - dt * 1.6);
    this.#drift += dt * (0.22 + this.pulse * 1.5);
    this.#spin += dt * (0.035 + this.pulse * 0.5);
    const blend = 1 - Math.exp(-dt * 2.2);
    MOODS[this.mood].forEach((colour, i) => {
      rgb(colour).forEach((c, j) => (this.#now[i]![j]! += (c - this.#now[i]![j]!) * blend));
    });
    const u = this.#uniforms.uniforms;
    u.uClock.set([this.#drift, this.#spin]);
    u.uDark.set(this.#now[0]!);
    u.uMid.set(this.#now[1]!);
    u.uLight.set(this.#now[2]!);
    u.uPulse = this.pulse + this.beat;
    renderer.render({ container: this.#mesh, target: this.#texture });
  }
}
