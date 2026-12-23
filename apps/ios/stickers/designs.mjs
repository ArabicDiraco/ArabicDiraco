/** The 30 designs on a 600 x 600 sheet. `cut` is the outer shape: the white vinyl edge follows it. */
import { arc, bent, centred, circle, cursor, deep, fill, foil, gradient, group, line, poly, mixed, rect, ring, silver, text, typed, wavy, worn } from './kit.mjs';

export const packs = ['The Icons', 'Developer Culture', 'Creative Chaos', 'The Studio Series', 'Internet Culture', "Collector's Edition"];
export const designs = [];
const add = (pack, id, label, arabic, cut, art, defs = '') => designs.push({ pack, id, label, arabic, cut, art, defs });
const repeat = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');

/* ---- 01 The Icons ---- */
{
  const [cobalt, dark, ivory, coral] = ['#2140F5', '#0E1C8A', '#FBF3E0', '#FF6A4D'];
  const name = text('script', 'Claude', 56, 210, 480);
  const swash = 'M84 420C190 386 330 380 440 396C450 398 452 412 440 413C320 408 210 414 92 444C76 448 70 426 84 420Z';
  const tab = rect(96, 116, 270, 74, 10);
  const all = deep(name, 14, 22, 22, dark) + fill(name, cobalt) + fill(name, 'url(#a)') + fill(swash, dark) + cursor(464, 382, 26, 52, coral) + fill(tab, dark) + fill(text('barlow', 'MADE WITH', 120, 134, 222, 38, 40), ivory);
  add(0, 'made-with-claude', 'Made with Claude', 'صُنع مع كلود', group(fill(name + swash + tab + rect(464, 382, 26, 52) + rect(100, 250, 380, 150)) + fill(name, '', 'transform="translate(14 22)"'), 'rotate(-7 300 300)'), group(all, 'rotate(-7 300 300)'), gradient('a', [[0, '#7D90FF'], [0.45, '#2140F5'], [0.46, '#2140F5'], [1, '#2140F5']]));
}
{
  const body = rect(106, 106, 388, 388, 26);
  const pins = repeat(8, (i) => rect(134 + i * 44, 62, 24, 476, 5) + rect(62, 134 + i * 44, 476, 24, 5));
  const c = 'M424 222A150 150 0 1 0 424 378L378 346A94 94 0 1 1 378 254Z';
  add(0, 'claude-inside', 'Claude inside', 'كلود بالداخل', fill(rect(62, 62, 476, 476, 14)),
    fill(rect(62, 62, 476, 476, 14), '#4A4F5A') + fill(pins, 'url(#s)') + fill(body, '#1B1D22') + line(rect(122, 122, 356, 356, 16), '#3B3F48', 3) + fill(c, 'url(#s)') + fill(circle(144, 456, 9), '#5B606B') +
    fill(text('grotesk', 'claude', 262, 264, 180, 0), '#fff') + fill(text('grotesk', 'inside', 262, 316, 140, 0), '#C8F53C') + cursor(414, 314, 17, 32, '#C8F53C'), silver('s', 60));
}
{
  const [forest, butter] = ['#0F4A37', '#FFE48A'];
  const shape = 'M300 54H418L494 130V400H112V270C112 150 180 54 300 54Z';
  const curves = repeat(7, (i) => { const k = 26 + i * 24; return line(`M300 ${270 - k * 1.13}C${300 - k * 0.72} ${270 - k * 1.13} ${300 - k} ${270 - k * 0.55} ${300 - k} 270V${392 - i * 3}`, butter, 11); });
  const wires = repeat(7, (i) => { const k = 26 + i * 24; const top = 270 - k * 1.13; return line(`M300 ${top}H${300 + k * 0.62}L${300 + k} ${top + k * 0.38}V${i % 2 ? 392 - i * 3 : 340 - i * 8}`, butter, 11) + (i % 2 ? '' : fill(circle(300 + k, 340 - i * 8, 11), butter)); });
  const plate = rect(62, 416, 476, 120, 60);
  add(0, 'human-x-ai', 'Human × AI', 'الإنسان × الذكاء', fill(shape + plate + rect(130, 380, 340, 60)), fill(shape, forest) + curves + wires + line('M300 262V392', butter, 11) + fill(plate, butter) +
    fill(text('grotesk', 'HUMAN', 104, 450, 214, 0), forest) + line('M346 458L382 494M382 458L346 494', '#F0532D', 13) + fill(text('mono', 'AI', 410, 450, 66, 52), forest) + cursor(488, 450, 16, 52, '#F0532D'));
}
{
  const [orange, lavender, ink, cream] = ['#E2531B', '#C9B8FF', '#2B1438', '#FFF4E4'];
  const faces = ['anton', 'playfair', 'mono', 'bagel', 'abril', 'unbounded', 'stencil', 'limelight', 'archivo', 'script', 'dela'];
  const at = (i) => [214 + (i % 3) * 108, 70 + Math.floor(i / 3) * 116];
  const colours = [[orange, cream], [lavender, ink], [ink, lavender], [cream, orange], [ink, orange], [orange, ink], [lavender, orange], [orange, lavender], [cream, ink], [ink, cream], [lavender, ink]];
  const tiles = [...'DIFFERENTLY'].map((letter, i) => { const [x, y] = at(i); return fill(rect(x, y, 108.500, 116.500), colours[i][0]) + fill(centred(faces[i], letter, x + 54, y + 21, 74), colours[i][1]); }).join('');
  const column = rect(74, 70, 140.500, 464);
  add(0, 'think-differently', 'Think differently', 'فكّر باختلاف', fill(rect(74, 70, 464, 464)), fill(column, ink) + group(fill(text('archivo', 'THINK', 0, 0, 424, 100), cream), 'translate(94 514) rotate(-90)') + tiles + fill(rect(430, 418, 108, 116), cream) + cursor(466, 438, 36, 76, orange));
}
{
  const half = (y) => 150 + 92 * Math.cos(((y - 300) / 245) * Math.PI) ** 2 * (y < 300 ? 1 : 1) + 0;
  const lean = (y) => 34 * Math.sin(((y - 55) / 490) * 2 * Math.PI);
  const rows = [['THE', 60, 24], ['CLAUDE', 96, 26], ['CLAUDE', 134, 40], ['CLAUDE', 186, 62], ['CLAUDE', 260, 92], ['CLAUDE', 364, 62], ['CLAUDE', 438, 40], ['CLAUDE', 490, 24], ['EFFECT', 524, 22]];
  const map = (y, h) => (u, v) => { const q = y + v * h; return [300 + lean(q) + (u - 0.5) * 2 * (half(q) - 14), q]; };
  const edge = [];
  for (let y = 46; y <= 556; y += 6) edge.push([300 + lean(y) + half(y), y]);
  for (let y = 556; y >= 46; y -= 6) edge.push([300 + lean(y) - half(y), y]);
  add(0, 'the-claude-effect', 'The Claude effect', 'تأثير كلود', fill(poly(...edge)), fill(poly(...edge), '#101014') + rows.map(([words, y, h], i) => fill(bent('archivo', words, map(y, h), words === 'THE' ? 700 : 0), i === 4 ? '#FF5A47' : '#F7F1E3')).join(''));
}
{
  const nut = poly(...ring(300, 286, 246, 6, 0));
  const inner = poly(...ring(300, 286, 214, 6, 0));
  const plate = poly([44, 318], [60, 302], [540, 302], [556, 318], [556, 390], [540, 406], [60, 406], [44, 390]);
  const stripes = repeat(5, (i) => poly([244 + i * 26, 430], [257 + i * 26, 430], [245 + i * 26, 452], [232 + i * 26, 452]));
  add(0, 'built-with-intelligence', 'Built with intelligence', 'بُني بذكاء', fill(nut + plate), fill(nut, 'url(#s)') + fill(inner, '#24272D') + line(inner, '#0F1114', 5) + fill(circle(300, 162, 52), 'url(#s)') + fill(circle(300, 162, 34), '#0F1114') + cursor(290, 142, 20, 40, '#FFB21A') +
    fill(text('stencil', 'BUILT WITH', 162, 242, 276, 0), '#F1F2F4') + fill(plate, '#FFB21A') + line(plate, '#24272D', 6) + fill(text('stencil', 'INTELLIGENCE', 86, 332, 428, 0), '#17191D') + fill([[66, 354], [534, 354]].map(([x, y]) => circle(x, y, 9)).join(''), '#24272D') + fill(stripes, '#FFB21A'), silver('s', 50));
}

