/**
 * Draws the Diraco sticker pack: `node scripts/build-stickers.mjs` writes static/stickers/*.svg.
 *
 * Each drawing below is plain SVG on a 128x128 sheet. The white die-cut edge and its grey
 * keyline are made from the same shapes with a wider stroke, so they always fit the drawing.
 * Names and labels shown on the site live in src/lib/stickers.ts.
 * The Arabic words are outlines (IBM Plex Sans Arabic Bold), so a saved sticker needs no font.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const words = JSON.parse(readFileSync(new URL('./sticker-lettering.json', import.meta.url), 'utf8'));
/** The website shows them; the admin needs them to choose one for the app. */
const folders = ['../static/stickers/', '../../admin/public/stickers/'].map((path) => new URL(path, import.meta.url));

const INK = '#121417';
const PAPER = '#ffffff';
const SKY = '#6295d1';
const PALM = '#4d74a4';
const PEACH = '#fbdccc';
const GOLD = '#d9a441';
const DATE = '#c8573e';
const LEAF = '#3f8f6b';
const SKIN = '#dba374';
const WOOD = '#a86a3d';

/** Filled shape with the ink outline. */
const s = (fill, d, w = 4) => `<path fill="${fill}" stroke="${INK}" stroke-width="${w}" d="${d}"/>`;
/** Line only. */
const l = (d, color = INK, w = 4) => `<path fill="none" stroke="${color}" stroke-width="${w}" d="${d}"/>`;
/** Flat shape without outline. */
const f = (fill, d) => `<path fill="${fill}" stroke="none" stroke-width="0" d="${d}"/>`;
const c = (x, y, r, fill, w = 4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${w ? INK : 'none'}" stroke-width="${w}"/>`;
const at = (x, y, k, body, turn = 0) => `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ''} scale(${k})">${body}</g>`;

/** An Arabic word on its own white edge, `width` wide, centred on x with its lowest point on y. */
function word(name, x, y, width, fill = INK) {
  const [x0, , x1, y1] = words[name].box;
  const k = width / (x1 - x0);
  const n = (v) => +v.toFixed(3);
  return `<g transform="translate(${n(x - ((x0 + x1) / 2) * k)} ${n(y - y1 * k)}) scale(${n(k)})"><path fill="${PAPER}" stroke="${PAPER}" stroke-width="${n(9 / k)}" d="${words[name].d}"/><path fill="${fill}" stroke="none" stroke-width="0" d="${words[name].d}"/></g>`;
}

/* ---- The messenger: ghutra, agal and one wing, after the figure in the logo ---- */

const wing =
  s(PEACH, 'M38 110C20 118 2 112 -8 98C6 94 24 94 40 98Z') +
  s(SKY, 'M38 104C14 104 -6 90 -12 68C8 68 28 78 42 92Z') +
  s(PALM, 'M40 96C16 88 0 68 0 40C22 48 38 64 46 86Z') +
  l('M12 58C22 66 30 76 36 86M4 80C14 84 24 90 32 97', PAPER, 2.5);

const eyes = {
  open: c(55, 59, 3.4, INK, 0) + c(74, 59, 3.4, INK, 0),
  happy: l('M50 60Q55 53 60 60M69 60Q74 53 79 60'),
  shut: l('M50 58Q55 63 60 58M69 58Q74 63 79 58'),
  aside: c(58, 59, 3.4, INK, 0) + c(77, 59, 3.4, INK, 0)
};
const mouths = {
  smile: f(INK, 'M54 76C57 71 72 71 75 76C75 85 71 90 64.5 90S54 85 54 76Z') + f(PAPER, 'M59 75.500H70C69 80 60 80 59 75.500Z'),
  flat: f(INK, 'M54 76C57 71 72 71 75 76C75 85 71 90 64.5 90S54 85 54 76Z') + l('M61 78H68', PAPER, 2.5),
  o: f(INK, 'M54 76C57 71 72 71 75 76C75 85 71 90 64.5 90S54 85 54 76Z') + c(64.5, 78, 2.6, PAPER, 0)
};

const body = s(PAPER, 'M28 122C28 102 44 94 64 94S101 102 101 122Z') + l('M64.5 98V112', '#c9ced8', 3);

function head(eye = 'open', mouth = 'smile') {
  return (
    s(PAPER, 'M64 12C44 12 32 27 32 47C32 64 28 80 22 91C33 99 44 98 51 90H78C85 98 96 99 107 91C101 80 97 64 97 47C97 27 84 12 64 12Z') +
    l('M35 68L42 74M32 79L41 86M94 68L87 74M97 79L88 86M41 66L33 75M88 66L96 75', SKY, 2.5) +
    s(SKIN, 'M44 47C52 41 77 41 85 47V60C85 76 77 85 64.5 85S44 76 44 60Z') +
    l('M34 41C50 30 79 30 95 41', INK, 6) +
    l('M37 31C52 21 77 21 92 31', INK, 6) +
    l('M50 51Q55 48 59 51M70 51Q74 48 79 51', INK, 3) +
    eyes[eye] +
    mouths[mouth]
  );
}

const hand = (x, y) => c(x, y, 7, SKIN);
const person = (eye, mouth) => wing + body + head(eye, mouth);

const thumb =
    s(PALM, 'M14 60H36V96H14Z') +
    s(SKIN, 'M36 62C46 56 52 42 53 26C54 14 70 16 70 30C70 38 68 44 66 50H92C104 50 104 64 95 65C103 67 101 79 92 79C98 82 95 92 87 91C90 96 86 101 80 101H54C46 101 42 96 36 95Z') +
    l('M78 65H94M77 79H91M76 91H86', INK, 3) +
    c(25, 86, 2.5, PAPER, 0);

/* ---- The pack ---- */

const drawings = {
  hello:
    at(12, -4, 0.74, wing + body + s(PAPER, 'M92 118C104 112 111 98 112 82L124 84C124 104 116 118 100 124Z') + s(SKIN, 'M110 84C106 76 108 66 114 64C116 58 121 59 122 63C127 62 129 66 128 70C131 74 129 82 125 86Z') + head('happy')) +
    word('marhaba', 66, 126, 78, PALM),

  yalla:
    l('M4 30H22M0 46H14M6 62H20', SKY, 5) +
    at(34, -4, 0.72, person('open'), 6) +
    word('yalla', 78, 126, 48, DATE),

  shukran:
    at(14, -4, 0.74, person('shut') + s(PAPER, 'M102 122C104 108 94 100 74 100L72 111C82 111 88 114 88 122Z') + hand(70, 105)) +
    word('shukran', 66, 124, 54, LEAF),

  like: at(-2, 2, 1.06, thumb),

  tamam:
    at(8, -8, 0.92, thumb) +
    word('tamam', 78, 126, 66, PALM),

  mabrook:
    s(GOLD, 'M22 88 44 36 82 74Z') +
    l('M34 60 58 82M28 74 42 86', DATE, 5) +
    s(PAPER, 'M44 36C52 34 84 66 82 74C74 76 42 44 44 36Z') +
    l('M66 44C64 32 72 28 70 16M78 56C90 56 92 46 104 48', SKY, 5) +
    c(88, 28, 4.5, DATE, 0) + c(106, 66, 4.5, LEAF, 0) + c(52, 18, 4, PALM, 0) + c(108, 28, 3.5, GOLD, 0) +
    word('mabrook', 74, 122, 78, DATE),

  sleepy:
    at(16, 16, 0.86, person('shut', 'flat')) +
    l('M92 30H104L92 44H104', PALM, 5) + l('M110 8H120L110 20H120', SKY, 4.5),

  lost:
    at(18, 0, 0.8, person('aside', 'o')) +
    s(PEACH, 'M18 88 44 80 70 90 96 82 106 114 80 122 54 112 28 120Z') +
    l('M44 80 54 112M70 90 80 122', INK, 3) +
    l('M34 98C44 90 56 106 66 100S80 104 90 96', DATE, 3.5) +
    l('M88 98 96 106M96 98 88 106', DATE, 3.5),

  news:
    s(SKY, 'M30 34 100 22 112 96 42 108Z') +
    s(PAPER, 'M16 26H92V104C92 110 88 114 82 114H26C20 114 16 110 16 104Z') +
    f(INK, 'M26 36H82V48H26Z') +
    s(PEACH, 'M27 58H52V80H27Z', 3) +
    l('M62 60H82M62 70H82M62 80H76', INK, 4) + l('M27 92H82M27 102H66', '#b9bec8', 4),

  radio:
    l('M88 44 108 12', INK, 4) + c(108, 12, 4, DATE, 3) +
    l('M36 42C36 22 78 22 78 42', INK, 5) +
    s(DATE, 'M22 42H106C112 42 116 46 116 52V98C116 104 112 108 106 108H22C16 108 12 104 12 98V52C12 46 16 42 22 42Z') +
    s(PAPER, 'M66 52H106V68H66Z', 3) + l('M74 57V63M82 57V63M98 57V63', INK, 2.5) + l('M90 53V67', DATE, 3.5) +
    c(40, 76, 20, PEACH) + c(40, 76, 7, INK, 0) +
    c(76, 90, 7, GOLD, 3) + c(98, 90, 7, GOLD, 3) +
    l('M30 108V114M98 108V114', INK, 6),

  podcast:
    l('M30 58C30 88 98 88 98 58M64 82V108', INK, 6) +
    s(GOLD, 'M40 108H88C92 108 94 112 94 116H34C34 112 36 108 40 108Z') +
    s(SKY, 'M64 10C78 10 86 20 86 32V52C86 64 78 74 64 74S42 64 42 52V32C42 20 50 10 64 10Z') +
    l('M42 46H86', INK, 4) + l('M54 24V34M64 20V34M74 24V34', PAPER, 4) + s(PEACH, 'M42 46H86V54H42Z', 3) +
    l('M16 40C12 50 12 60 16 70M112 40C116 50 116 60 112 70', PALM, 5),

  books:
    s(LEAF, 'M20 88H104C110 88 110 110 104 110H20C14 110 14 88 20 88Z') + s(PAPER, 'M26 94H110V104H26Z', 3) +
    s(DATE, 'M28 64H108C114 64 114 88 108 88H28C22 88 22 64 28 64Z') + s(PAPER, 'M34 70H112V82H34Z', 3) +
    s(PAPER, 'M64 28C52 18 34 18 18 24V60C34 54 52 54 64 62C76 54 94 54 110 60V24C94 18 76 18 64 28Z') +
    l('M64 28V62', INK, 4) + l('M28 34C36 32 46 32 54 36M28 44C36 42 46 42 54 46M74 36C82 32 92 32 100 34', '#b9bec8', 3.5) +
    s(GOLD, 'M84 20V48L90 42 96 48V21Z', 3),

  oud:
    at(64, 64, 1, s(WOOD, 'M-5 -20H5L4 -58H-4Z') + s(WOOD, 'M-4 -56 16 -66 20 -58 4 -48Z') + l('M4 -66 6 -72M12 -70 14 -76', INK, 4) +
      s(GOLD, 'M0 -26C10 -20 34 -2 34 24C34 44 20 56 0 56S-34 44 -34 24C-34 -2 -10 -20 0 -26Z') +
      c(0, 12, 11, INK, 0) + l('M0 4V20M-8 12H8M-5.5 6.5 5.5 17.500M5.5 6.5-5.5 17.5', GOLD, 2) + c(0, 12, 11, 'none', 3) +
      s(INK, 'M-14 38H14V42H-14Z', 3) + l('M-3 -50V38M3 -50V38', PAPER, 1.8), 32) +
    l('M26 22V42M26 22 42 17V37', PALM, 4.5) + c(21, 43, 5.5, PALM, 0) + c(37, 38, 5.5, PALM, 0),

  tv:
    l('M46 12 64 32 84 10', INK, 5) +
    s(PALM, 'M20 32H108C114 32 118 36 118 42V94C118 100 114 104 108 104H20C14 104 10 100 10 94V42C10 36 14 32 20 32Z') +
    s(PEACH, 'M26 42H82C86 42 88 44 88 48V88C88 92 86 94 82 94H26C22 94 20 92 20 88V48C20 44 22 42 26 42Z') +
    f(GOLD, 'M22 78C36 66 48 84 60 74S80 70 86 76V88C86 91 84 92 82 92H26C23 92 22 90 22 88Z') + c(70, 58, 7, DATE, 0) +
    c(103, 52, 5, GOLD, 3) + c(103, 68, 5, GOLD, 3) + l('M98 82H108M98 90H108', INK, 3) +
    l('M34 104 28 116M94 104 100 116', INK, 6),

  markets:
    s(PAPER, 'M20 14H108C112 14 114 16 114 20V108C114 112 112 114 108 114H20C16 114 14 112 14 108V20C14 16 16 14 20 14Z') +
    l('M14 38H114', INK, 4) + c(26, 26, 3.5, DATE, 0) + c(38, 26, 3.5, GOLD, 0) + c(50, 26, 3.5, LEAF, 0) +
    l('M34 74V104M62 54V96M90 44V84', INK, 4) +
    s(DATE, 'M27 82H41V98H27Z') + s(LEAF, 'M55 64H69V90H55Z') + s(LEAF, 'M83 50H97V76H83Z') +
    l('M24 70 48 50 70 56', SKY, 4),

  meetings:
    s(PALM, 'M100 78H122C122 94 117 102 111 102S100 94 100 78Z') + l('M100 86H122', GOLD, 3) +
    l('M106 68C102 62 110 60 106 52M116 68C112 62 120 60 116 54', '#b9bec8', 3.5) +
    l('M30 50C4 44 4 90 32 88', INK, 9) + l('M30 50C4 44 4 90 32 88', GOLD, 3.5) +
    s(GOLD, 'M72 52C88 54 94 40 106 38C104 56 94 74 76 76Z') +
    s(GOLD, 'M38 46H70C68 60 84 74 84 92C84 104 78 112 70 112H38C30 112 24 104 24 92C24 74 40 60 38 46Z') +
    s(GOLD, 'M36 46C36 34 44 28 54 28S72 34 72 46Z') + l('M54 28V18', INK, 4) + c(54, 14, 5, DATE, 3) +
    l('M29 78H79M38 46H70', INK, 3) + l('M34 90 42 98 50 90 58 98 66 90 74 98', WOOD, 3.5),

  creators:
    s(SKY, 'M18 74H66V104C66 110 62 114 56 114H28C22 114 18 110 18 104Z') + s(INK, 'M14 64H70V74H14Z') + f(PAPER, 'M28 86H56V100H28Z') + l('M34 93H50', INK, 3) +
    s(WOOD, 'M48 66 94 12C98 8 108 16 104 21L60 74 46 82Z') + s(INK, 'M46 82 50 68 58 75Z', 2) + l('M88 20 97 28', GOLD, 4) +
    l('M78 108C86 92 94 116 102 102S114 100 118 104', DATE, 5) + c(98, 88, 3.5, DATE, 0),

  saved:
    l('M66 112C62 88 64 66 70 48', INK, 13) + l('M66 112C62 88 64 66 70 48', WOOD, 6) +
    s(LEAF, 'M70 46C54 28 34 28 18 44C34 40 52 44 68 52Z') + s(LEAF, 'M70 46C86 28 106 30 118 46C104 42 88 44 72 52Z') +
    s(LEAF, 'M70 46C64 26 48 14 32 16C46 22 58 34 66 50Z') + s(LEAF, 'M70 46C74 26 90 14 106 18C92 22 80 34 74 50Z') +
    s(LEAF, 'M69 48C50 50 34 60 30 76C42 64 56 58 70 56Z') + s(LEAF, 'M71 48C90 50 104 60 108 76C98 64 84 58 70 56Z') +
    c(58, 64, 5.5, DATE, 3) + c(68, 70, 5.5, DATE, 3) + c(79, 65, 5.5, DATE, 3) +
    s(GOLD, 'M32 112C44 102 92 102 104 112Z'),

  search:
    l('M82 82 110 110', INK, 17) + l('M88 88 110 110', DATE, 9) +
    c(54, 52, 38, PAPER, 5) + c(54, 52, 28, '#dfe9f6', 4) +
    l('M38 46C40 38 46 34 54 33', PAPER, 5) +
    c(46, 54, 3.5, INK, 0) + c(63, 54, 3.5, INK, 0) + l('M48 64Q55 69 61 64', INK, 3.5),

  home:
    s(GOLD, 'M10 64H52V112H10Z') +
    s(PEACH, 'M46 16H92V112H46Z') + s(GOLD, 'M42 12H96V22H42Z') +
    f(INK, 'M53 30H59V56H53ZM66 30H72V56H66ZM79 30H85V56H79Z') + l('M46 64H92', INK, 4) + l('M38 70H46M92 70H100M38 30H42M96 30H101M36 46H46M92 46H101', WOOD, 4) +
    s(PALM, 'M60 112V90C60 80 78 80 78 90V112Z') + s(PALM, 'M20 92V82C20 75 32 75 32 82V92Z', 3) +
    s(LEAF, 'M94 112C94 94 100 88 108 88S121 94 121 112Z') + l('M6 112H123', INK, 5) + c(110, 34, 8, DATE, 3),

  bank:
    at(6, 26, 1, s(GOLD, 'M10 0H88C93 0 96 3 96 8V50C96 55 93 58 88 58H10C5 58 2 55 2 50V8C2 3 5 0 10 0Z'), -8) +
    s(PALM, 'M26 42H112C118 42 122 46 122 52V98C122 104 118 108 112 108H26C20 108 16 104 16 98V52C16 46 20 42 26 42Z') +
    f(INK, 'M16 54H122V66H16Z') + s(PEACH, 'M28 76H48V92H28Z', 3) + l('M38 76V92M28 84H48', INK, 2.5) +
    l('M60 92H84', PAPER, 4) + c(100, 90, 8, DATE, 0) + c(108, 90, 8, GOLD, 0),

  wallet:
    at(30, 10, 1, s(LEAF, 'M4 0H74C78 0 80 2 80 6V44H0V6C0 2 2 0 4 0Z') + c(40, 20, 10, PEACH, 3), -7) +
    s(WOOD, 'M22 36H104C112 36 116 41 116 48V100C116 107 112 112 104 112H22C14 112 10 107 10 100V48C10 41 14 36 22 36Z') +
    l('M20 47H106M20 101H106', GOLD, 3) +
    s(DATE, 'M84 60H122V88H84C75 88 70 82 70 74S75 60 84 60Z') + c(86, 74, 5.5, GOLD, 3),

  unplugged:
    l('M8 90C20 90 16 64 34 64M120 42C110 42 114 64 96 64', INK, 7) +
    s(DATE, 'M34 48H46C54 48 58 56 58 64S54 80 46 80H34Z') + l('M58 57H68M58 71H68', INK, 5) +
    s(PALM, 'M96 48H88C80 48 78 56 78 64S80 80 88 80H96Z') +
    c(43, 60, 2.6, INK, 0) + c(43, 70, 2.6, INK, 0) + l('M51 62C49 64 49 67 51 69', INK, 2.5) +
    c(90, 60, 2.6, PAPER, 0) + c(90, 70, 2.6, PAPER, 0) +
    l('M68 40V28M56 42 48 32M80 42 88 32M68 90V102M57 88 50 97M79 88 86 97', GOLD, 5),

  science:
    l('M64 20V12', INK, 5) + c(64, 9, 6, 'none', 4) + s(GOLD, 'M52 26C52 16 76 16 76 26Z') +
    c(64, 70, 46, GOLD) + c(64, 70, 35, '#dfe9f6', 3.5) +
    l('M64 26V31M64 109V114M20 70H25M103 70H108M33 39 37 43M91 97 95 101M95 39 91 43M37 97 33 101', INK, 3.5) +
    c(64, 80, 19, 'none', 3.5) + l('M64 36V104M31 70H97', PALM, 3) +
    s(DATE, 'M36 96 60 66 92 44 68 74Z', 3.5) + c(64, 70, 5, PAPER, 3.5),

  technology:
    s(INK, 'M42 8H86C94 8 98 12 98 20V108C98 116 94 120 86 120H42C34 120 30 116 30 108V20C30 12 34 8 42 8Z') +
    f('#dfe9f6', 'M38 22C38 18 40 16 44 16H84C88 16 90 18 90 22V106C90 110 88 112 84 112H44C40 112 38 110 38 106Z') +
    f(INK, 'M54 16H74C74 22 70 23 68 23H60C58 23 54 22 54 16Z') +
    s(PAPER, 'M46 34H82V56H62L54 64V56H46Z', 3) + l('M54 45H74', PALM, 3.5) +
    s(LEAF, 'M20 70H70C74 70 74 90 70 90H66L62 98 56 90H20C16 90 16 70 20 70Z') + l('M28 80H34M42 80H48M56 80H62', PAPER, 4.5) +
    l('M54 106H74', INK, 3),

  discover:
    s(PAPER, 'M58 14C88 24 104 50 104 80C88 74 72 74 54 80C62 58 64 34 58 14Z') + l('M70 26C78 40 80 56 77 74', SKY, 4) +
    s(PEACH, 'M50 32C52 50 46 68 34 80H50Z') +
    l('M56 10V88', INK, 5) + s(DATE, 'M56 8 38 14 56 20Z', 3) +
    s(WOOD, 'M10 80C28 90 92 92 120 76C116 96 104 106 90 106H40C24 106 14 94 10 80Z') + l('M20 92C44 98 90 98 112 90', GOLD, 4) +
    l('M4 110Q14 102 24 110T44 110T64 110T84 110T104 110T124 110', SKY, 6)
};

/** The same shapes, one colour, every stroke `grow` wider: the paper around the sticker. */
function edge(art, color, grow) {
  return art
    .replace(/fill="(?!none)[^"]*"/g, `fill="${color}"`)
    .replace(/stroke="[^"]*"/g, `stroke="${color}"`)
    .replace(/stroke-width="([^"]*)"/g, (_, w) => `stroke-width="${+(Number(w) + grow).toFixed(2)}"`)
    // inside a scaled group the edge would shrink with it
    .replace(/(<g transform="[^"]*scale\(([\d.]+)\)">)([\s\S]*?)(<\/g>)/g, (_, open, k, inner, close) =>
      open + inner.replace(/stroke-width="([^"]*)"/g, (__, w) => `stroke-width="${+(Number(w) - grow + grow / Number(k)).toFixed(2)}"`) + close);
}

