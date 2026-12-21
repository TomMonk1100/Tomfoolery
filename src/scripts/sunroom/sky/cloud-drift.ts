/** SceneClock supplies wind-speed-scaled seconds. Only future travel should
 * respond to a changed forecast, even after hours on a second monitor. */
export class CloudDrift {
  x = 0;
  z = 0;
  private last: number | null = null;
  private bearing = 0;
  advance(time: number, from: number, still: boolean) {
    if (this.last === null) this.bearing = from;
    const dt = Math.max(0, time - (this.last ?? time));
    this.last = time;
    if (still || !dt) return;
    const delta = from - this.bearing;
    this.bearing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt / 5));
    this.x -= Math.sin(this.bearing) * dt;
    this.z -= Math.cos(this.bearing) * dt;
  }
}