/* ---- 02 Developer Culture ---- */
{
  const [paper, wine] = ['#F6E3AE', '#6D1130'];
  const card = 'M116 130H554V470H46V200Z';
  const on = '1010110100101101001011010110100101101001'.split('');
  const holes = [0, 1, 2, 3].map((row) => repeat(22, (i) => (on[(i * (row + 3) + row * 7) % 40] === '1' ? rect(80 + i * 20.500, 336 + row * 30, 9, 20) : ''))).join('');
  add(1, 'compiled-by-claude', 'Compiled by Claude', 'جمّعه كلود', fill(card), fill(card, paper) + fill(rect(46, 316, 508, 154), wine) + fill(holes, paper) + fill(text('spaceMono', '$ compiled by', 124, 160, 250, 0), wine) + fill(text('blockMono', 'CLAUDE', 78, 218, 390, 72), wine) + cursor(484, 218, 40, 72, '#F2572B'));
}
{
  const [plum, lime] = ['#3A0F3F', '#CDF63C'];
  const zero = circle(300, 292, 168, 226);
  const hole = circle(300, 292, 84, 138);
  const bug = fill(circle(0, 0, 32, 42), plum) + fill(circle(0, -48, 20, 16), plum) + line('M0 -34V40', lime, 5) + line('M-30 -16L-54 -32M-32 6H-60M-28 26L-52 44M30 -16L54 -32M32 6H60M28 26L52 44M-9 -60L-22 -78M9 -60L22 -78', plum, 7);
  const upper = rect(54, 92, 262, 76, 38), lower = rect(196, 422, 350, 96, 48);
  add(1, 'zero-bugs-big-ideas', 'Zero bugs. Big ideas.', 'صفر أخطاء. أفكار كبيرة.', fill(zero + upper + lower), fill(zero, plum) + fill(hole, lime) + group(bug, 'translate(300 292) rotate(152)') + fill(upper, lime) + line(upper, plum, 7) + fill(text('grotesk', 'ZERO BUGS.', 82, 114, 206, 32), plum) + fill(lower, '#fff') + line(lower, plum, 7) + fill(text('archivo', 'BIG IDEAS.', 226, 448, 290, 44), plum));
}
{
  const [green, pink, ink] = ['#12644A', '#FFC3D6', '#0B2B21'];
  const boxes = [rect(56, 84, 330, 108, 54), rect(220, 246, 190, 108, 54), rect(116, 408, 428, 108, 54)];
  const links = 'M386 138H450A54 54 0 0 1 504 192V246A54 54 0 0 1 450 300H410M220 300H140A54 54 0 0 0 86 354V408A54 54 0 0 0 128 460';
  add(1, 'trust-the-process', 'Trust the process', 'ثق بالعملية', boxes.map((b) => fill(b)).join('') + line(links, '#fff', 34) + fill(rect(100, 140, 400, 320)), line(links, ink, 34) + line(links, pink, 12, 'stroke-dasharray="1 25"') + fill(boxes[0], green) + fill(boxes[1], ink) + fill(boxes[2], pink) + line(boxes[2], ink, 7) +
    fill(text('unbounded', 'TRUST', 96, 114, 250, 48), pink) + fill(text('unbounded', 'the', 262, 276, 106, 48), '#fff') + fill(text('unbounded', 'PROCESS', 156, 438, 326, 48), ink) + cursor(494, 438, 16, 48, green));
}
{
  const [navy, coral, peach] = ['#0C1A4B', '#FF5D4F', '#FFD2A6'];
  const arch = 'M66 300A234 234 0 0 1 534 300V540H66Z';
  const sun = 'M136 330A164 164 0 0 1 464 330Z';
  const slits = [[236, 6], [262, 9], [290, 13], [318, 16]].map(([y, h]) => rect(120, y, 360, h)).join('');
  const ship = poly([156, 300], [444, 300], [414, 356], [186, 356]);
  const boxes = [[214, 262, coral], [262, 262, peach], [310, 262, '#fff'], [262, 224, '#fff'], [310, 224, coral]];
  add(1, 'shipped-before-sunrise', 'Shipped before sunrise', 'أُطلق قبل الشروق', fill(arch), fill(arch, navy) + fill([[130, 200], [182, 142], [428, 150], [474, 220], [300, 92]].map(([x, y]) => circle(x, y, 4)).join(''), peach) + `<g filter="url(#w)">${fill(sun, coral)}</g>` + fill(slits, navy) +
    boxes.map(([x, y, c]) => fill(rect(x, y, 45, 36), c)).join('') + fill(rect(376, 222, 40, 80), peach) + fill(rect(384, 234, 24, 12), navy) + fill(ship, '#fff') + fill(rect(66, 348, 468, 192), navy) + line('M96 362q17 -16 34 0t34 0t34 0t34 0t34 0t34 0t34 0t34 0t34 0t34 0t34 0t34 0', peach, 6) +
    fill(text('shoulders', 'SHIPPED BEFORE', 104, 388, 392, 44), '#fff') + fill(text('archivo', 'SUNRISE', 104, 448, 366, 0), coral) + cursor(480, 448, 16, 62, peach), worn('w', 4, 0.73));
}
{
  const [blue, leaf, cream] = ['#1D35C9', '#2F9E5B', '#FFF6DF'];
  const brace = 'M286 62C196 62 168 104 168 168V218C168 258 150 276 98 280V326C150 330 168 348 168 388V438C168 502 196 544 286 544V490C244 490 230 474 230 438V388C230 340 212 316 182 303C212 290 230 266 230 218V168C230 132 244 116 286 116Z';
  const leaves = 'M286 88C300 40 352 32 394 48C380 92 336 112 286 88ZM300 92C330 126 372 134 404 118C388 86 340 74 300 92Z';
  const box = 'M250 142H540V490H250Z';
  add(1, 'code-is-just-the-beginning', 'Code is just the beginning', 'الكود مجرد البداية', fill(brace + leaves + box + rect(190, 100, 90, 400)), fill(box, cream) + fill(leaves, leaf) + line('M290 88C320 84 350 72 376 58', '#1C6B3B', 5) + fill(brace, blue) +
    fill(text('mono', 'CODE', 262, 170, 226, 0), blue) + fill(text('serifItalic', 'is just the', 262, 266, 222, 0), '#101A5C') + fill(text('fraunces', 'beginning', 262, 344, 260, 0), blue) + line('M267 444H410', blue, 10) + cursor(426, 420, 24, 48, leaf));
}

