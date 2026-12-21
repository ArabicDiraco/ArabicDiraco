import {
  ANCHORS,
  ANCHOR_HALF,
  BULLSEYES,
  MARKER_DOT,
  MARKER_INNER,
  MARKER_OUTER,
  RADIUS,
  encode,
  parseLoginLink,
  type DotCode,
  type DotCodeLogin
} from '@authic/dotcode';

const DARK_INK = '#1A34C8';
const PALE_INK = '#DCE4FB';
const CENTER_BG = '#1A2F9B';
const ACCENT_GREEN = '#00C985';

const DARK_HALF = 0.29; // Spec requires 0.26–0.32
const PALE_HALF = 0.1;

function f(n: number): string {
  return Number(n.toFixed(3)).toString();
}

/**
 * Renders an encoded AUTHENTIC Dot Code v3 into a self-contained SVG (white background,
 * dark ink squares 0.29 half-side, pale ink dots, two 1:1:3:1:1 bullseyes, two 2.2x2.2
 * anchor squares, and the center AUTHENTIC mark inside radius 3.3).
 */
export function renderDotCodeSvg(code: DotCode): string {
  const pad = 2.5;
  const extent = RADIUS + pad;
  const viewBox = `${-extent} ${-extent} ${extent * 2} ${extent * 2}`;
  const ringMid = (MARKER_INNER + MARKER_OUTER) / 2;
  const ringStroke = MARKER_OUTER - MARKER_INNER;
  const anchorSide = ANCHOR_HALF * 2;
  const darkSide = DARK_HALF * 2;
  const paleSide = PALE_HALF * 2;

  const darkRects: string[] = [];
  const paleRects: string[] = [];

  for (const cell of code.cells) {
    if (cell.dark) {
      darkRects.push(
        `<rect x="${f(cell.x - DARK_HALF)}" y="${f(cell.y - DARK_HALF)}" width="${darkSide}" height="${darkSide}"/>`
      );
    } else {
      paleRects.push(
        `<rect x="${f(cell.x - PALE_HALF)}" y="${f(cell.y - PALE_HALF)}" width="${paleSide}" height="${paleSide}"/>`
      );
    }
  }

  const bullseyes = BULLSEYES.map(
    ([mx, my]) =>
      `<circle cx="${mx}" cy="${my}" r="${ringMid}" fill="none" stroke="${DARK_INK}" stroke-width="${ringStroke}"/>` +
      `<circle cx="${mx}" cy="${my}" r="${MARKER_DOT}" fill="${DARK_INK}"/>`
  ).join('');

  const anchors = ANCHORS.map(
    ([ax, ay]) =>
      `<rect x="${f(ax - ANCHOR_HALF)}" y="${f(ay - ANCHOR_HALF)}" width="${anchorSide}" height="${anchorSide}" fill="${DARK_INK}"/>`
  ).join('');

  // Center AUTHENTIC mark: rounded square within radius 3.3.
  const centerMark =
    `<g aria-hidden="true">` +
    `<rect x="-2.15" y="-2.15" width="4.3" height="4.3" rx="0.95" fill="${CENTER_BG}"/>` +
    `<path fill="#FFFFFF" d="M-0.98 1.24L-0.25 -1.16H0.27L1.00 1.24H0.46L0.32 0.72H-0.32L-0.46 1.24ZM-0.20 0.28H0.20L0.00 -0.48Z"/>` +
    `<circle cx="1.22" cy="-1.12" r="0.46" fill="${ACCENT_GREEN}"/>` +
    `</g>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="280" height="280" role="img" aria-label="AUTHENTIC Dot Code">` +
    `<rect x="${-extent}" y="${-extent}" width="${extent * 2}" height="${extent * 2}" fill="#FFFFFF"/>` +
    `<g fill="${PALE_INK}">${paleRects.join('')}</g>` +
    `<g fill="${DARK_INK}">${darkRects.join('')}</g>` +
    bullseyes +
    anchors +
    centerMark +
    `</svg>`
  );
}

export function renderDotCodeFromLogin(login: DotCodeLogin): string {
  return renderDotCodeSvg(encode(login));
}

/** Parses an AUTHENTIC login link and renders its Dot Code v3 SVG, or null if invalid. */
export function renderLoginDotCodeSvg(link: string | null | undefined): string | null {
  if (!link) return null;
  const parsed = parseLoginLink(link);
  if (!parsed) return null;
  return renderDotCodeFromLogin(parsed);
}
