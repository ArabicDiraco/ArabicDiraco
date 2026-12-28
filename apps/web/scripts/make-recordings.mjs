/**
 * Writes src/lib/server/listen/recordings.json: the books read aloud and the music on /audio. All of it belongs to
 * everyone (see the licence on its page at the Internet Archive, which also sends the sound to the listener).
 *
 *   node scripts/make-recordings.mjs
 *
 * Titles and lengths come from the Internet Archive. Where a recording has as many parts as the book on this website has
 * chapters, the parts are called like the chapters.
 */
import { readFile, writeFile } from 'node:fs/promises';

const here = new URL('../src/lib/server/', import.meta.url);
const books = JSON.parse(await readFile(new URL('books/library/index.json', here), 'utf8'));

const LIBRIVOX = 'Volunteers of LibriVox';
const chapter = (t) => t.replace(/^(\d+)$/, 'Chapter $1').replace(/^Letters$/, 'The letters');
const inBook = (t) => t.replace(/^Section ?0?(\d+)$/, 'Book $1');

/** `book` is the slug on this website, `name` changes what the Internet Archive calls a part. */
const recordings = [
  { item: 'prophet3_1908_librivox', book: 'the-prophet', performer: 'Adam Santoni' },
  { item: 'arabian_nights_0911_librivox', book: 'the-arabian-nights', performer: LIBRIVOX },
  {
    item: 'kalilawadimna_2608_librivox',
    slug: 'kalila-wa-dimna',
    title: 'Kalila wa Dimna · كليلة ودمنة',
    by: 'Ibn al-Muqaffa',
    performer: LIBRIVOX,
    genre: 'Audiobooks in Arabic',
    about: 'Two jackals at the court of the lion, and what the animals teach a king about friends, power and lies. In Arabic.'
  },
  {
    item: 'almawakib_2612_librivox',
    slug: 'al-mawakib',
    title: 'Al-Mawakib · المواكب',
    by: 'Kahlil Gibran',
    performer: 'Riadamal',
    genre: 'Audiobooks in Arabic',
    about: 'The Processions: a long poem in which an old man of the city and a boy of the forest talk about life. In Arabic.'
  },
  {
    item: 'kitab_adab_dunya_1107_librivox',
    slug: 'adab-al-dunya-wal-din',
    title: 'Adab al-Dunya wal-Din · أدب الدنيا والدين',
    by: 'Al-Mawardi',
    performer: 'Youssef Safiljil',
    genre: 'Audiobooks in Arabic',
    about: 'How to live well, in this world and in religion, by a judge from Basra who died in 1058. In Arabic.',
    name: (_, i) => `الجزء ${i + 1}`
  },
  { item: 'rubaiyat_khayyam_ap_librivox', book: 'the-rubaiyat', performer: 'Algy Pug', name: (t) => t.replace(/ - (\d{4})$/, ', $1').replace('edition', 'Edition') },
  {
    item: 'madmanforerunner_1704_librivox',
    book: 'the-madman',
    also: ['the-forerunner'],
    slug: 'the-madman-and-the-forerunner',
    title: 'The Madman and The Forerunner',
    about: 'Two small books of parables and poems by the writer of The Prophet, one after the other.',
    performer: 'David Wales',
    name: (t) => t.replace('Section', 'Part')
  },
  { item: 'adventuressherlockholmes_v4_1501_librivox', book: 'sherlock-holmes', performer: 'David Clarke' },
  { item: 'pride_prejudice_krs_librivox', book: 'pride-and-prejudice', performer: 'Karen Savage' },
  { item: 'treasure_island_1307_librivox', book: 'treasure-island', performer: 'Mark F. Smith' },
  { item: 'around_the_world_in_eighty_days_0908_librivox', book: 'around-the-world-in-eighty-days', performer: LIBRIVOX },
  { item: 'alices_adventures_1003', book: 'alice-in-wonderland', performer: 'Kara Shallenberg' },
  { item: 'timemachine_sjm_librivox', book: 'the-time-machine', performer: 'Mark Nelson' },
  { item: 'frankenstein_1107_librivox', book: 'frankenstein', performer: 'Caden Vaughn Clegg', name: chapter },
  { item: 'meditations_0708_librivox', book: 'meditations', performer: LIBRIVOX, name: inBook },
  {
    item: 'enchiridion_2006_librivox',
    book: 'epictetus',
    slug: 'the-enchiridion',
    title: 'The Enchiridion',
    about: 'A small handbook of a teacher who was born a slave: worry about what is in your power, and let go of the rest.',
    performer: 'John Pederson'
  },
  { item: 'prince_pa_librivox', book: 'the-prince', performer: 'Paul Adams', name: (t) => t.replace(/^The Prince - /, '').replace(/^Ch\. (\d+)$/, 'Chapter $1').replace(/^Ch\./, 'Chapters').replace('Front matter', 'About the writer') },
  { item: 'franklin_autobio_gg_librivox', book: 'benjamin-franklin', performer: 'Gary Gilberd' },
  { item: 'art_of_money_getting_librivox', book: 'the-art-of-money-getting', performer: 'Jill Preston' },
  { item: 'economic_consequences_ofthe_peace_gm_librivox', book: 'economic-consequences-of-the-peace', performer: 'Graham McMillan', name: (t) => t.replace(/^(Chapter \d\w?) /, '$1: ').replace('Chapter 7:', 'Chapter 7A:') },
  {
    item: 'theory_leisureclass_0911_librivox',
    book: 'theory-of-the-leisure-class',
    performer: LIBRIVOX,
    // Three titles are cut off there, and one chapter has the wrong number.
    name: (t, i) => (t === 'Chapter IV - Conspicuous' ? `Chapter IV: Conspicuous Consumption, Part ${['One', 'Two', 'Three'][i - 6]}` : t.replace(/^ChapterVII\b/, 'Chapter VIII').replace(' - ', ': '))
  },
  {
    item: 'The_Open_Goldberg_Variations-11823',
    slug: 'goldberg-variations',
    title: 'Goldberg Variations',
    by: 'Johann Sebastian Bach',
    performer: 'Kimiko Ishizaka, piano',
    genre: 'Classical music',
    about: 'One quiet aria and thirty variations on it. Listeners paid for this recording together, so that everyone may have it.',
    name: (_, i) => (i === 0 ? 'Aria' : i === 31 ? 'Aria da capo' : `Variation ${i}`)
  },
  {
    item: 'bach-well-tempered-clavier-book-1',
    slug: 'the-well-tempered-clavier',
    title: 'The Well-Tempered Clavier, Book 1',
    by: 'Johann Sebastian Bach',
    performer: 'Kimiko Ishizaka, piano',
    genre: 'Classical music',
    about: 'A prelude and a fugue in every key there is, 48 pieces together. Made free for everyone by the player and her listeners.'
  },
  {
    item: 'musopen-chopin',
    slug: 'chopin-nocturnes',
    title: 'Nocturnes',
    by: 'Frédéric Chopin',
    performer: 'Recorded for Musopen',
    genre: 'Classical music',
    about: 'Night music for piano. Musopen had all of Chopin recorded and gave the recordings to everyone.',
    files: {
      'NocturneOp.9No.1InBFlatMinor.mp3': 'Op. 9 No. 1 in B flat minor',
      'Nocturne Op. 9 no. 2 in E flat major.mp3': 'Op. 9 No. 2 in E flat major',
      'NocturneOp.9No.3.mp3': 'Op. 9 No. 3 in B major',
      'Nocturne Op. 15 no. 1 In F major.mp3': 'Op. 15 No. 1 in F major',
      'Nocturne Op. 27 no. 1 in C sharp minor.mp3': 'Op. 27 No. 1 in C sharp minor',
      'NocturneOp27No2.mp3': 'Op. 27 No. 2 in D flat major',
      'Nocturne Op. 32 no. 1 in B major.mp3': 'Op. 32 No. 1 in B major',
      'Nocturne Op. 32 no. 2 in A flat major.mp3': 'Op. 32 No. 2 in A flat major',
      'Nocturne Op. 48 no. 1 in C minor.mp3': 'Op. 48 No. 1 in C minor',
      'Nocturne Op. 48 no. 2 in F sharp minor.mp3': 'Op. 48 No. 2 in F sharp minor',
      'Nocturne Op. 55 no. 1 in F minor.mp3': 'Op. 55 No. 1 in F minor',
      'Nocturne Op. 55 no. 2 in E flat major.mp3': 'Op. 55 No. 2 in E flat major',
      'Nocturne Op. 62 no. 2 in E major.mp3': 'Op. 62 No. 2 in E major',
      'NocturneOp.72No.1InEMinor.mp3': 'Op. 72 No. 1 in E minor',
      'Nocturne B. 108 in C minor.mp3': 'In C minor, B. 108'
    }
  }
];

