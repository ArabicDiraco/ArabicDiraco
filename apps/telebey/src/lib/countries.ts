import type { TelebeyPlan } from '$lib/data/telebey';
import { tx } from '$lib/i18n';

/** The country's part of an address: "South Korea" is south-korea. */
export const slugOf = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const THE = /^(United |UAE$|Netherlands$|Philippines$|Maldives$|Bahamas$|Gambia$|Czech Republic$|Dominican Republic$)/;
/** English puts "the" in front of some countries. */
export const withThe = (name: string) => (THE.test(name) ? `the ${name}` : name);

/** A plan with its own list works in those countries only. Without a list, only a global plan counts. */
export const worksIn = (plan: TelebeyPlan, country: string) => (plan.countries?.length ? plan.countries.includes(country) : plan.coverage === 'global');

/** A flag emoji is the country's two letters in disguise. Empty when it is another emoji. */
export function codeOf(flag: string): string {
  const letters = [...flag].map((c) => c.codePointAt(0)! - 0x1f1e6);
  return letters.length === 2 && letters.every((n) => n >= 0 && n < 26) ? String.fromCharCode(...letters.map((n) => n + 97)) : '';
}

/** Parts of the world to choose from, with the countries in each. */
export const PARTS: { name: string; codes: string[] }[] = [
  [tx('Middle East'), 'ae bh eg il iq ir jo kw lb om ps qa sa sy tr ye'],
  [tx('Asia'), 'af am az bd bn bt cn ge hk id in jp kg kh kp kr kz la lk mm mn mo mv my np ph pk sg th tj tl tm tw uz vn'],
  [tx('Europe'), 'ad al at ax ba be bg by ch cy cz de dk ee es fi fo fr gb gg gi gr hr hu ie im is it je li lt lu lv mc md me mk mt nl no pl pt ro rs ru se si sk sm ua va xk'],
  [tx('Americas'), 'ag ai ar aw bb bl bm bo bq br bs bz ca cl co cr cu cw dm do ec fk gd gf gl gp gt gy hn ht jm kn ky lc mf mq ms mx ni pa pe pm pr py sr sv sx tc tt us uy vc ve vg vi'],
  [tx('Africa'), 'ao bf bi bj bw cd cf cg ci cm cv dj dz eh er et ga gh gm gn gq gw ke km lr ls ly ma mg ml mr mu mw mz na ne ng re rw sc sd sh sl sn so ss st sz td tg tn tz ug yt za zm zw'],
  [tx('Oceania'), 'as au ck fj fm gu ki mh mp nc nf nr nu nz pf pg pn pw sb tk to tv vu wf ws']
].map(([name, codes]) => ({ name, codes: codes.split(' ') }));
