import { CHIP, drawChip, drawFront, rounded, type Assets } from './face';
import { RATIO, paint, warm } from './paint';
import { goldChip, type CardRecipe } from './recipe';

/** Only the design, without logo and name. Works without 3D too, with softer colours. */
export function design(canvas: HTMLCanvasElement, recipe: Pick<CardRecipe, 'style' | 'colours' | 'seed'>, width: number): void {
  canvas.width = Math.round(width);
  canvas.height = Math.round(width / RATIO);
  if (paint(canvas, recipe)) return;
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width: w, height: h } = canvas;
  c.fillStyle = recipe.colours[3];
  c.fillRect(0, 0, w, h);
  for (const [x, y, colour] of [[0.12, 0.08, 0], [0.92, 0.12, 1], [0.84, 0.96, 2]] as const) {
    const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, w * 0.72);
    g.addColorStop(0, recipe.colours[colour]);
    g.addColorStop(1, `${recipe.colours[colour]}00`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
}

/** The whole front, flat, with round corners: for small pictures of the card, and for browsers without 3D. `line`: see `drawFront`. */
export async function flatCard(canvas: HTMLCanvasElement, recipe: CardRecipe, assets: Assets, emptyName: string, width: number, line = ''): Promise<void> {
  const art = document.createElement('canvas'), ink = document.createElement('canvas');
  await warm();
  design(art, recipe, width);
  await drawFront(ink, recipe, assets, emptyName, line);
  canvas.width = art.width;
  canvas.height = art.height;
  const c = canvas.getContext('2d')!;
  rounded(c, 0, 0, canvas.width, canvas.height, canvas.width * 0.042);
  c.clip();
  c.drawImage(art, 0, 0);
  c.imageSmoothingQuality = 'high';
  c.drawImage(ink, 0, 0, canvas.width, canvas.height);

  // In 3D the chip is an object of its own; here it is a drawing.
  const chip = document.createElement('canvas');
  drawChip(chip);
  const metal = chip.getContext('2d')!;
  metal.globalCompositeOperation = 'multiply';
  metal.fillStyle = goldChip(recipe) ? CHIP.gold : CHIP.silver;
  metal.fillRect(0, 0, chip.width, chip.height);
  const [x, y, w, h] = [CHIP.left, CHIP.middle - CHIP.height / 2, CHIP.width, CHIP.height].map((part) => part * canvas.width);
  rounded(c, x, y, w, h, w * 0.14);
  c.clip();
  c.drawImage(chip, x, y, w, h);
}
