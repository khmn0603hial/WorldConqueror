import { canPlaceInState } from '../engine/characters';
import type { State } from '../types/world';
import type { UiContext } from '../ui/context';
import { getShortestDeltaX, MAP_WIDTH } from '../utils/mapWrap';
import { pathOf } from './geometry';
import type { CameraFrame } from './types';

const padding = 280;
type Preview = {
  image: HTMLCanvasElement;
  target: string;
  camera: CameraFrame;
};
const previews = new WeakMap<UiContext, Preview>();
const paths = new WeakMap<State, Path2D>();
const hatching = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();
function pattern(g: CanvasRenderingContext2D) {
  let hatch = hatching.get(g);
  if (hatch) return hatch;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 10;
  const ctx = tile.getContext('2d')!;
  ctx.fillStyle = '#643a972e';
  ctx.fillRect(0, 0, 10, 10);
  ctx.strokeStyle = '#d49affb8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.lineTo(2, -2);
  ctx.moveTo(0, 10);
  ctx.lineTo(10, 0);
  ctx.moveTo(8, 12);
  ctx.lineTo(12, 8);
  ctx.stroke();
  hatch = g.createPattern(tile, 'repeat')!;
  hatching.set(g, hatch);
  return hatch;
}

function drawMask(g: CanvasRenderingContext2D, camera: CameraFrame, ctx: UiContext, id: string) {
  const regionMask = new Path2D();
  const { k, tx, ty, width, height } = camera;
  for (const region of ctx.world.states) {
    if (!canPlaceInState(id, region)) continue;
    const [west, south, east, north] = region.bounds;
    if ((90 - north) * k + ty > height || (90 - south) * k + ty < 0) continue;
    for (const wrap of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const offsetX = tx + wrap * k;
      if ((west + 180) * k + offsetX > width || (east + 180) * k + offsetX < 0) continue;
      let path = paths.get(region);
      if (!path) {
        path = pathOf(region.geometry);
        paths.set(region, path);
      }
      regionMask.addPath(path, { a: k, d: k, e: offsetX, f: ty });
    }
  }
  g.save();
  g.fillStyle = pattern(g);
  g.fill(regionMask, 'evenodd');
  g.strokeStyle = '#a364d8';
  g.lineWidth = 1;
  g.stroke(regionMask);
  g.restore();
}

export function drawAppointmentPreview(
  g: CanvasRenderingContext2D,
  camera: CameraFrame,
  ctx: UiContext,
  id: string,
) {
  if (ctx.ui.personPlacement === undefined) return;

  const target = id;
  let preview = previews.get(ctx);
  let dx = preview
    ? getShortestDeltaX(preview.camera.tx / camera.k, camera.tx / camera.k) * camera.k
    : 0;
  let dy = preview ? camera.ty - preview.camera.ty : 0;
  if (
    !preview ||
    preview.target !== target ||
    preview.camera.k !== camera.k ||
    preview.camera.width !== camera.width ||
    preview.camera.height !== camera.height ||
    Math.abs(dx) > padding ||
    Math.abs(dy) > padding
  ) {
    const image = preview?.image ?? document.createElement('canvas');
    image.width = Math.ceil(camera.width + 2 * padding);
    image.height = Math.ceil(camera.height + 2 * padding);
    drawMask(
      image.getContext('2d')!,
      {
        ...camera,
        tx: camera.tx + padding,
        ty: camera.ty + padding,
        width: image.width,
        height: image.height,
      },
      ctx,
      id,
    );
    preview = { image, target, camera };
    previews.set(ctx, preview);
    dx = 0;
    dy = 0;
  }
  g.drawImage(
    preview.image,
    padding - dx,
    padding - dy,
    camera.width,
    camera.height,
    0,
    0,
    camera.width,
    camera.height,
  );
}