/* ---- 03 Creative Chaos ---- */
{
  const [red, ink, sky] = ['#C22F20', '#1F1230', '#D9F0F2'];
  const bowl = circle(300, 212, 166), base = poly([184, 356], [416, 356], [462, 536], [138, 536]), lid = 'M236 74V40H364V74Z';
  const balls = [[210, 292, '#FFB938'], [270, 318, '#8C6BFF'], [334, 316, '#FF8DB4'], [394, 286, '#2FA46C'], [192, 226, '#FF8DB4'], [250, 250, '#1F1230'], [312, 254, '#FFB938'], [372, 226, '#F0532D'], [232, 178, '#2FA46C'], [294, 190, '#F0532D'], [352, 164, '#8C6BFF'], [286, 126, '#FF8DB4']];
  const faces = [line('M0 -13V13M-12 -7L12 7M12 -7L-12 7', '#fff', 6), fill('M-12 11L0 -13L12 11Z', '#fff'), fill(circle(0, 0, 17, 10), '#fff') + fill(circle(0, 0, 7), ink), fill('M4 -15A15 15 0 1 0 15 5A12 12 0 0 1 4 -15Z', '#fff'), line('M-13 4q6 -14 13 -4t13 -4', '#fff', 6), cursor(-6, -14, 12, 28, '#CDF63C')];
  add(2, 'too-many-ideas', 'Too many ideas', 'أفكار كثيرة جداً', fill(bowl + base + lid), fill(bowl, sky) + balls.map(([x, y, c], i) => group(fill(circle(0, 0, 33), c) + faces[i % 6], `translate(${x} ${y}) rotate(${(i * 47) % 60 - 30})`)).join('') + line(circle(300, 212, 160), ink, 12) + line('M186 150A126 126 0 0 1 232 100', '#fff', 12) + fill(lid, red) + fill(base, red) + fill(poly([184, 356], [416, 356], [424, 386], [176, 386]), ink) +
    fill(text('bagel', 'TOO MANY', 192, 402, 216, 0), '#FFE9C2') + fill(text('bagel', 'IDEAS', 194, 456, 212, 0), '#FFE9C2'));
}
{
  const [pink, wine] = ['#FFB8CF', '#6B0F33'];
  const bubble = 'M150 72H450A92 92 0 0 1 542 164V330C542 366 534 384 516 384S492 366 492 346C492 330 470 330 470 348V452C470 478 458 490 442 490S414 478 414 452V400C414 384 392 384 392 400V426C392 446 382 456 368 456S344 446 344 426V414C344 398 322 398 322 414V508C322 532 310 544 294 544S266 532 266 508V416C266 400 244 400 244 416V440C244 458 234 468 220 468S196 458 196 440V408C196 390 172 390 172 408C172 430 160 440 146 440S122 430 122 408C122 392 58 388 58 330V164A92 92 0 0 1 150 72Z';
  const words = text('bagel', 'one more', 112, 142, 376, 0) , more = text('bagel', 'prompt', 112, 238, 336, 0);
  add(2, 'one-more-prompt', 'One more prompt', 'طلب واحد بعد', fill(bubble), fill(bubble, pink) + line('M86 170A66 66 0 0 1 140 104', '#fff', 14) + fill(circle(294, 502, 8, 16) + circle(442, 446, 7, 14), '#fff') + fill(words + more, wine) + cursor(464, 238, 24, 72, '#F0432D'));
}
{
  const cap = (x, y, w, h, side, top, edge) => fill(rect(x, y, w, h, 30), side) + fill(rect(x + 18, y + 8, w - 36, h - 48, 24), top) + line(rect(x + 18, y + 8, w - 36, h - 48, 24), edge, 4);
  const plus = 'M298 236V286M273 261H323';
  add(2, 'ctrl-create', 'Ctrl + create', 'كنترول + إبداع', group(fill(rect(54, 86, 200, 190, 30)), 'rotate(-8 154 180)') + group(fill(rect(66, 300, 468, 220, 30)), 'rotate(4 300 410)') + fill(circle(332, 214, 48)) + fill(rect(150, 200, 230, 160)),
    group(cap(54, 86, 200, 190, '#B9B2A2', '#F3EDDF', '#fff') + fill(text('grotesk', 'ctrl', 92, 118, 92, 0), '#24212B'), 'rotate(-8 154 180)') + fill(circle(332, 214, 48), '#24212B') + line('M332 192V236M310 214H354', '#fff', 11) +
    group(cap(66, 300, 468, 220, '#4B1FB8', '#7C4DFF', '#A98BFF') + fill(text('syne', 'create', 112, 366, 322, 0), '#fff') + cursor(452, 350, 26, 84, '#D8FF3E'), 'rotate(4 300 410)'));
}
{
  const [ink, cream, rose, teal, gold] = ['#231430', '#FFF3DC', '#FF7D9C', '#0D7C78', '#FFC23D'];
  const top = poly([300, 128], [432, 196], [300, 264], [168, 196]), left = poly([168, 196], [300, 264], [300, 416], [168, 348]), right = poly([432, 196], [432, 348], [300, 416], [300, 264]);
  const upper = arc('playfair', 'Beautifully', 300, 330, 212, 88, 0, 6);
  const drop = [0, 14, -8, 18, 4, -12, 12, -4, 18, 0, -10, 14, 2], turn = [-8, 6, -4, 10, -6, 5, -10, 8, -4, 7, -8, 4, 10];
  const faces = ['anton', 'bagel', 'archivo', 'abril', 'dela', 'mono', 'chango', 'anton', 'syne', 'bagel', 'archivo', 'abril', 'grotesk'];
  const low = mixed('UNPREDICTABLE', faces, 62, 474, 476, 58, 9, (i) => ({ drop: drop[i] * 0.7, turn: turn[i], color: [rose, teal, ink][i % 3] }));
  add(2, 'beautifully-unpredictable', 'Beautifully unpredictable', 'غير متوقع بشكل جميل', fill(upper + poly([300, 128], [432, 196], [432, 348], [300, 416], [168, 348], [168, 196])) + low.replace(/fill="#[0-9A-F]+"/g, '') + fill(rect(66, 440, 468, 62) + rect(200, 380, 200, 80) + 'M120 240Q300 40 480 240L432 300H168Z'),
    fill(upper, ink) + fill(top, gold) + fill(left, rose) + fill(right, teal) + group(ring(0, 0, 25, 6).map(([x, y]) => fill(circle(x, y, 15), cream)).join('') + fill(circle(0, 0, 13), rose), 'translate(300 196) scale(1 .52)') +
    group(fill(circle(0, 0, 44, 26), cream) + fill(circle(0, 0, 17), ink), 'matrix(1 .515 0 1 234 306)') + group(cursor(-18, -42, 36, 84, gold), 'matrix(1 -.515 0 1 366 306)') + line('M300 128L432 196V348L300 416L168 348V196ZM168 196L300 264L432 196M300 264V416', ink, 8) + low);
}
{
  const ink = '#171326';
  const parts = [['think', 50, 90, 292, '#B9A5FF'], ['ing', 342, 90, 184, '#FFD84D'], ['in', 50, 226, 130, '#FF8F6B'], ['tok', 180, 362, 184, '#8FE3B4'], ['ens', 364, 362, 184, '#FFB3D1']];
  add(2, 'thinking-in-tokens', 'Thinking in tokens', 'أفكر بالرموز', fill(parts.map(([, x, y, w]) => rect(x, y, w, 136)).join('') + rect(180, 226, 184, 136)), parts.map(([w, x, y, wide, c]) => fill(rect(x, y, wide, 136), c)).join('') + fill(rect(180, 226, 184, 136), ink) + cursor(204, 250, 40, 88, '#D8FF3E') +
    fill(parts.map(([w, x, y, wide]) => typed('mono', w, x + (wide - w.length * 52.8) / 2, y + 98, 88)).join(''), ink));
}

