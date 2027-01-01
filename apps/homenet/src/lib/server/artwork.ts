import type { Client } from '@libsql/client';

/** HomeNet's own drawings, used until a home, advisor or article has photos of its own. */
export const ART = {
  villa: '/homenet/art/villa-palm.svg',
  house: '/homenet/art/home-ranches.svg',
  apartment: '/homenet/art/tower-marina.svg',
  office: '/homenet/art/tower-office.svg',
  plot: '/homenet/art/villa-glass.svg',
  news: '/homenet/art/tower-downtown.svg',
  person: '/icons/user.png'
} as const;

/** Photos that are certainly not HomeNet's, and what took their place in the examples. */
const REPLACED: Record<string, string> = {
  // Portraits of real people that stood for made-up advisors.
  'images/person1.jpg': 'art/advisor-tariq.svg',
  'images/person2.jpeg': 'art/advisor-layla.svg',
  'images/person4.jpg': 'art/advisor-nadia.svg',
  'images/person6.jpeg': 'art/advisor-omar.svg',
  // Homes with the mark of an American listing service in the photo.
  'images/house5.jpg': 'images/room1.jpg',
  'images/house7.jpg': 'images/apartement.jpg',
  'images/house9.jpg': 'images/decor.jpg'
};

const COLUMNS = [
  ['homenet_agents', 'avatar_url'],
  ['homenet_profiles', 'avatar_url'],
  ['homenet_properties', 'images_json']
];

/** Changes the stored addresses of those photos; does nothing once that is done. */
export async function replaceTemplatePhotos(db: Client): Promise<void> {
  await db.batch(
    COLUMNS.flatMap(([table, column]) =>
      Object.entries(REPLACED).map(([from, to]) => ({
        sql: `UPDATE ${table} SET ${column} = replace(${column}, ?, ?) WHERE ${column} LIKE ?`,
        args: [`/homenet/${from}`, `/homenet/${to}`, `%/homenet/${from}%`]
      }))
    ),
    'write'
  );
}
