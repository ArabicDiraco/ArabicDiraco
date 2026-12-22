/**
 * Real figures for Dubai apartments. Made by script from two open sources; do not change the numbers by hand.
 *
 * - AREAS, CITY, BEDS: Taza (https://taza.ae), dubai-net-rental-yields, CC BY 4.0. Counted by Taza from the open
 *   records of the Dubai Land Department (registered sales, Ejari contracts, service charges). Arabic area names added.
 * - PRICE_INDEX: Residential Property Price Index, base 2024 = 100, by the Dubai Data and Statistics Establishment and
 *   the Dubai Land Department, under the Dubai Open Data Licence (https://data.dubai). Taken from
 *   https://github.com/taza-ae/dubai-official-indices.
 *
 * None of them reviewed or endorsed HomeNet. See THIRD-PARTY.md.
 */

export interface MarketFigures {
  /** AED per square foot. */
  price: number;
  /** AED per square foot a year. */
  rent: number;
  /** Percent a year, before and after the service charge. */
  gross: number;
  net: number;
  /** How many registered sales and rental contracts the figures stand on. */
  sales: number;
  contracts: number;
}

export interface MarketArea extends MarketFigures {
  en: string;
  ar: string;
  /** Service charge, AED per square foot a year. */
  charge: number;
}

export const PERIOD = { from: '2025-12-01', to: '2026-11-30' };

export const CITY: MarketFigures = { price: 1623, rent: 108.7, gross: 7.05, net: 5.85, sales: 15327, contracts: 59819 };

/** `beds: 0` is a studio. */
export const BEDS: (MarketFigures & { beds: number })[] = [
  { beds: 0, price: 1517, rent: 115.4, gross: 7.84, net: 6.63, sales: 3947, contracts: 18816 },
  { beds: 1, price: 1556, rent: 103.1, gross: 6.96, net: 5.71, sales: 6862, contracts: 27675 },
  { beds: 2, price: 1839, rent: 108.6, gross: 6.21, net: 5.12, sales: 3797, contracts: 11563 },
  { beds: 3, price: 2386, rent: 125.8, gross: 5.52, net: 4.65, sales: 703, contracts: 1715 }
];