/* ---- 04 The Studio Series ---- */
{
  const [ivory, black, red] = ['#F5EFE2', '#141414', '#D8321F'];
  const tag = 'M206 80L240 46H360L394 80V552H206Z';
  add(3, 'claude-creative-department', 'Claude Creative Department', 'قسم كلود الإبداعي', fill('M186 80L230 46H370L414 80V552H186Z'), fill('M186 80L230 46H370L414 80V552H186Z', ivory) + fill(circle(300, 92, 20), black) + fill(circle(300, 92, 10), '#fff') + group(fill(text('serif', 'Claude', 0, 0, 330, 128), black), 'translate(206 520) rotate(-90)') + line('M352 136V528', black, 2) +
    group(fill(text('grotesk', 'CREATIVE', 0, 0, 132, 20), black), 'translate(368 528) rotate(-90)') + group(fill(text('grotesk', 'DEPARTMENT', 0, 0, 176, 20), black), 'translate(368 384) rotate(-90)') + cursor(368, 144, 20, 44, red));
}
{
  const [night, clay, sand, sky] = ['#1C2541', '#D9663B', '#F0DFC0', '#9CC3E6'];
  const cell = (x, y, bg, d, c) => fill(rect(x, y, 128.500, 128.500), bg) + fill(d, c);
  const slab = rect(108, 440, 384, 122);
  add(3, 'intelligence-reimagined', 'Intelligence, reimagined', 'الذكاء بتصوّر جديد', fill(rect(108, 184, 384, 378) + rect(108, 56, 256, 140)) + group(fill(rect(-64, -64, 128, 128)), 'translate(446 126) rotate(18)'),
    cell(108, 56, night, 'M108 184A128 128 0 0 1 236 56V184Z', sand) + cell(236, 56, clay, 'M236 56A128 128 0 0 1 364 184H236Z', night) +
    cell(108, 184, sand, 'M108 184H236V312A128 128 0 0 1 108 184Z', clay) + cell(236, 184, sky, circle(300, 248, 46), night) + cell(364, 184, night, 'M364 184H492A128 128 0 0 1 364 312Z', sky) +
    cell(108, 312, sky, 'M108 440A64 64 0 0 1 236 440ZM108 376A64 64 0 0 1 236 376Z', night) + cell(236, 312, night, 'M236 312H364L236 440Z', clay) + cell(364, 312, clay, 'M364 312A128 128 0 0 0 492 440V312Z', sand) + cursor(290, 224, 20, 48, sand) +
    group(fill(rect(-64, -64, 128, 128), sand) + fill('M-64 -64A128 128 0 0 1 64 64H-64Z', clay), 'translate(446 126) rotate(18)') +
    fill(slab, sand) + fill(text('serif', 'Intelligence,', 126, 452, 244, 0), night) + fill(text('serifItalic', 'reimagined', 262, 508, 208, 0), clay));
}
{
  const [yellow, ink, pink, wood] = ['#FFC928', '#1A1A1E', '#F7A6B4', '#F3D9AE'];
  const pencil = poly([58, 160], [150, 104], [478, 104], [478, 216], [150, 216]);
  const cord = 'M530 160H540V300C540 352 500 372 450 372H140C84 372 60 396 60 436S84 500 130 500H396';
  const eraser = rect(478, 104, 56, 112, 18);
  add(3, 'made-by-humans', 'Made by humans. Powered by Claude.', 'صنعه البشر. بدعم من كلود.', fill(pencil + eraser + 'M100 180H545V400L500 500H100L60 436L100 370Z' + rect(380, 456, 110, 88, 16)) + line(cord, '#fff', 18) + line('M480 478H530M480 522H530', '#fff', 14),
    line(cord, ink, 18) + fill(pencil, yellow) + fill(poly([58, 160], [150, 104], [150, 216]), wood) + fill(poly([58, 160], [92, 139], [92, 181]), ink) + line('M150 140H478M150 180H478', '#E5A80F', 3) + fill(rect(452, 104, 34, 112), '#C7CBD1') + fill(eraser, pink) + fill(rect(154, 134, 290, 52), yellow) + fill(text('barlow', 'MADE BY HUMANS.', 158, 144, 284, 0), ink) +
    fill(text('barlow', 'POWERED BY', 122, 256, 176, 0), ink) + fill(text('archivo', 'CLAUDE.', 122, 304, 290, 48), '#2140F5') + line('M486 480H526M486 520H526', '#9AA0AA', 12) + fill(rect(380, 456, 110, 88, 16), ink) + cursor(404, 476, 18, 48, yellow));
}
{
  const [violet, orange, ink] = ['#A793FF', '#FF6B2C', '#25104A'];
  const round = circle(222, 226, 164), square = rect(262, 128, 274, 274);
  const band = rect(62, 430, 476, 96);
  add(3, 'the-future-is-collaborative', 'The future is collaborative', 'المستقبل تعاوني', fill(round + square + band + rect(120, 340, 410, 120)), fill(rect(262, 380, 274, 60), '#fff') + `<g style="isolation:isolate"><g filter="url(#w)">${fill(round, violet)}</g><g filter="url(#w)" style="mix-blend-mode:multiply">${fill(square, orange)}</g></g>` + cursor(306, 184, 30, 92, '#fff') + fill(text('fraunces', 'The', 82, 172, 104, 0), ink) + fill(typed('fraunces', 'future', 82, 270, 52) + typed('fraunces', 'is', 408, 300, 130), ink) + fill(band, ink) + fill(text('grotesk', 'collaborative', 88, 446, 424, 0), '#fff'), worn('w', 8, 0.76));
}
{
  const [wine, pink, cream] = ['#741530', '#FFC7CF', '#FFF3E2'];
  const cover = rect(130, 248, 340, 296, 10);
  const sticks = [170, 218, 266, 362, 410].map((x) => fill(rect(x, 176, 22, 100), '#E9C99A') + fill(circle(x + 11, 176, 17, 22), wine)).join('');
  const flame = 'M325 118C286 96 306 62 328 44C330 66 362 74 358 100C356 116 342 124 325 118Z';
  add(3, 'another-good-idea', 'Another good idea', 'فكرة جيدة أخرى', fill(cover + rect(158, 154, 286, 110, 20) + flame + rect(306, 100, 40, 80)), fill(rect(150, 200, 300, 60), '#fff') + sticks + fill(rect(314, 122, 22, 160), '#E9C99A') + fill(circle(325, 126, 15, 20), '#2A1010') + fill(flame, '#FF7A1A') + fill('M326 108C312 98 318 84 328 76C330 86 342 90 340 100C339 107 333 111 326 108Z', '#FFE27A') + fill(cover, wine) + fill(rect(130, 248, 340, 20), '#58102A') + fill(rect(130, 500, 340, 26), '#2B0A14') +
    fill(text('serifItalic', 'Another', 160, 288, 198, 0), pink) + fill(text('abril', 'good', 160, 344, 214, 0), cream) + fill(text('abril', 'idea', 262, 424, 150, 0), cream) + cursor(424, 424, 20, 58, '#FF7A1A'));
}

