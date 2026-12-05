import type { Scene } from './scene';
export function drawCityMarker(ctx: Scene['ctx'], x: number, y: number, capital: boolean, zoom: number) {
  ctx.fillStyle = capital ? '#ffe08b' : '#e9ddb7';
  ctx.strokeStyle = '#25342d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (capital) {
    const radius = zoom > 3 ? 7 : 5;
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? radius : radius * 0.44;
      const px = x + Math.cos(angle) * r,
        py = y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else ctx.arc(x, y, zoom > 3 ? 3.5 : 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
