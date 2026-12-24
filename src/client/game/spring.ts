/** A value that chases its target with weight and bounce. Nearly all motion in the game is one of these. */
export class Spring {
  v = 0;
  to: number;

  /**
   * `speed` is how many times per second it would swing if nothing slowed it.
   * `damping` below 1 overshoots and bounces, 1 settles without passing the target.
   */
  constructor(
    public x: number,
    public speed = 3,
    public damping = 0.62,
  ) {
    this.to = x;
  }

  /** Implicit integration, so a long frame can never make it explode. */
  step(dt: number): number {
    const w = this.speed * Math.PI * 2;
    this.v = (this.v + dt * w * w * (this.to - this.x)) / (1 + 2 * dt * w * this.damping + dt * dt * w * w);
    this.x += dt * this.v;
    return this.x;
  }

  snap(x = this.to): void {
    this.x = this.to = x;
    this.v = 0;
  }

  kick(v: number): void {
    this.v += v;
  }
}

export const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
