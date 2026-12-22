/**
 * Pictures of the iPhone app for /app. `apps/ios/screenshots.sh` puts the real ones in `real/`;
 * a screen that has none yet uses its drawing from `preview/`.
 */
export const APP_SCREENS = ['news', 'markets', 'stock', 'more', 'story', 'coin', 'stickers', 'pay'] as const;
export type AppScreen = (typeof APP_SCREENS)[number];

const real = import.meta.glob<string>('./real/*.jpg', { eager: true, query: '?url', import: 'default' });
const drawn = import.meta.glob<string>('./preview/*.webp', { eager: true, query: '?url', import: 'default' });

export const isReal = (screen: AppScreen) => `./real/${screen}.jpg` in real;
export const screenUrl = (screen: AppScreen) => real[`./real/${screen}.jpg`] ?? drawn[`./preview/${screen}.webp`];
export const allReal = APP_SCREENS.every(isReal);
