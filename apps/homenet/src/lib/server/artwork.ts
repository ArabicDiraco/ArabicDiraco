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

/** Portraits of real people that stood for made-up advisors, and the drawing that took their place. */
const REPLACED: Record<string, string> = {
  'homenet/images/person1.jpg': 'advisor-tariq',
  'homenet/images/person2.jpeg': 'advisor-layla',
  'homenet/images/person4.jpg': 'advisor-nadia',
  'homenet/images/person6.jpeg': 'advisor-omar'
};

const COLUMNS = [
  ['homenet_agents', 'avatar_url'],
  ['homenet_profiles', 'avatar_url']
];

/** Points stored addresses to the drawings; does nothing once that is done. */
export async function replaceTemplatePhotos(db: Client): Promise<void> {
  for (const [table, column] of COLUMNS) {
    const old = await db.execute(
      `SELECT 1 FROM ${table} WHERE ${column} LIKE '%/homenet/images/person%' LIMIT 1`
    );
    if (!old.rows.length) continue;
    for (const [from, to] of Object.entries(REPLACED)) {
      await db.execute({
        sql: `UPDATE ${table} SET ${column} = replace(${column}, ?, ?)`,
        args: [`/${from}`, `/homenet/art/${to}.svg`]
      });
    }
  }
}