/** "12:45", "1:02:03" or "299.54". */
const seconds = (length) => Math.round(String(length).split(':').reduce((sum, n) => sum * 60 + Number(n), 0));

const tidy = (title) =>
  title
    .replace(/^\d+(?:\/\d+)?\s*(?:[-–:.]\s*|\s+(?=\S))/, '')
    .replace(/\bChapters? 0?(\d+) ?- ?0?(\d+)\b/, 'Chapters $1–$2')
    .replace(/\b(Chapter|Section|Part) 0(\d)\b/, '$1 $2')
    .replace(/(^|\s)'(.+?)'(?=\s|$)/g, '$1“$2”')
    .replace(/'/g, '’')
    .trim();

async function partsOf(r) {
  const res = await fetch(`https://archive.org/metadata/${r.item}`);
  if (!res.ok) throw new Error(`${r.item}: ${res.status}`);
  const { files, metadata } = await res.json();
  if (!/publicdomain|zero/.test(metadata.licenseurl ?? '')) throw new Error(`${r.item} is not free for everyone: ${metadata.licenseurl}`);

  // Speech is as clear in the small files, and they cost a listener on a phone half the data.
  const sound = ['64Kbps MP3', 'VBR MP3'].map((format) => files.filter((f) => f.format === format)).find((f) => f.length) ?? [];
  const chosen = r.files ? Object.keys(r.files).map((name) => sound.find((f) => f.name === name)) : sound.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  if (!chosen.length || chosen.some((f) => !f)) throw new Error(`${r.item}: a file is missing`);

  const chapters = books.find((b) => b.slug === r.book)?.chapters;
  return chosen.map((f, i) => {
    const own = tidy(f.title ?? f.name.replace(/\.mp3$/, ''));
    const title = r.files?.[f.name] ?? (chapters?.length === chosen.length ? chapters[i].title : r.name ? tidy(r.name(own, i)) : own);
    const long = seconds(f.length);
    if (!title || !(long > 0)) throw new Error(`${r.item}: ${f.name} has no title or length`);
    return [title, long, f.name];
  });
}

const list = [];
for (const r of recordings) {
  const book = books.find((b) => b.slug === r.book);
  if (r.book && !book) throw new Error(`No book ${r.book}`);
  list.push({
    slug: r.slug ?? r.book,
    title: r.title ?? book.title,
    by: r.by ?? book.author,
    performer: r.performer,
    about: r.about ?? book.about,
    genre: r.genre ?? 'Audiobooks',
    item: r.item,
    books: r.book ? [r.book, ...(r.also ?? [])] : undefined,
    parts: await partsOf(r)
  });
}

const rows = list.map(({ parts, ...rest }) => {
  const head = JSON.stringify(rest).slice(0, -1);
  return `  ${head},"parts":[\n${parts.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]}`;
});
await writeFile(new URL('listen/recordings.json', here), `[\n${rows.join(',\n')}\n]\n`);
console.log(`${list.length} recordings, ${list.reduce((n, r) => n + r.parts.length, 0)} parts`);