/** Moves the sheet under drawings that are not centred on it: [right, down]. */
const nudge = {
  bank: [2, -3],
  creators: [2, -2]
};

for (const folder of folders) mkdirSync(folder, { recursive: true });
for (const [name, raw] of Object.entries(drawings)) {
  const art = raw.replace(/(\d\.\d*?[1-9])0+(?=\D)/g, '$1');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="${(nudge[name]?.[0] ?? 0) - 10} ${(nudge[name]?.[1] ?? 0) - 10} 148 148" stroke-linecap="round" stroke-linejoin="round">` +
      `${edge(art, '#d6d8dd', 12)}${edge(art, '#ffffff', 9.5)}${art}</svg>\n`;
  for (const folder of folders) writeFileSync(new URL(`${name}.svg`, folder), svg);
}

/* The picture of people without one of their own: the messenger on the sky, cut round by the page. */
writeFileSync(
  new URL('../static/icons/user.svg', import.meta.url),
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128" stroke-linecap="round" stroke-linejoin="round">' +
    `${f(PEACH, 'M0 0H128V128H0Z')}${c(100, 30, 15, GOLD, 0)}${at(4, 20, 0.93, body + head('happy'))}</svg>\n`
);
console.log(`${Object.keys(drawings).length} stickers written`);
