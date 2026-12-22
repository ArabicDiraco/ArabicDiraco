/**
 * The sky above the Dubai banner, from the real time and date in Dubai.
 * Returns CSS variables that `assets/hero-dubai.svg` reads.
 */

const RAD = Math.PI / 180;
const LATITUDE = 25.2;
const LONGITUDE = 55.27;
/** Dubai is UTC+4 all year. */
const UTC_OFFSET = 4;

type Rgb = [number, number, number];
/** Sun height in degrees, colour at the top of the sky, colour at the horizon. */
type SkyStop = [number, Rgb, Rgb];

const NIGHT: SkyStop = [-13, [6, 22, 52], [22, 62, 110]];
const DAY: SkyStop = [24, [255, 255, 255], [226, 242, 251]];
const MORNING: SkyStop[] = [
  NIGHT,
  [-5, [44, 66, 124], [222, 146, 130]],
  [1, [150, 190, 230], [255, 200, 145]],
  [10, [214, 233, 248], [255, 234, 210]],
  DAY
];
const EVENING: SkyStop[] = [
  NIGHT,
  [-5, [42, 44, 104], [205, 98, 118]],
  [1, [124, 122, 190], [255, 152, 88]],
  [10, [208, 222, 243], [255, 216, 168]],
  DAY
];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const rgb = (a: Rgb, b: Rgb, part: number) =>
  `rgb(${a.map((value, i) => Math.round(mix(value, b[i], part))).join(' ')})`;

function skyColours(stops: SkyStop[], height: number) {
  const next = stops.findIndex(([h]) => h > height);
  const to = stops[next === -1 ? stops.length - 1 : next];
  const from = stops[next === -1 ? stops.length - 1 : Math.max(0, next - 1)];
  const part = to === from ? 0 : clamp((height - from[0]) / (to[0] - from[0]));
  return [rgb(from[1], to[1], part), rgb(from[2], to[2], part)];
}

/** Left to right across the drawing; `part` runs from 0 (rise) to 1 (set). */
function arc(part: number) {
  const x = Math.round(mix(40, 3000, part));
  const y = Math.round(900 - 750 * Math.sin(Math.PI * clamp(part)) ** 0.6);
  return [`${x}px`, `${y}px`];
}

/** The date on the clock in Dubai, as a day of the year and hours since midnight. */
function dubaiClock(now: Date) {
  const local = new Date(now.getTime() + UTC_OFFSET * 3_600_000);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return {
    day: (midnight - Date.UTC(local.getUTCFullYear(), 0, 0)) / 86_400_000,
    hour: (local.getTime() - midnight) / 3_600_000
  };
}

export function sunTimes(day: number) {
  const angle = ((360 / 365) * (day - 81)) * RAD;
  const equationOfTime = 9.87 * Math.sin(2 * angle) - 7.53 * Math.cos(angle) - 1.5 * Math.sin(angle);
  const noon = 12 + UTC_OFFSET - LONGITUDE / 15 - equationOfTime / 60;
  const declination = -23.44 * RAD * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const lat = LATITUDE * RAD;
  // -0.833°: the sun counts as risen when its upper edge shows.
  const half =
    Math.acos(
      (Math.sin(-0.833 * RAD) - Math.sin(lat) * Math.sin(declination)) /
        (Math.cos(lat) * Math.cos(declination))
    ) /
    RAD /
    15;
  return { noon, declination, sunrise: noon - half, sunset: noon + half };
}

/** `clock` ("21:30") shows another time of today, to preview the banner. */
export function dubaiSky(now: Date, clock?: string | null): string {
  const today = dubaiClock(now);
  const asked = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(clock ?? '');
  const hour = asked ? Number(asked[1]) + Number(asked[2]) / 60 : today.hour;
  const { noon, declination, sunrise, sunset } = sunTimes(today.day);

  const lat = LATITUDE * RAD;
  const height =
    Math.asin(
      Math.sin(lat) * Math.sin(declination) +
        Math.cos(lat) * Math.cos(declination) * Math.cos((hour - noon) * 15 * RAD)
    ) / RAD;
  const [top, bottom] = skyColours(hour < noon ? MORNING : EVENING, height);

  const isDay = hour >= sunrise && hour <= sunset;
  const [sunX, sunY] = arc((hour - sunrise) / (sunset - sunrise));
  const [moonX, moonY] = arc(((hour - sunset + 24) % 24) / (24 - (sunset - sunrise)));
  const night = clamp((2 - height) / 14);

  return Object.entries({
    '--sky-top': top,
    '--sky-bottom': bottom,
    '--sun-x': sunX,
    '--sun-y': sunY,
    '--sun-on': isDay ? 1 : 0,
    '--sun': rgb([255, 98, 40], [255, 148, 0], clamp(height / 18)),
    '--moon-x': moonX,
    '--moon-y': moonY,
    '--moon-on': isDay ? 0 : 1,
    '--stars': clamp((-4 - height) / 8).toFixed(2),
    '--lamps': clamp((3 - height) / 6).toFixed(2),
    '--shade': `${Math.round(night * 56)}%`,
    '--shade-far': `${Math.round(night * 74)}%`
  })
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
}
