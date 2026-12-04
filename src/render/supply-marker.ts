export interface Marker {
  id: string;
  x: number;
  y: number;
  radius: number;
}
/** Screen-space collision avoidance for the separate supply marker. */
export function supplyPosition(origin: Marker, obstacles: Marker[], width: number, height: number) {
  const radius = 8;
  for (let ring = 0; ring < 16; ring++)
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2,
        distance = origin.radius + radius + 7 + ring * 12;
      const x = origin.x + Math.cos(angle) * distance,
        y = origin.y + Math.sin(angle) * distance;
      if (x < radius || y < radius || x > width - radius || y > height - radius) continue;
      if (obstacles.every((p) => Math.hypot(x - p.x, y - p.y) > radius + p.radius + 3)) return { x, y };
    }
  return null; // A dense/occluded view is resolved by zooming; never overlap an industry icon.
}
export function drawSupply(
  ctx: CanvasRenderingContext2D,
  origin: Marker,
  at: { x: number; y: number },
  pending: boolean,
  small: boolean,
) {
  const { x, y } = at,
    r = small ? 8 : 12;
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y);
  ctx.lineTo(x, y);
  ctx.strokeStyle = '#ad9e6c88';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#203b32';
  ctx.fill();
  ctx.strokeStyle = pending ? '#eb8d32' : '#d5c594';
  ctx.stroke();
  ctx.strokeStyle = pending ? '#eb8d32' : '#f0deae';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.rect(x - 4, y - 3, 8, 7);
  ctx.moveTo(x - 4, y - 3);
  ctx.lineTo(x, y - 5);
  ctx.lineTo(x + 4, y - 3);
  ctx.moveTo(x, y - 3);
  ctx.lineTo(x, y + 4);
  ctx.stroke();
}