export const AREAS: MarketArea[] = [
  { en: 'Dubai Silicon Oasis', ar: 'واحة دبي للسيليكون', price: 948, rent: 79.9, gross: 8.48, net: 7.01, sales: 652, contracts: 2165, charge: 13.79 },
  { en: 'Dubai Studio City', ar: 'مدينة دبي للاستديوهات', price: 1411, rent: 116.3, gross: 8.25, net: 6.96, sales: 306, contracts: 930, charge: 18.1 },
  { en: 'Production City', ar: 'مدينة دبي للإنتاج', price: 1025, rent: 85.3, gross: 8.46, net: 6.83, sales: 693, contracts: 2383, charge: 16.2 },
  { en: 'Dubailand Residence Complex', ar: 'مجمع دبي لاند السكني', price: 868, rent: 72.3, gross: 8.41, net: 6.77, sales: 420, contracts: 1257, charge: 13.89 },
  { en: 'Dubai Sports City', ar: 'مدينة دبي الرياضية', price: 1009, rent: 82.6, gross: 8.34, net: 6.75, sales: 646, contracts: 2551, charge: 15.66 },
  { en: 'International City 3', ar: 'المدينة العالمية 3', price: 918, rent: 75, gross: 8.23, net: 6.68, sales: 86, contracts: 207, charge: 13.7 },
  { en: 'Jumeirah Village Triangle', ar: 'مثلث قرية جميرا', price: 1262, rent: 101, gross: 8.01, net: 6.6, sales: 228, contracts: 774, charge: 18.55 },
  { en: 'International City', ar: 'المدينة العالمية', price: 723, rent: 60.1, gross: 8.31, net: 6.58, sales: 93, contracts: 235, charge: 12.22 },
  { en: 'Arjan', ar: 'أرجان', price: 1416, rent: 109.5, gross: 7.75, net: 6.58, sales: 901, contracts: 3663, charge: 16.01 },
  { en: 'Liwan', ar: 'ليوان', price: 1047, rent: 82.9, gross: 7.99, net: 6.49, sales: 261, contracts: 527, charge: 12.94 },
  { en: 'Al Furjan', ar: 'الفرجان', price: 1379, rent: 102.4, gross: 7.46, net: 6.38, sales: 330, contracts: 1416, charge: 14.11 },
  { en: 'Jumeirah Village Circle', ar: 'دائرة قرية جميرا', price: 1372, rent: 100.7, gross: 7.43, net: 6.15, sales: 2599, contracts: 9433, charge: 16.72 },
  { en: 'Meydan One', ar: 'ميدان ون', price: 1953, rent: 136.6, gross: 7.04, net: 6.04, sales: 506, contracts: 3016, charge: 19.83 },
  { en: 'Majan', ar: 'مجان', price: 1110, rent: 80.5, gross: 7.32, net: 5.97, sales: 197, contracts: 374, charge: 15.01 },
  { en: 'Dubai South Residential District', ar: 'الحي السكني في دبي الجنوب', price: 1114, rent: 83.5, gross: 7.47, net: 5.96, sales: 260, contracts: 1029, charge: 17.7 },
  { en: 'Town Square', ar: 'تاون سكوير', price: 1344, rent: 95.9, gross: 7.13, net: 5.9, sales: 511, contracts: 1338, charge: 15.99 },
  { en: 'DAMAC Hills', ar: 'داماك هيلز', price: 1371, rent: 101.5, gross: 7.44, net: 5.85, sales: 256, contracts: 1020, charge: 16.62 },
  { en: 'Jumeirah Lakes Towers', ar: 'أبراج بحيرات الجميرا', price: 1546, rent: 106.5, gross: 6.9, net: 5.8, sales: 530, contracts: 2923, charge: 16.42 },
  { en: 'Dubai Healthcare City 2', ar: 'مدينة دبي الطبية 2', price: 1656, rent: 110.4, gross: 6.74, net: 5.63, sales: 137, contracts: 785, charge: 17.69 },
  { en: 'Sobha Hartland', ar: 'شوبا هارتلاند', price: 2084, rent: 131, gross: 6.27, net: 5.47, sales: 442, contracts: 1729, charge: 16.98 },
  { en: 'Business Bay', ar: 'الخليج التجاري', price: 1994, rent: 128.2, gross: 6.49, net: 5.37, sales: 1322, contracts: 6360, charge: 19.45 },
  { en: 'Dubai Hills Estate', ar: 'دبي هيلز إستيت', price: 2352, rent: 142.3, gross: 6.06, net: 5.16, sales: 419, contracts: 1859, charge: 21.04 },
  { en: 'Dubai Marina', ar: 'مرسى دبي', price: 1933, rent: 110.9, gross: 5.84, net: 4.92, sales: 783, contracts: 3817, charge: 16.28 },
  { en: 'Dubai Creek Harbour', ar: 'مرسى خور دبي', price: 2362, rent: 127.3, gross: 5.4, net: 4.61, sales: 530, contracts: 1892, charge: 19.57 },
  { en: 'Downtown Dubai', ar: 'وسط مدينة دبي', price: 2667, rent: 138.1, gross: 5.29, net: 4.54, sales: 661, contracts: 2932, charge: 19.45 },
  { en: 'Palm Jumeirah', ar: 'نخلة جميرا', price: 2318, rent: 113.8, gross: 4.96, net: 3.92, sales: 203, contracts: 683, charge: 22.84 }
];

/** All homes, by quarter. */
export const PRICE_INDEX: { quarter: string; value: number }[] = [
  { quarter: '2020Q1', value: 67.63 },
  { quarter: '2020Q2', value: 66.97 },
  { quarter: '2020Q3', value: 64.43 },
  { quarter: '2020Q4', value: 65.15 },
  { quarter: '2021Q1', value: 66.3 },
  { quarter: '2021Q2', value: 67.64 },
  { quarter: '2021Q3', value: 73.52 },
  { quarter: '2021Q4', value: 75.45 },
  { quarter: '2022Q1', value: 77.0 },
  { quarter: '2022Q2', value: 78.82 },
  { quarter: '2022Q3', value: 81.98 },
  { quarter: '2022Q4', value: 84.71 },
  { quarter: '2023Q1', value: 88.06 },
  { quarter: '2023Q2', value: 90.35 },
  { quarter: '2023Q3', value: 93.16 },
  { quarter: '2023Q4', value: 93.27 },
  { quarter: '2024Q1', value: 97.52 },
  { quarter: '2024Q2', value: 98.07 },
  { quarter: '2024Q3', value: 101.36 },
  { quarter: '2024Q4', value: 103.05 },
  { quarter: '2025Q1', value: 105.91 },
  { quarter: '2025Q2', value: 107.39 },
  { quarter: '2025Q3', value: 108.12 },
  { quarter: '2025Q4', value: 110.51 },
  { quarter: '2026Q1', value: 112.96 },
  { quarter: '2026Q2', value: 109.5 }
];

export const SOURCES = {
  figures: 'https://github.com/taza-ae/dubai-net-rental-yields',
  publisher: 'https://taza.ae',
  index: 'https://github.com/taza-ae/dubai-official-indices',
  records: 'https://data.dubai'
};

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function findArea(name: string): MarketArea | null {
  const wanted = plain(name);
  return (wanted && AREAS.find((a) => plain(a.en) === wanted || plain(a.ar) === wanted)) || null;
}
