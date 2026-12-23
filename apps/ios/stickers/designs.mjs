/** "Made with Diraco": 18 designs on a 600 x 600 sheet, about money, crypto and the souq. The logo's blue, lavender and peach run through all of them. */
import { arc, circle, deep, fill, gradient, group, line, poly, rect, ring, text, wavy } from './kit.mjs';
import { mark } from './mark.mjs';

export const designs = [];
const add = (id, label, arabic, cut, art, defs = '') => designs.push({ id, label, arabic, cut, art, defs: defs + (art.includes('url(#logo)') ? colours : '') });
const repeat = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
const [navy, blue, sky, lavender, peach, cream, gold, green, red] = ['#0B1D2C', '#198FDB', '#75A5DE', '#B8B7D8', '#FEC9B1', '#FFF6EA', '#F2B53A', '#1E8A5B', '#D9472F'];

/** The mark of the logo, `w` wide, in its own colours or in one. */
const logo = (x, y, w, color = 'url(#logo)') => group(fill(mark, color, 'fill-rule="evenodd"'), `translate(${x} ${y}) scale(${w / 1012}) translate(-80 -222)`);
const colours = '<linearGradient id="logo" gradientUnits="userSpaceOnUse" x1="771" y1="215" x2="432" y2="1046"><stop offset="0" stop-color="#2586D4"/><stop offset=".3" stop-color="#198FDB"/><stop offset=".5" stop-color="#75A5DE"/><stop offset=".62" stop-color="#B8B7D8"/><stop offset=".8" stop-color="#E6C2C2"/><stop offset="1" stop-color="#FEC9B1"/></linearGradient>';
const coin = (x, y, r, mark = '', face = gold, rim = '#B97A10') => group(fill(circle(0, 0, r), rim) + fill(circle(0, 0, r * 0.84), face) + mark, `translate(${x} ${y})`);
const bitcoinless = (r, c) => line(`M${-r * 0.3} ${r * 0.36}V${-r * 0.36}M${-r * 0.3} ${-r * 0.36}C${r * 0.62} ${-r * 0.5} ${r * 0.62} ${r * 0.5} ${-r * 0.3} ${r * 0.36}`, c, r * 0.16);

