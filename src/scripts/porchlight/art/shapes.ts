// Broad color masses for the composition pass. Coordinates are in room units.
export type Paint = (ctx: CanvasRenderingContext2D) => void;

export function shapes(ctx: CanvasRenderingContext2D) {
  return {
    fill(color: string | CanvasGradient, path: string) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(path));
    },
    oval(color: string | CanvasGradient, x: number, y: number, rx: number, ry: number, angle = 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
      ctx.fill();
    },
    wash(x: number, y: number, dx: number, dy: number, ...colors: string[]) {
      const gradient = ctx.createLinearGradient(x, y, x + dx, y + dy);
      colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
      return gradient;
    },
  };
}