/* ---- 05 Internet Culture ---- */
{
  const [blue, gold, cream] = ['#123CB8', '#F5B62E', '#FFF6E2'];
  const rosette = wavy(300, 236, 176, 12, 22);
  const tails = poly([196, 350], [290, 380], [262, 548], [220, 512], [160, 534]) + poly([404, 350], [310, 380], [338, 548], [380, 512], [440, 534]);
  add(4, 'it-worked-on-the-first-try', 'It worked on the first try', 'اشتغل من أول محاولة', fill(rosette + tails + rect(230, 360, 140, 130)), fill(tails, '#0B2678') + line('M232 372L204 516M368 372L396 516', gold, 8) + fill(rosette, blue) + repeat(22, (i) => { const [[a, b], [c, d]] = [ring(300, 236, 140, 22)[i], ring(300, 236, 178, 22)[i]]; return line(`M${a} ${b}L${c} ${d}`, '#0B2678', 4); }) + fill(circle(300, 236, 138), gold) + fill(circle(300, 236, 126), cream) +
    fill(text('shoulders', 'IT WORKED', 206, 152, 188, 50), blue) + fill(text('serifItalic', 'on the', 250, 212, 100, 0), blue) + fill(text('shoulders', 'FIRST TRY', 206, 254, 188, 50), '#D8321F') + cursor(288, 316, 24, 12, gold));
}
{
  const [mint, deepGreen, tangerine] = ['#BFEBD6', '#0C4B43', '#FF6A2A'];
  const bottle = 'M196 184C196 160 220 152 246 150H354C380 152 404 160 404 184V508C404 532 388 548 364 548H236C212 548 196 532 196 508Z';
  const pump = 'M276 150V112H246C222 112 206 100 190 100V74H334C350 74 358 84 358 96V112H324V150Z';
  add(4, 'prompt-refine-repeat', 'Prompt. Refine. Repeat.', 'اطلب. حسّن. كرّر.', fill(bottle + pump), fill(pump, tangerine) + fill(rect(246, 132, 108, 30, 4), deepGreen) + fill(bottle, mint) + fill('M196 390C240 366 270 414 320 390S380 376 404 390V508C404 532 388 548 364 548H236C212 548 196 532 196 508Z', '#7FD0B0') + fill(rect(212, 206, 176, 254, 12), '#fff') +
    fill(typed('grotesk', 'Prompt.', 228, 254, 38), deepGreen) + fill(typed('grotesk', 'Refine.', 228, 302, 38), deepGreen) + fill(typed('grotesk', 'Repeat.', 228, 350, 38), tangerine) + line('M262 412A28 28 0 1 1 290 440M262 412L250 398M262 412L276 400', deepGreen, 7) + cursor(332, 404, 18, 40, tangerine) + line('M216 196V500', '#fff', 8, 'opacity=".7"'));
}
{
  const [lav, ink, tomato] = ['#CDBDFF', '#1D1433', '#F1502F'];
  const hanger = 'M170 96A44 44 0 0 1 214 52H386A44 44 0 0 1 430 96V504A44 44 0 0 1 386 548H214A44 44 0 0 1 170 504Z';
  const knot = 'M170 318C220 318 214 268 262 270C330 272 356 372 288 372C222 372 252 262 322 266C390 270 372 366 312 362C246 358 262 292 316 300C364 308 346 344 312 338C270 330 230 306 268 288C320 264 402 300 358 344C330 372 286 340 334 318H430';
  add(4, 'currently-overthinking', 'Currently overthinking', 'أبالغ في التفكير حالياً', fill(hanger), fill(hanger, lav) + fill(circle(300, 146, 62), ink) + fill(circle(300, 146, 54), '#fff') + line(knot, ink, 8) + fill(text('serifItalic', 'Currently', 196, 218, 150, 0), ink) + fill(text('archivo', 'OVER', 196, 402, 208, 0), tomato) + fill(text('shoulders', 'THINKING', 196, 468, 186, 48), ink) + cursor(390, 468, 14, 48, tomato));
}
{
  const [ink, paper] = ['#111827', '#FFFFFF'];
  const tint = ['#FF9B85', '#FFC46B', '#F6E27F', '#A8E0B0', '#9CC7F7', '#C3AEFB'];
  const win = (x, y, c) => fill(rect(x, y, 330, 250, 14), ink) + fill(rect(x + 6, y + 6, 318, 238, 9), paper) + fill(`M${x + 6} ${y + 44}V${y + 15}a9 9 0 0 1 9 -9h300a9 9 0 0 1 9 9v29Z`, c) + fill([22, 40, 58].map((d) => circle(x + d, y + 26, 6)).join(''), ink);
  const at = (i) => [54 + i * 32, 60 + i * 38];
  add(4, 'just-one-last-change', 'Just one last change', 'آخر تعديل فقط', fill(tint.map((_, i) => rect(...at(i), 330, 250, 14)).join('')), tint.map((c, i) => win(...at(i), c)).join('') + fill(typed('archivo', 'Just one', 238, 356, 52) + typed('archivo', 'last', 238, 412, 52) + typed('archivo', 'change', 238, 468, 52), ink) + line('M241 424H338', '#F0432D', 7) + cursor(448, 430, 18, 44, '#F0432D'));
}
{
  const [navy, coral] = ['#101C4F', '#FF5F52'];
  const sign = 'M264 84C280 56 320 56 336 84L520 402C536 430 516 462 484 462H116C84 462 64 430 80 402Z';
  const inner = 'M276 110C286 92 314 92 324 110L490 398C500 416 488 436 468 436H132C112 436 100 416 110 398Z';
  const plate = rect(74, 414, 452, 124, 14);
  add(4, 'human-supervision-required', 'Human supervision required', 'مطلوب إشراف بشري', fill(sign + plate), fill(sign, navy) + fill(inner, coral) + fill('M172 306C220 240 380 240 428 306C380 372 220 372 172 306Z', '#fff') + line('M172 306C220 240 380 240 428 306C380 372 220 372 172 306Z', navy, 12) + fill(circle(300, 306, 46), navy) + cursor(289, 280, 22, 52, coral) + line('M300 226V190M254 234L240 204M346 234L360 204', navy, 12) + fill(plate, navy) +
    fill(text('barlow', 'HUMAN SUPERVISION', 98, 434, 404, 42), '#fff') + fill(text('barlow', 'REQUIRED', 98, 488, 180, 34), coral) + fill(repeat(7, (i) => poly([304 + i * 28, 488], [320 + i * 28, 488], [306 + i * 28, 522], [290 + i * 28, 522])), coral));
}