/* The name */
{
  const name = text('script', 'Diraco', 66, 218, 468);
  const swash = 'M88 448C200 410 330 404 452 420C462 422 462 438 450 438C326 432 214 440 98 472C82 476 74 454 88 448Z';
  const tab = rect(100, 122, 262, 74, 10);
  add('made-with-diraco', 'Made with Diraco', 'صُنع مع درعكو', group(fill(name + swash + tab + rect(104, 180, 340, 240) + circle(480, 428, 17) + rect(440, 412, 40, 32)) + fill(name, '', 'transform="translate(12 20)"'), 'rotate(-6 300 300)'),
    group(deep(name, 12, 20, 10, navy) + fill(name, 'url(#a)') + fill(swash, navy) + fill(circle(480, 428, 17), peach) + fill(tab, navy) + fill(text('barlow', 'MADE WITH', 124, 140, 214, 38, 40), peach), 'rotate(-6 300 300)'),
    gradient('a', [[0, blue], [0.45, sky], [0.72, lavender], [1, peach]], 65));
}
{
  const edge = wavy(300, 300, 240, 9, 28);
  add('diraco-seal', 'The Diraco seal', 'ختم درعكو', fill(edge), fill(edge, navy) + line(circle(300, 300, 212), sky, 4) + line(circle(300, 300, 142), sky, 4) +
    fill(arc('unbounded', 'MADE WITH DIRACO', 300, 300, 162, 37, 0, 26), cream) + fill(arc('unbounded', 'NEWS · MONEY · SOUQ', 300, 300, 191, 28, 180, 34, true), lavender) + logo(203, 212, 194));
}
{
  const card = rect(-222, -140, 444, 280, 34);
  add('diraco-pay-card', 'Diraco Pay', 'درعكو باي', group(fill(card), 'translate(300 300) rotate(-9)'), group(fill(card, navy) + logo(-14, -76, 210) +
    fill(text('syne', 'Diraco Pay', -186, -104, 226), '#fff') + fill(rect(-186, -30, 66, 50, 10), gold) + line('M-186 -5H-120M-153 -30V20', '#B97A10', 4) + line('M-92 -24q16 19 0 38M-74 -32q24 27 0 54M-56 -40q32 35 0 70', '#fff', 7) + fill([0, 1, 2, 3, 5, 6, 7, 8].map((i) => circle(-178 + i * 20, 92, 6)).join(''), '#fff'), 'translate(300 300) rotate(-9)'));
}
/* Crypto */
{
  const moon = 'M372 60A240 240 0 1 0 532 372A196 196 0 0 1 372 60Z';
  const banner = rect(66, 424, 468, 100, 50);
  const ship = fill('M0 -92C36 -58 40 -6 26 42H-26C-40 -6 -36 -58 0 -92Z', '#fff') + fill('M0 -92C17 -76 27 -57 32 -36H-32C-27 -57 -17 -76 0 -92Z', red) + fill(circle(0, -8, 15), blue) + fill('M-28 2L-56 50L-24 40ZM28 2L56 50L24 40Z', red) + fill('M-18 46Q0 124 18 46Z', gold);
  add('to-the-moon', 'To the moon', 'إلى القمر', fill(moon + banner + circle(410, 230, 110)) , fill(moon, gold) + fill(circle(162, 210, 24) + circle(210, 330, 34) + circle(140, 330, 13) + circle(246, 150, 14), '#D99620') + fill(circle(410, 230, 110), navy) + fill(circle(350, 180, 5) + circle(468, 200, 5) + circle(362, 282, 4) + circle(458, 290, 6), cream) + group(ship, 'translate(410 236) rotate(28) scale(.82)') + fill(banner, navy) + fill(text('unbounded', 'TO THE MOON', 104, 454, 392, 0), peach));
}
{
  const blob = 'M92 116C170 66 430 66 508 116C552 146 552 256 520 290C556 330 554 446 508 482C430 534 170 534 92 482C46 446 44 330 80 290C48 256 48 146 92 116Z';
  add('hodl-habibi', 'Hold on, habibi', 'اصبر يا حبيبي', fill(blob), fill(blob, blue) + fill(text('bagel', 'HODL', 112, 130, 376, 0), cream) + fill(text('bagel', 'HABIBI', 94, 326, 412, 0), peach) + line('M206 498Q300 520 394 498', cream, 10));
}
{
  const tag = 'M108 92H492A40 40 0 0 1 532 132V468A40 40 0 0 1 492 508H108A40 40 0 0 1 68 468V132A40 40 0 0 1 108 92Z';
  const key = line(circle(190, 296, 48), gold, 30) + line('M242 296H470M412 296V342M462 296V350', gold, 30);
  add('my-keys-my-coins', 'My keys, my coins', 'مفاتيحي، عملاتي', fill(tag), fill(tag, lavender) + key + fill(text('archivo', 'MY KEYS', 112, 122, 376), navy) + fill(text('archivo', 'MY COINS', 112, 396, 376), navy));
}
{
  const body = 'M96 470V330C96 268 128 262 152 262C176 262 178 168 230 168C282 168 270 250 300 250C330 250 322 168 374 168C420 168 418 238 424 268C436 296 456 286 458 250L462 158C464 116 500 104 524 120L556 142C566 150 562 166 548 168L508 172L504 292C502 360 462 378 440 382V470H400V390H176V470Z';
  const base = rect(50, 452, 500, 92, 26);
  add('slow-and-stable', 'Slow and stable', 'ببطء وثبات', fill(body + base), fill(body, '#D99A55') + fill('M176 390H400V410H176Z', '#A86C31') + fill('M160 256C176 246 186 168 230 168C282 168 270 250 300 250C330 250 322 168 374 168C416 168 418 230 424 262Q290 320 160 256Z', red) + line('M168 262Q290 316 420 268', gold, 10) + fill(circle(510, 134, 6), navy) + coin(300, 300, 36, line('M9 -12C-14 -20 -14 2 0 1S12 20 -11 13M0 -23V23', '#fff', 6), blue, '#0C5F96') + fill(base, navy) + fill(text('dela', 'SLOW & STABLE', 78, 478, 444, 0), peach));
}
{
  const left = 'M86 300A214 214 0 0 1 452 150L494 108V262H340L390 212A128 128 0 0 0 172 300Z';
  const right = group(fill(left, peach), 'rotate(180 300 300)');
  add('swap', 'Swap', 'بدّل', fill(circle(300, 300, 214)) + fill(left) + group(fill(left), 'rotate(180 300 300)'), fill(circle(300, 300, 150), cream) + fill(left, blue) + right + line(circle(300, 300, 86), navy, 8) + fill(circle(300, 300, 84), navy) + fill(text('unbounded', 'SWAP', 238, 281, 124, 0), '#fff'));
}
/* Markets */
{
  const stall = rect(96, 232, 408, 300, 14), roof = 'M118 96H482L540 236A40 40 0 0 1 460 240A40 40 0 0 1 380 240A40 40 0 0 1 300 240A40 40 0 0 1 220 240A40 40 0 0 1 140 240A40 40 0 0 1 60 236Z';
  const stripe = (i) => { const a = 118 + i * 60.67, b = 60 + i * 80; return `M${a} 96H${a + 60.67}L${b + 80} 238A40 40 0 0 1 ${b} 238Z`; };
  const candle = (x, y, h, c) => line(`M${x} ${y - 20}V${y + h + 20}`, c, 6) + fill(rect(x - 17, y, 34, h, 5), c);
  add('the-souq-is-open', 'The souq is open', 'السوق مفتوح', fill(stall + roof), fill(stall, navy) + candle(166, 342, 46, red) + candle(222, 312, 62, green) + candle(278, 330, 40, red) + candle(334, 296, 66, green) + candle(390, 312, 34, green) + candle(440, 286, 52, green) + repeat(6, (i) => fill(stripe(i), i % 2 ? cream : blue)) + fill(rect(84, 436, 432, 104, 12), peach) + fill(text('archivo', 'SOUQ IS OPEN', 112, 466, 376, 44), navy));
}
{
  const bowl = 'M70 268H530C530 404 446 484 390 498V528H210V498C154 484 70 404 70 268Z';
  const chart = 'M96 118L176 170L232 138L304 262L372 210L430 150L504 74';
  add('buy-the-dip', 'Buy the dip', 'اشترِ وقت الهبوط', fill(bowl + circle(300, 268, 230, 62)) + line(chart, '#fff', 40) + fill('M96 118L504 74V268H96Z'), fill('M96 118L504 74V268H96Z', cream) + fill(bowl, red) + fill(circle(300, 268, 230, 58), '#B53522') + fill(circle(300, 268, 206, 44), '#E9C98F') + line('M190 274Q300 306 410 268', '#D3A95F', 12) + fill(circle(382, 254, 24, 11), green) + line(chart, navy, 18) + line('M458 72L506 72L506 120', navy, 18) + fill(text('chango', 'BUY THE DIP', 152, 382, 296, 0), cream));
}
{
  const plate = rect(62, 62, 476, 476, 58);
  const bars = [[140, 306, 74, red], [214, 268, 100, green], [288, 226, 96, green], [362, 196, 74, green], [436, 128, 110, green]];
  add('green-day', 'Green day', 'يوم أخضر', fill(plate), fill(plate, '#0E3B2A') + bars.map(([x, y, h, c]) => { const k = c === green ? '#4FD08C' : '#F07A62'; return line(`M${x} ${y - 28}V${y + h + 28}`, k, 9) + fill(rect(x - 25, y, 50, h, 8), k); }).join('') + fill(text('anton', 'GREEN DAY', 176, 432, 248), cream));
}
{
  const glass = 'M190 252H410C410 330 380 352 380 398C380 450 420 462 420 520H180C180 462 220 450 220 398C220 352 190 330 190 252Z';
  const word = rect(56, 408, 488, 88, 44);
  add('chai-and-charts', 'Chai and charts', 'شاي ومخططات', fill(glass + word + 'M180 70H430V270H180Z'), fill('M180 70H430V270H180Z', cream) + line('M206 214L254 168L296 192L346 122L402 92', blue, 14) + line('M206 236H404', lavender, 6) + fill(glass, '#D8ECF4') + fill('M200 288H400C392 336 380 356 380 398C380 446 412 460 418 508H182C188 460 220 446 220 398C220 356 208 336 200 288Z', '#B4481E') + fill('M200 288H400L396 306H204Z', '#D9713A') + line('M224 268Q232 330 244 352', '#fff', 9) + fill('M356 270C356 236 384 226 414 230C412 262 388 276 356 270Z', green) + fill(word, navy) + fill(text('fraunces', 'chai & charts', 92, 426, 416, 0), peach));
}
/* The bank */
{
  const slip = 'M136 62H464V512L437 538L410 512L382 538L355 512L327 538L300 512L273 538L245 512L218 538L190 512L163 538L136 512Z';
  add('paid', 'Paid', 'مدفوع', fill(slip) + fill(rect(80, 262, 440, 146, 18), '', 'transform="rotate(-10 300 335)"'), fill(slip, cream) + fill(text('mono', 'DIRACO PAY', 178, 98, 244, 0), navy) + line('M178 154H422M178 190H340M390 190H422M178 226H318M384 226H422', lavender, 10) + line('M178 446H422M178 474H300', lavender, 10) +
    group(fill(rect(80, 262, 440, 146, 18), green) + line(rect(94, 276, 412, 118, 10), cream, 5) + fill(text('stencil', 'PAID', 122, 298, 212, 74), cream) + line('M376 336L406 366L464 302', cream, 20), 'rotate(-10 300 335)'));
}
{
  const bubble = 'M122 84H478A66 66 0 0 1 544 150V372A66 66 0 0 1 478 438H286L176 534L190 438H122A66 66 0 0 1 56 372V150A66 66 0 0 1 122 84Z';
  add('yalla-pay-me', 'Yalla, pay me', 'يلا ادفع لي', fill(bubble), fill(bubble, peach) + fill(text('dela', 'YALLA,', 112, 132, 300, 0), navy) + fill(text('dela', 'PAY ME', 112, 238, 376, 0), blue) + fill(rect(112, 358, 376, 46, 23), navy) + fill(text('mono', 'diro / l / habibi', 148, 372, 300, 0), cream) );
}
{
  const phone = rect(-96, -186, 192, 372, 36);
  add('tap-paid', 'Tap. Paid.', 'المس. تم الدفع.', group(fill(phone), 'translate(212 300) rotate(-10)') + fill(circle(390, 246, 154)) + fill(rect(270, 402, 270, 110, 26)) + fill(rect(200, 220, 240, 240)),
    fill(circle(390, 246, 154), sky) + line('M330 330q48 -84 0 -168M378 356q74 -110 0 -220M426 382q100 -136 0 -272', '#fff', 20) + group(fill(phone, navy) + fill(rect(-80, -168, 160, 336, 22), cream) + logo(-60, -128, 120) + fill(circle(0, 66, 44), green) + line('M-20 66L-5 82L22 50', '#fff', 12), 'translate(212 300) rotate(-10)') + fill(rect(270, 402, 270, 110, 26), blue) + fill(text('unbounded', 'TAP. PAID.', 296, 438, 218, 0), '#fff'));
}
{
  const sun = poly(...ring(300, 270, 230, 32, 0).map(([x, y], i) => (i % 2 ? [300 + (x - 300) * 0.86, 270 + (y - 270) * 0.86] : [x, y])));
  const ribbon = poly([42, 400], [558, 400], [530, 462], [558, 524], [42, 524], [70, 462]);
  add('salary-day', 'Salary day', 'يوم الراتب', fill(sun + ribbon), fill(sun, gold) + fill(circle(300, 270, 170), '#FFD987') + coin(236, 316, 58, bitcoinless(44, '#fff')) + coin(364, 316, 58, bitcoinless(44, '#fff')) + coin(300, 222, 66, bitcoinless(50, '#fff'), blue, '#0C5F96') + fill(ribbon, navy) + fill(text('bagel', 'SALARY DAY', 104, 430, 392, 0), peach));
}
{
  const door = rect(74, 56, 452, 452, 40), feet = rect(118, 480, 80, 64, 10) + rect(402, 480, 80, 64, 10);
  add('safe-with-me', 'Safe with me', 'بأمان معي', fill(door + feet), fill(feet, navy) + fill(door, '#2B4C66') + fill(rect(102, 84, 396, 396, 24), navy) + fill(ring(300, 250, 134, 12).map(([x, y]) => circle(x, y, 9)).join(''), sky) + fill(circle(300, 250, 110), lavender) + line('M300 154V346M204 250H396M232 182L368 318M368 182L232 318', navy, 14) + fill(circle(300, 250, 42), gold) + fill(circle(300, 244, 11) + 'M292 246H308L313 274H287Z', navy) + fill(text('stencil', 'SAFE WITH ME', 134, 414, 332, 40), peach) + fill(rect(510, 130, 24, 70, 8) + rect(510, 340, 24, 70, 8), navy));
}
{
  const sheet = 'M92 74H508V486H92Z', strip = rect(48, 330, 504, 112, 14);
  add('good-news', 'Good news', 'أخبار سارّة', group(fill(sheet + strip), 'rotate(4 300 300)'), group(fill(sheet, cream) + fill(text('bodoni', 'THE DAILY DIRACO', 122, 104, 356, 0), navy) + line('M122 152H478', navy, 4) + fill(rect(122, 172, 168, 134), sky) + logo(136, 176, 140, '#fff') + line('M314 184H476M314 212H476M314 240H452M314 268H476M314 296H420', lavender, 10) + line('M122 464H478', lavender, 10) + fill(strip, red) + fill(text('anton', 'GOOD NEWS', 162, 352, 276), '#fff'), 'rotate(4 300 300)'));
}
