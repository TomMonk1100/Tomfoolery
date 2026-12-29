/** Cup registration in the original 360 by 480 reference frame. */
export function portrait(coffee: HTMLCanvasElement, desk: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1440;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.scale(3,3);
  g.drawImage(desk,0,0,360,480);
  g.resetTransform();
  paintPortrait(g,coffee);
  return canvas;
}

export function paintPortrait(g: CanvasRenderingContext2D, coffee: HTMLCanvasElement) {
  g.scale(3,3);
  g.translate(166.5,341);
  g.rotate(-0.055);
  g.scale(130,112);
  g.beginPath();
  g.arc(0,0,1,0,Math.PI*2);
  g.clip();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(coffee,-1.012,-1.012,2.024,2.024);
  const light = g.createRadialGradient(-.04,-.04,.58,0,0,1);
  light.addColorStop(0,'#ffdeb51a');
  light.addColorStop(.82,'#ffb87318');
  light.addColorStop(1,'#50220f77');
  g.fillStyle = light;
  g.fillRect(-1,-1,2,2);
}
