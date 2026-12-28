/**
 * News channels that broadcast on YouTube all day and let other websites show it. The picture comes from YouTube, and
 * only after someone presses play.
 */
export interface Channel {
  slug: string;
  name: string;
  /** Its name in Arabic, for the search. */
  also?: string;
  about: string;
  language: 'Arabic' | 'English';
  /** Its number at YouTube. */
  youtube: string;
}

export interface Video {
  id: string;
  title: string;
  published: string;
}

export const channels: Channel[] = [
  { slug: 'al-arabiya', name: 'Al Arabiya', also: 'العربية', about: 'News from the Arab world and beyond.', language: 'Arabic', youtube: 'UCahpxixMCwoANAftn6IxkTg' },
  { slug: 'sky-news-arabia', name: 'Sky News Arabia', also: 'سكاي نيوز عربية', about: 'News from Abu Dhabi.', language: 'Arabic', youtube: 'UCIJXOvggjKtCagMfxvcCzAA' },
  { slug: 'asharq-news', name: 'Asharq News', also: 'الشرق للأخبار', about: 'News, business and markets.', language: 'Arabic', youtube: 'UCRJUVYt9gjg8MnlGacySUdg' },
  { slug: 'cnbc-arabia', name: 'CNBC Arabia', also: 'سي إن بي سي عربية', about: 'Markets, companies and money.', language: 'Arabic', youtube: 'UCsHdPPJXT-yKVTLGkn3DSvQ' },
  { slug: 'france-24-arabic', name: 'France 24 Arabic', also: 'فرانس 24', about: 'World news from Paris.', language: 'Arabic', youtube: 'UCdTyuXgmJkG_O8_75eqej-w' },
  { slug: 'dw-arabic', name: 'DW Arabic', also: 'دي دبليو عربية', about: 'News and talk from Germany.', language: 'Arabic', youtube: 'UC30ditU5JI16o5NbFsHde_Q' },
  { slug: 'al-jazeera-english', name: 'Al Jazeera English', also: 'الجزيرة الإنجليزية', about: 'World news from Doha.', language: 'English', youtube: 'UCNye-wNBqNL5ZzHSJj3l8Bg' },
  { slug: 'bloomberg-television', name: 'Bloomberg Television', about: 'Markets, companies and money.', language: 'English', youtube: 'UCIALMKvObZNtJ6AmdCLP7Lg' },
  { slug: 'trt-world', name: 'TRT World', also: 'تي آر تي', about: 'World news from Istanbul.', language: 'English', youtube: 'UC7fWeaHhqgM4Ry-RMpM2YYw' },
  { slug: 'france-24', name: 'France 24', about: 'World news from Paris.', language: 'English', youtube: 'UCQfwfsi5VrQ8yKZ-UWmAEFg' },
  { slug: 'dw-news', name: 'DW News', about: 'World news from Germany.', language: 'English', youtube: 'UCknLrEdhRCp1aegoMqRaCZg' },
  { slug: 'euronews', name: 'Euronews', about: 'News from Europe.', language: 'English', youtube: 'UCSrZ3UV4jOidv8ppoVuvW9Q' }
];

export const channelHref = (c: Pick<Channel, 'slug'>) => `/tv/${c.slug}`;

/** YouTube's player that sets no cookies until something plays. */
const PLAYER = 'https://www.youtube-nocookie.com/embed';

export const livePlayer = (c: Channel) => `${PLAYER}/live_stream?channel=${c.youtube}&autoplay=1&playsinline=1`;
export const videoPlayer = (v: Pick<Video, 'id'>) => `${PLAYER}/${v.id}?autoplay=1&playsinline=1&rel=0`;

/** The same on YouTube itself, for when the player doesn't work here. */
export const liveOnYouTube = (c: Channel) => `https://www.youtube.com/channel/${c.youtube}/live`;
export const videoOnYouTube = (v: Pick<Video, 'id'>) => `https://www.youtube.com/watch?v=${v.id}`;

export const videoPicture = (v: Pick<Video, 'id'>) => `/pictures/video/${v.id}.jpg`;
