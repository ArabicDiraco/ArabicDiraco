// Ported directly from pyhlena-desgin/src/components/PhylenaIcons.tsx
// Precomputed halftone dot positions for Phylena's dotted icons.

export const PHYLENA_STENCIL_PATH =
  'M37.296 26.28H62.208L52.848 16.416H29.016V16.92C29.016 22.536 25.704 24.696 19.944 24.696H14.688L18.432 33.912H20.592C28.584 33.912 34.344 31.392 37.296 26.28ZM0 50.4H11.304V9.216H38.376C35.856 3.024 29.664 0 20.592 0H0V50.4Z';

export const PHYLENA_DOTS: [number, number, number][] = (() => {
  const dots: [number, number, number][] = [];
  const cells = 15;
  const cell = 100 / cells;

  const inStem = (x: number, y: number) => x >= 10 && x <= 26 && y >= 14 && y <= 88;
  const inTopBar = (x: number, y: number) =>
    y >= 14 && y <= 28 && x >= 10 && x <= 62 - Math.max(0, (28 - y) * 0.65);
  const inWing = (x: number, y: number) => {
    const upper = y >= 38 && y <= 53 && x >= 44 && x <= 90 - Math.max(0, (53 - y) * 0.8);
    const curve =
      y >= 48 &&
      y <= 64 &&
      x >= 30 &&
      x <= 58 - Math.max(0, (y - 48) * 1.15) &&
      x + (y - 48) * 0.7 >= 34;
    return upper || curve;
  };

  for (let row = 0; row < cells; row++) {
    const shift = row % 2 === 1 ? cell * 0.5 : 0;
    for (let col = 0; col < cells; col++) {
      const cx = col * cell + cell * 0.5 + shift;
      const cy = row * cell + cell * 0.5;
      if (inStem(cx, cy) || inTopBar(cx, cy) || inWing(cx, cy)) {
        const shade = ((cy - cx) / 100 + 1) * 0.5;
        const r = cell * (0.35 + 0.08 * shade);
        dots.push([Number(cx.toFixed(1)), Number(cy.toFixed(1)), Number(r.toFixed(2))]);
      }
    }
  }
  return dots;
})();

export const SUN_CORE_DOTS: [number, number][] = [
  [50, 50],
  [40, 44],
  [60, 44],
  [40, 56],
  [60, 56],
  [50, 38],
  [50, 62],
  [38, 50],
  [62, 50]
];

export const SUN_RAY_DOTS: [number, number, number][] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4;
  return [
    [Number((50 + 34 * Math.cos(angle)).toFixed(1)), Number((50 + 34 * Math.sin(angle)).toFixed(1)), 3.8] as [number, number, number],
    [Number((50 + 44 * Math.cos(angle)).toFixed(1)), Number((50 + 44 * Math.sin(angle)).toFixed(1)), 3.2] as [number, number, number]
  ];
}).flat();

export const MOON_DOTS: [number, number, number][] = (() => {
  const dots: [number, number, number][] = [];
  const cells = 11;
  const cell = 100 / cells;
  for (let row = 0; row < cells; row++) {
    const shift = row % 2 === 1 ? cell * 0.5 : 0;
    for (let col = 0; col < cells; col++) {
      const cx = col * cell + cell * 0.5 + shift;
      const cy = row * cell + cell * 0.5;
      const dMain = Math.hypot(cx - 48, cy - 52);
      const dCut = Math.hypot(cx - 72, cy - 32);
      if (dMain <= 40 && dCut > 33) {
        dots.push([Number(cx.toFixed(1)), Number(cy.toFixed(1)), 3.7]);
      }
    }
  }
  return dots;
})();

export const PERSON_DOTS: [number, number, number][] = (() => {
  const dots: [number, number, number][] = [];
  const cells = 10;
  const cell = 100 / cells;
  for (let row = 0; row < cells; row++) {
    const shift = row % 2 === 1 ? cell * 0.5 : 0;
    for (let col = 0; col < cells; col++) {
      const cx = col * cell + cell * 0.5 + shift;
      const cy = row * cell + cell * 0.5;
      const inHead = Math.hypot(cx - 50, cy - 31) <= 19;
      const inBody = cy >= 58 && cy <= 96 && Math.abs(cx - 50) <= 34 - Math.max(0, 66 - cy) * 1.4;
      if (inHead || inBody) {
        dots.push([Number(cx.toFixed(1)), Number(cy.toFixed(1)), 4.1]);
      }
    }
  }
  return dots;
})();