/* ---- 06 Collector's Edition ---- */
{
  const wax = 'M306 50C366 42 402 74 446 104C500 138 548 190 544 262C542 306 556 340 536 392C516 450 462 470 422 510C384 548 332 552 286 546C228 542 190 526 146 488C104 456 62 424 54 362C46 316 62 286 56 240C52 178 104 142 148 108C196 72 246 54 306 50Z';
  const raise = (d) => fill(d, '#4C0A1E', 'transform="translate(2.5 3.5)"') + fill(d, '#E07A92', 'transform="translate(-1.5 -2)"') + fill(d, '#C4425F');
  add(5, 'the-seal', 'Made with Claude, the seal', 'ختم صُنع مع كلود', fill(wax), fill(wax, 'url(#x)') + line('M112 190C140 126 220 78 300 76', '#F0A0B2', 12, 'opacity=".55"') + fill(circle(300, 300, 196), '#5C0D25') + fill(circle(301, 303, 192), '#8E1A36') +
    raise(arc('abril', 'MADE WITH', 300, 300, 140, 60, 0, 50)) + raise(arc('abril', 'CLAUDE', 300, 300, 182, 60, 180, 110, true)) + raise(circle(134, 300, 7) + circle(466, 300, 7)) + raise('M356 246A78 78 0 1 0 356 354L330 334A46 46 0 1 1 330 266Z') + raise(rect(300, 268, 18, 64)), gradient('x', [[0, '#C73A5A'], [0.5, '#96203D'], [1, '#6B1029']], 60));
}
{
  const [ink, paper, red] = ['#17406B', '#F7EBCF', '#C63D22'];
  const teeth = [];
  for (let i = 0; i < 13; i++) teeth.push([108 + i * 32, 58], [108 + i * 32, 542]);
  for (let i = 0; i < 16; i++) teeth.push([92, 74 + i * 30.200], [508, 74 + i * 30.200]);
  const sheet = rect(92, 58, 416, 484);
  const bites = teeth.map(([x, y]) => circle(x, y, 9)).join('');
  const lines = repeat(26, (i) => { const y = 176 + i * 9; return line(`M136 ${y}H464`, ink, 1.200 + 2.600 * (1 - i / 26)); });
  const globe = repeat(17, (i) => { const y = -88 + i * 11, w = Math.sqrt(96 * 96 - y * y); return line(`M${-w} ${y}Q0 ${y + 16} ${w} ${y}`, ink, 2 + i * 0.35); });
  add(5, 'the-intelligence-stamp', 'The intelligence stamp', 'طابع الذكاء', fill(sheet), `<mask id="m"><path d="${sheet}" fill="#fff"/><path d="${bites}" fill="#000"/></mask><g mask="url(#m)">${fill(sheet, paper)}</g>` + `<g filter="url(#w)">` + line(rect(124, 92, 352, 416), ink, 5) + lines + fill(circle(300, 292, 104), paper) + group(globe, 'translate(300 292)') + line(circle(300, 292, 97), ink, 5) + group(line(circle(0, 0, 150, 36), red, 9), 'translate(300 292) rotate(-18)') + fill(circle(150, 246, 13), red) + `<g clip-path="url(#h)">${fill(circle(300, 292, 94), paper)}${group(globe, 'translate(300 292)')}</g>` +
    fill(text('barlow', 'THE INTELLIGENCE', 142, 112, 316, 0), ink) + fill(rect(124, 424, 352, 84), ink) + fill(text('limelight', 'STAMP', 144, 442, 190, 48), paper) + fill(text('barlow', 'CLAUDE', 356, 442, 84, 28), paper) + cursor(446, 442, 11, 28, red) + '</g>', worn('w', 11, 0.72) + '<clipPath id="h"><path d="M180 180H420V262L180 340Z"/></clipPath>');
}
{
  const lozenge = 'M300 44L556 300L300 556L44 300Z';
  const c = 'M352 214A92 92 0 1 0 352 344L338 330A72 72 0 1 1 338 228Z';
  add(5, 'claude-originals', 'Claude Originals', 'كلود الأصلية', fill(lozenge), fill(lozenge, '#0D0D10') + line('M300 72L528 300L300 528L72 300Z', 'url(#f)', 5) + line('M300 86L514 300L300 514L86 300Z', 'url(#f)', 1.500) + fill(text('bodoni', 'C', 226, 178, 78, 0), 'url(#f)') + fill(text('bodoniItalic', 'O', 293, 178, 80, 0), 'url(#f)') + line('M150 292H450M150 392H450', 'url(#g)', 2) +
    fill(text('bodoni', 'CLAUDE', 158, 306, 284, 44, 60), 'url(#f)') + fill(text('bodoni', 'ORIGINALS', 196, 362, 208, 20, 160), 'url(#f)') + cursor(293, 412, 14, 38, 'url(#f)'), foil('f') + '<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="150" y1="0" x2="450" y2="0"><stop stop-color="#B8F3E6"/><stop offset=".5" stop-color="#FFC4E4"/><stop offset="1" stop-color="#B4D5FF"/></linearGradient>');
}
{
  const badge = wavy(286, 316, 212, 16, 8);
  const tick = 'M186 268L264 346L516 78L556 116L266 422L148 306Z';
  add(5, 'human-tested', 'Human tested', 'مُختبر من إنسان', fill(badge + tick), fill(badge, 'url(#s)') + fill(wavy(286, 316, 190, 14, 8), 'url(#f)') + repeat(9, (i) => line(wavy(286, 316, 182 - i * 9, 13 - i, 8), '#fff', 1.500, 'opacity=".7"')) + fill(tick, '#15171C') + fill(text('unbounded', 'HUMAN', 146, 200, 196, 0), '#15171C') + fill(text('unbounded', 'TESTED', 188, 444, 196, 0), '#15171C'), silver('s', 40) + foil('f', 50));
}
