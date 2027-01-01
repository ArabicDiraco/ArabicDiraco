/** The tables behind HomeNet and Business. telebeyStore.ts makes them, together with its own. */

export const HOMENET_TABLES = [
  // Where HomeNet works, as far as we know. Admin decides. An empty name is the whole city.
  `CREATE TABLE IF NOT EXISTS telebey_areas (
    id TEXT PRIMARY KEY,
    country TEXT NOT NULL,
    city TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'soon',
    homes_max INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // An address somebody asked for, and what the answer was. See homenet.ts.
  `CREATE TABLE IF NOT EXISTS telebey_homes (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    user_email TEXT NOT NULL DEFAULT '',
    user_name TEXT NOT NULL DEFAULT '',
    business_id TEXT,
    kind TEXT NOT NULL DEFAULT 'apartment',
    country TEXT NOT NULL,
    city TEXT NOT NULL,
    area_id TEXT,
    area TEXT NOT NULL DEFAULT '',
    building TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    place TEXT NOT NULL,
    state TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    held_until TEXT,
    order_id TEXT,
    sim_id TEXT,
    decided_by TEXT NOT NULL DEFAULT 'system',
    decided_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS telebey_homes_user ON telebey_homes (user_id)',
  'CREATE INDEX IF NOT EXISTS telebey_homes_area ON telebey_homes (area_id, state)',
  'CREATE INDEX IF NOT EXISTS telebey_homes_place ON telebey_homes (place)',
  'CREATE INDEX IF NOT EXISTS telebey_homes_sim ON telebey_homes (sim_id)'
];

export const BUSINESS_TABLES = [
  // A company of a customer. Our own company is in telebey_meta, see company.ts. What decides about it is in business.ts.
  `CREATE TABLE IF NOT EXISTS telebey_businesses (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    country TEXT NOT NULL,
    registration TEXT NOT NULL,
    number_key TEXT NOT NULL,
    tax TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    domain TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    max_by_hand INTEGER,
    note TEXT NOT NULL DEFAULT '',
    decided_by TEXT NOT NULL DEFAULT 'system',
    decided_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS telebey_businesses_number ON telebey_businesses (country, number_key)',
  // Who belongs to it. user_id is empty until somebody signs in whose address this is for sure.
  `CREATE TABLE IF NOT EXISTS telebey_business_people (
    business_id TEXT NOT NULL,
    email TEXT NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member',
    added_at TEXT NOT NULL,
    PRIMARY KEY (business_id, email)
  )`,
  'CREATE INDEX IF NOT EXISTS telebey_business_people_user ON telebey_business_people (user_id)',
  'CREATE INDEX IF NOT EXISTS telebey_business_people_email ON telebey_business_people (email)'
];
