import { randomUUID } from 'node:crypto';
import type { InValue, Row } from '@libsql/client';
import { saveWholeFile, type CloudFile } from './cloudFiles';
import { all, flag, now, run } from './cloudTables';

export interface CatalogMetric {
  name: string;
  value: string;
}

export interface DatasetColumn {
  column: string;
  type: string;
  description: string;
}

export interface CloudAiModel {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  published: boolean;
  summary: string;
  task: string;
  framework: string;
  baseModel: string;
  version: string;
  stage: string;
  license: string;
  sizeBytes: number;
  downloads: number;
  tags: string[];
  metrics: CatalogMetric[];
  installCommand: string;
  downloadUrl: string;
  modelCard: string;
  ownerId: string;
  cloudFileHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudDataset {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  published: boolean;
  summary: string;
  source: string;
  format: string;
  version: string;
  license: string;
  rowCount: number;
  columnCount: number;
  sizeBytes: number;
  downloads: number;
  tags: string[];
  schemaColumns: DatasetColumn[];
  sampleData: string;
  downloadUrl: string;
  datasetCard: string;
  ownerId: string;
  cloudFileHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogActor {
  id: string;
  email: string;
  displayName: string;
  role?: string;
}

const MODEL_FRAMEWORKS = new Set(['ollama', 'pytorch', 'tensorflow', 'sklearn', 'xgboost', 'onnx', 'other']);
const MODEL_TASKS = new Set(['text-generation', 'data-analysis', 'classification', 'regression', 'vision', 'anomaly-detection', 'forecasting', 'other']);
const MODEL_STAGES = new Set(['development', 'staging', 'production', 'archived']);
const DATASET_SOURCES = new Set(['cameras', 'sensors', 'logs', 'business', 'other']);
const DATASET_FORMATS = new Set(['csv', 'parquet', 'jsonl', 'json', 'images', 'other']);

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function slugify(input: string): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return s || `item-${randomUUID().slice(0, 8)}`;
}

function safeUrl(url: string | undefined): string {
  const v = (url ?? '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  return '';
}

function toModel(r: Row): CloudAiModel {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    publisher: String(r.publisher ?? 'CA7'),
    published: flag(r.published),
    summary: String(r.summary ?? ''),
    task: String(r.task ?? 'other'),
    framework: String(r.framework ?? 'other'),
    baseModel: String(r.base_model ?? ''),
    version: String(r.version ?? 'v1.0'),
    stage: String(r.stage ?? 'production'),
    license: String(r.license ?? 'Apache-2.0'),
    sizeBytes: Number(r.size_bytes ?? 0),
    downloads: Number(r.downloads ?? 0),
    tags: parseJson<string[]>(r.tags_json, []),
    metrics: parseJson<CatalogMetric[]>(r.metrics_json, []),
    installCommand: String(r.install_command ?? ''),
    downloadUrl: String(r.download_url ?? ''),
    modelCard: String(r.model_card ?? ''),
    ownerId: String(r.owner_id ?? 'system'),
    cloudFileHash: String(r.cloud_file_hash ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

function toDataset(r: Row): CloudDataset {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    publisher: String(r.publisher ?? 'CA7'),
    published: flag(r.published),
    summary: String(r.summary ?? ''),
    source: String(r.source ?? 'other'),
    format: String(r.format ?? 'csv'),
    version: String(r.version ?? 'v1.0'),
    license: String(r.license ?? 'CC-BY-4.0'),
    rowCount: Number(r.row_count ?? 0),
    columnCount: Number(r.column_count ?? 0),
    sizeBytes: Number(r.size_bytes ?? 0),
    downloads: Number(r.downloads ?? 0),
    tags: parseJson<string[]>(r.tags_json, []),
    schemaColumns: parseJson<DatasetColumn[]>(r.schema_columns_json, []),
    sampleData: String(r.sample_data ?? ''),
    downloadUrl: String(r.download_url ?? ''),
    datasetCard: String(r.dataset_card ?? ''),
    ownerId: String(r.owner_id ?? 'system'),
    cloudFileHash: String(r.cloud_file_hash ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

// ─── Official Phylena Catalog Seed (from Platform.phylena/src/utilities/seedCatalog.ts) ───

const SENSOR_CSV = [
  'timestamp,device_id,temperature_c,humidity_pct',
  '2026-04-01T08:00:00Z,sensor-wh-01,21.4,48.2',
  '2026-04-01T08:05:00Z,sensor-wh-01,21.6,47.9',
  '2026-04-01T08:10:00Z,sensor-wh-02,18.9,52.4',
  '2026-04-01T08:15:00Z,sensor-wh-02,19.1,51.8',
  '2026-04-01T08:20:00Z,sensor-cold-03,4.2,61.0',
  '2026-04-01T08:25:00Z,sensor-cold-03,4.4,60.5',
  '2026-04-01T08:30:00Z,sensor-wh-01,22.0,47.1',
  '2026-04-01T08:35:00Z,sensor-wh-04,23.8,44.6'
].join('\n');

const CAMERA_JSONL = [
  '{"timestamp":"2026-04-01T08:01:12Z","camera_id":"cam-dock-01","event_type":"vehicle","confidence":0.94}',
  '{"timestamp":"2026-04-01T08:02:44Z","camera_id":"cam-gate-02","event_type":"person","confidence":0.91}',
  '{"timestamp":"2026-04-01T08:04:09Z","camera_id":"cam-aisle-04","event_type":"motion","confidence":0.86}',
  '{"timestamp":"2026-04-01T08:06:33Z","camera_id":"cam-dock-01","event_type":"person","confidence":0.96}',
  '{"timestamp":"2026-04-01T08:09:18Z","camera_id":"cam-yard-03","event_type":"vehicle","confidence":0.92}',
  '{"timestamp":"2026-04-01T08:12:51Z","camera_id":"cam-gate-02","event_type":"motion","confidence":0.83}'
].join('\n');

const ROBOTICS_5G_CSV = [
  'timestamp,robot_id,network_mode,signal_dbm,latency_ms,battery_pct,task_state',
  '2026-04-01T09:00:00Z,rover-dxb-01,5G-SA,-74,11.4,92,navigating',
  '2026-04-01T09:00:10Z,rover-dxb-01,5G-SA,-73,10.8,92,navigating',
  '2026-04-01T09:00:20Z,arm-lab-02,5G-SA,-68,9.2,100,approved_step',
  '2026-04-01T09:00:30Z,drone-port-03,5G-NSA,-81,16.5,78,inspection',
  '2026-04-01T09:00:40Z,rover-dxb-01,5G-SA,-75,11.9,91,docked',
  '2026-04-01T09:00:50Z,arm-lab-02,5G-SA,-69,9.5,100,completed'
].join('\n');

let seeded: Promise<void> | null = null;

export async function ensureCloudCatalogSeeded(): Promise<void> {
  await (seeded ??= seedIfEmpty().catch((err) => {
    seeded = null;
    throw err;
  }));
}

async function seedIfEmpty(): Promise<void> {
  const at = now();

  const [mCount] = await all('SELECT COUNT(*) AS n FROM telebey_cloud_ai_models');
  if (Number(mCount?.n ?? 0) === 0) {
    const models = [
      {
        slug: 'ca7',
        name: 'CA7',
        publisher: 'CA7',
        summary:
          'The CA7 data model: Qwen2.5 with a data-analyst system prompt, tuned to stay factual with tables, sensor readings, logs and camera events.',
        task: 'data-analysis',
        framework: 'ollama',
        baseModel: 'qwen2.5:7b',
        version: 'v1.0',
        stage: 'production',
        license: 'Apache-2.0',
        sizeBytes: 4_700_000_000,
        downloads: 128,
        tags: ['data', 'sensors', 'cameras', 'sql'],
        metrics: [
          { name: 'Base parameters', value: '7B' },
          { name: 'Context window', value: '32K' },
          { name: 'Quantization', value: 'Q4_K_M' }
        ],
        installCommand: 'bash ai/ca7/build.sh\nollama run ca7',
        downloadUrl: 'https://github.com/phylena/Platform.phylena/tree/claude/laughing-archimedes-nxdkz3/ai/ca7',
        modelCard:
          'CA7 is a prompt-tuned Qwen2.5 model, built with Ollama from ai/ca7/system.md.\n\nWhat it does\n- Looks at columns, types, units and time ranges before it concludes.\n- Never invents numbers and shows its calculation.\n- Writes SQL, Python and JSON that run as written.\n\nWhat it is not\nIt is not a newly trained model. To train on your own data, fine-tune Qwen and point the build script at the result.'
      },
      {
        slug: 'qwen2-5-7b',
        name: 'Qwen2.5 7B',
        publisher: 'Alibaba Qwen',
        summary: 'General purpose open model that CA7 is built on.',
        task: 'text-generation',
        framework: 'ollama',
        baseModel: 'qwen2.5:7b',
        version: '7b',
        stage: 'production',
        license: 'Apache-2.0',
        sizeBytes: 4_683_075_271,
        downloads: 245,
        tags: ['base-model', 'llm'],
        metrics: [
          { name: 'Parameters', value: '7.6B' },
          { name: 'Context', value: '32,768' }
        ],
        installCommand: 'ollama pull qwen2.5:7b',
        downloadUrl: 'https://ollama.com/library/qwen2.5',
        modelCard:
          'Qwen2.5 7B is the open foundation model behind CA7. It supports structured outputs, SQL generation, code synthesis, and multilingual reasoning in English and Arabic.'
      },
      {
        slug: 'ca7-vision-edge',
        name: 'CA7 Vision Edge',
        publisher: 'Phylena × Telebey',
        summary: 'Compact ONNX object and motion detector designed for autonomous robotics and 5G-connected edge cameras.',
        task: 'vision',
        framework: 'onnx',
        baseModel: 'yolov8n-onnx',
        version: 'v1.2',
        stage: 'production',
        license: 'Apache-2.0',
        sizeBytes: 12_800_000,
        downloads: 84,
        tags: ['robotics', 'cameras', 'edge', '5g'],
        metrics: [
          { name: 'Edge latency', value: '14 ms' },
          { name: 'Footprint', value: '12.8 MB' }
        ],
        installCommand: 'pip install onnxruntime\npython -m ca7_vision --model ca7-vision-edge.onnx --stream 5g',
        downloadUrl: '',
        modelCard:
          'CA7 Vision Edge exports lightweight detection events (person, vehicle, obstacle, pallet) directly into CA7 Datasets over Telebey 5G eSIM links.'
      }
    ];

    for (const m of models) {
      await run(
        `INSERT OR IGNORE INTO telebey_cloud_ai_models
          (id, slug, name, publisher, published, summary, task, framework, base_model, version, stage, license, size_bytes, downloads, tags_json, metrics_json, install_command, download_url, model_card, owner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)`,
        [
          randomUUID(),
          m.slug,
          m.name,
          m.publisher,
          m.summary,
          m.task,
          m.framework,
          m.baseModel,
          m.version,
          m.stage,
          m.license,
          m.sizeBytes,
          m.downloads,
          JSON.stringify(m.tags),
          JSON.stringify(m.metrics),
          m.installCommand,
          m.downloadUrl,
          m.modelCard,
          at,
          at
        ]
      );
    }
  }

  const [dCount] = await all('SELECT COUNT(*) AS n FROM telebey_cloud_datasets');
  if (Number(dCount?.n ?? 0) === 0) {
    const datasets = [
      {
        slug: 'sensor-readings-example',
        name: 'Sensor readings (example)',
        publisher: 'CA7',
        summary: 'Example structure for time series from temperature and humidity sensors.',
        source: 'sensors',
        format: 'csv',
        version: 'v1.0',
        license: 'CC0-1.0',
        rowCount: 8,
        columnCount: 4,
        sizeBytes: Buffer.byteLength(SENSOR_CSV, 'utf8'),
        downloads: 96,
        tags: ['example', 'time-series', 'iot'],
        schemaColumns: [
          { column: 'timestamp', type: 'datetime', description: 'UTC time of the reading' },
          { column: 'device_id', type: 'string', description: 'Sensor id' },
          { column: 'temperature_c', type: 'float', description: 'Degrees Celsius' },
          { column: 'humidity_pct', type: 'float', description: 'Relative humidity' }
        ],
        sampleData: SENSOR_CSV,
        datasetCard:
          'Standardized CSV time-series template for connecting IoT climate, warehouse, and cold-chain sensors to CA7 and Telebey Cloud.'
      },
      {
        slug: 'camera-events-example',
        name: 'Camera events (example)',
        publisher: 'CA7',
        summary: 'Example structure for events detected by cameras and other devices.',
        source: 'cameras',
        format: 'jsonl',
        version: 'v1.0',
        license: 'CC0-1.0',
        rowCount: 6,
        columnCount: 4,
        sizeBytes: Buffer.byteLength(CAMERA_JSONL, 'utf8'),
        downloads: 74,
        tags: ['example', 'events', 'vision'],
        schemaColumns: [
          { column: 'timestamp', type: 'datetime', description: 'UTC time of the event' },
          { column: 'camera_id', type: 'string', description: 'Camera id' },
          { column: 'event_type', type: 'string', description: 'motion, person or vehicle' },
          { column: 'confidence', type: 'float', description: 'Model confidence, 0 to 1' }
        ],
        sampleData: CAMERA_JSONL,
        datasetCard:
          'Newline-delimited JSON event log matching the CA7 Camera Agent output schema. Ready for ingestion into CA7 Chat or anomaly pipelines.'
      },
      {
        slug: 'telebey-5g-robotics-telemetry',
        name: 'Telebey 5G Robotics Telemetry',
        publisher: 'Telebey × CodeDesk',
        summary: 'Simulated autonomous robot fleet telemetry stream showing 5G signal strength, latency, battery level, and CodeDesk task state.',
        source: 'sensors',
        format: 'csv',
        version: 'v1.0',
        license: 'CC-BY-4.0',
        rowCount: 6,
        columnCount: 7,
        sizeBytes: Buffer.byteLength(ROBOTICS_5G_CSV, 'utf8'),
        downloads: 52,
        tags: ['robotics', '5g', 'telemetry', 'codedesk'],
        schemaColumns: [
          { column: 'timestamp', type: 'datetime', description: 'UTC telemetry timestamp' },
          { column: 'robot_id', type: 'string', description: 'Autonomous unit identifier' },
          { column: 'network_mode', type: 'string', description: '5G-SA or 5G-NSA bearer' },
          { column: 'signal_dbm', type: 'integer', description: 'RSRP signal strength in dBm' },
          { column: 'latency_ms', type: 'float', description: 'Round-trip telemetry latency (ms)' },
          { column: 'battery_pct', type: 'integer', description: 'Remaining battery percentage' },
          { column: 'task_state', type: 'string', description: 'CodeDesk mission step status' }
        ],
        sampleData: ROBOTICS_5G_CSV,
        datasetCard:
          'Sample robotics telemetry dataset pairing CodeDesk task states with live Telebey 5G eSIM radio metrics for training predictive connectivity alerts.'
      }
    ];

    for (const d of datasets) {
      await run(
        `INSERT OR IGNORE INTO telebey_cloud_datasets
          (id, slug, name, publisher, published, summary, source, format, version, license, row_count, column_count, size_bytes, downloads, tags_json, schema_columns_json, sample_data, download_url, dataset_card, owner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'system', ?, ?)`,
        [
          randomUUID(),
          d.slug,
          d.name,
          d.publisher,
          d.summary,
          d.source,
          d.format,
          d.version,
          d.license,
          d.rowCount,
          d.columnCount,
          d.sizeBytes,
          d.downloads,
          JSON.stringify(d.tags),
          JSON.stringify(d.schemaColumns),
          d.sampleData,
          d.datasetCard,
          at,
          at
        ]
      );
    }
  }
}

// ─── Queries ────────────────────────────────────────────────────────────────

export async function listCloudModels(opts: { q?: string; framework?: string; task?: string; limit?: number } = {}): Promise<CloudAiModel[]> {
  await ensureCloudCatalogSeeded();
  const where: string[] = ['published = 1'];
  const args: InValue[] = [];
  if (opts.framework && opts.framework !== 'all' && MODEL_FRAMEWORKS.has(opts.framework)) {
    where.push('framework = ?');
    args.push(opts.framework);
  }
  if (opts.task && opts.task !== 'all' && MODEL_TASKS.has(opts.task)) {
    where.push('task = ?');
    args.push(opts.task);
  }
  const q = (opts.q ?? '').trim().toLowerCase();
  if (q) {
    where.push('(LOWER(name) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(publisher) LIKE ? OR LOWER(tags_json) LIKE ?)');
    const like = `%${q}%`;
    args.push(like, like, like, like);
  }
  const limit = Math.min(100, Math.max(1, Number(opts.limit) || 60));
  args.push(limit);
  const rows = await all(
    `SELECT * FROM telebey_cloud_ai_models WHERE ${where.join(' AND ')} ORDER BY downloads DESC, created_at DESC LIMIT ?`,
    args
  );
  return rows.map(toModel);
}

export async function getCloudModel(slug: string): Promise<CloudAiModel | null> {
  await ensureCloudCatalogSeeded();
  const [r] = await all('SELECT * FROM telebey_cloud_ai_models WHERE slug = ? AND published = 1 LIMIT 1', [slug]);
  return r ? toModel(r) : null;
}

export async function listCloudDatasets(opts: { q?: string; source?: string; format?: string; limit?: number } = {}): Promise<CloudDataset[]> {
  await ensureCloudCatalogSeeded();
  const where: string[] = ['published = 1'];
  const args: InValue[] = [];
  if (opts.source && opts.source !== 'all' && DATASET_SOURCES.has(opts.source)) {
    where.push('source = ?');
    args.push(opts.source);
  }
  if (opts.format && opts.format !== 'all' && DATASET_FORMATS.has(opts.format)) {
    where.push('format = ?');
    args.push(opts.format);
  }
  const q = (opts.q ?? '').trim().toLowerCase();
  if (q) {
    where.push('(LOWER(name) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(publisher) LIKE ? OR LOWER(tags_json) LIKE ?)');
    const like = `%${q}%`;
    args.push(like, like, like, like);
  }
  const limit = Math.min(100, Math.max(1, Number(opts.limit) || 60));
  args.push(limit);
  const rows = await all(
    `SELECT * FROM telebey_cloud_datasets WHERE ${where.join(' AND ')} ORDER BY downloads DESC, created_at DESC LIMIT ?`,
    args
  );
  return rows.map(toDataset);
}

export async function getCloudDataset(slug: string): Promise<CloudDataset | null> {
  await ensureCloudCatalogSeeded();
  const [r] = await all('SELECT * FROM telebey_cloud_datasets WHERE slug = ? AND published = 1 LIMIT 1', [slug]);
  return r ? toDataset(r) : null;
}

// ─── Mutations ──────────────────────────────────────────────────────────────

async function uniqueSlug(table: 'telebey_cloud_ai_models' | 'telebey_cloud_datasets', base: string): Promise<string> {
  let candidate = slugify(base);
  for (let i = 0; i < 10; i++) {
    const [exists] = await all(`SELECT 1 FROM ${table} WHERE slug = ? LIMIT 1`, [candidate]);
    if (!exists) return candidate;
    candidate = `${slugify(base)}-${randomUUID().slice(0, 4)}`;
  }
  return `${slugify(base)}-${Date.now().toString(36)}`;
}

export async function createCloudModel(
  input: {
    name: string;
    slug?: string;
    publisher?: string;
    summary: string;
    task?: string;
    framework?: string;
    baseModel?: string;
    version?: string;
    stage?: string;
    license?: string;
    sizeBytes?: number;
    tags?: string[];
    metrics?: CatalogMetric[];
    installCommand?: string;
    downloadUrl?: string;
    modelCard?: string;
    cloudFileHash?: string;
  },
  actor: CatalogActor
): Promise<CloudAiModel> {
  await ensureCloudCatalogSeeded();
  const name = (input.name ?? '').trim();
  const summary = (input.summary ?? '').trim();
  if (!name) throw new Error('Model name is required.');
  if (!summary) throw new Error('Model summary is required.');

  const slug = await uniqueSlug('telebey_cloud_ai_models', input.slug || name);
  const at = now();
  const id = randomUUID();
  const task = input.task && MODEL_TASKS.has(input.task) ? input.task : 'other';
  const framework = input.framework && MODEL_FRAMEWORKS.has(input.framework) ? input.framework : 'other';
  const stage = input.stage && MODEL_STAGES.has(input.stage) ? input.stage : 'production';
  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 20);
  const metrics = (input.metrics ?? [])
    .map((m) => ({ name: String(m.name ?? '').trim(), value: String(m.value ?? '').trim() }))
    .filter((m) => m.name && m.value)
    .slice(0, 20);

  await run(
    `INSERT INTO telebey_cloud_ai_models
      (id, slug, name, publisher, published, summary, task, framework, base_model, version, stage, license, size_bytes, downloads, tags_json, metrics_json, install_command, download_url, model_card, owner_id, cloud_file_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      slug,
      name,
      (input.publisher ?? '').trim() || actor.displayName || 'Telebey Cloud',
      summary,
      task,
      framework,
      (input.baseModel ?? '').trim(),
      (input.version ?? '').trim() || 'v1.0',
      stage,
      (input.license ?? '').trim() || 'Apache-2.0',
      Math.max(0, Math.floor(Number(input.sizeBytes ?? 0) || 0)),
      JSON.stringify(tags),
      JSON.stringify(metrics),
      (input.installCommand ?? '').trim(),
      safeUrl(input.downloadUrl),
      (input.modelCard ?? '').trim(),
      actor.id,
      (input.cloudFileHash ?? '').trim(),
      at,
      at
    ]
  );
  const created = await getCloudModel(slug);
  if (!created) throw new Error('Could not save the AI model.');
  return created;
}

export async function createCloudDataset(
  input: {
    name: string;
    slug?: string;
    publisher?: string;
    summary: string;
    source?: string;
    format?: string;
    version?: string;
    license?: string;
    rowCount?: number;
    columnCount?: number;
    sizeBytes?: number;
    tags?: string[];
    schemaColumns?: DatasetColumn[];
    sampleData?: string;
    downloadUrl?: string;
    datasetCard?: string;
    cloudFileHash?: string;
  },
  actor: CatalogActor
): Promise<CloudDataset> {
  await ensureCloudCatalogSeeded();
  const name = (input.name ?? '').trim();
  const summary = (input.summary ?? '').trim();
  if (!name) throw new Error('Dataset name is required.');
  if (!summary) throw new Error('Dataset summary is required.');

  const slug = await uniqueSlug('telebey_cloud_datasets', input.slug || name);
  const at = now();
  const id = randomUUID();
  const source = input.source && DATASET_SOURCES.has(input.source) ? input.source : 'other';
  const format = input.format && DATASET_FORMATS.has(input.format) ? input.format : 'csv';
  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 20);
  const schemaColumns = (input.schemaColumns ?? [])
    .map((c) => ({
      column: String(c.column ?? '').trim(),
      type: String(c.type ?? 'string').trim(),
      description: String(c.description ?? '').trim()
    }))
    .filter((c) => c.column)
    .slice(0, 100);
  const sampleData = (input.sampleData ?? '').trim();
  const computedRows =
    input.rowCount && input.rowCount > 0
      ? Math.floor(input.rowCount)
      : sampleData
        ? Math.max(1, sampleData.split(/\r?\n/).filter(Boolean).length - (format === 'csv' ? 1 : 0))
        : 0;
  const computedCols = input.columnCount && input.columnCount > 0 ? Math.floor(input.columnCount) : schemaColumns.length;
  const computedSize = input.sizeBytes && input.sizeBytes > 0 ? Math.floor(input.sizeBytes) : Buffer.byteLength(sampleData, 'utf8');

  await run(
    `INSERT INTO telebey_cloud_datasets
      (id, slug, name, publisher, published, summary, source, format, version, license, row_count, column_count, size_bytes, downloads, tags_json, schema_columns_json, sample_data, download_url, dataset_card, owner_id, cloud_file_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      slug,
      name,
      (input.publisher ?? '').trim() || actor.displayName || 'Telebey Cloud',
      summary,
      source,
      format,
      (input.version ?? '').trim() || 'v1.0',
      (input.license ?? '').trim() || 'CC-BY-4.0',
      computedRows,
      computedCols,
      computedSize,
      JSON.stringify(tags),
      JSON.stringify(schemaColumns),
      sampleData,
      safeUrl(input.downloadUrl),
      (input.datasetCard ?? '').trim(),
      actor.id,
      (input.cloudFileHash ?? '').trim(),
      at,
      at
    ]
  );
  const created = await getCloudDataset(slug);
  if (!created) throw new Error('Could not save the dataset.');
  return created;
}

export async function deleteCloudModel(slug: string, actor: CatalogActor): Promise<boolean> {
  const existing = await getCloudModel(slug);
  if (!existing) return false;
  if (existing.ownerId !== actor.id && actor.role !== 'admin') {
    throw new Error('Only the owner or an admin can delete this model.');
  }
  await run('DELETE FROM telebey_cloud_ai_models WHERE slug = ?', [slug]);
  return true;
}

export async function deleteCloudDataset(slug: string, actor: CatalogActor): Promise<boolean> {
  const existing = await getCloudDataset(slug);
  if (!existing) return false;
  if (existing.ownerId !== actor.id && actor.role !== 'admin') {
    throw new Error('Only the owner or an admin can delete this dataset.');
  }
  await run('DELETE FROM telebey_cloud_datasets WHERE slug = ?', [slug]);
  return true;
}

export async function recordModelDownload(slug: string): Promise<CloudAiModel | null> {
  await ensureCloudCatalogSeeded();
  await run('UPDATE telebey_cloud_ai_models SET downloads = downloads + 1, updated_at = ? WHERE slug = ?', [now(), slug]);
  return getCloudModel(slug);
}

export async function recordDatasetDownload(slug: string): Promise<CloudDataset | null> {
  await ensureCloudCatalogSeeded();
  await run('UPDATE telebey_cloud_datasets SET downloads = downloads + 1, updated_at = ? WHERE slug = ?', [now(), slug]);
  return getCloudDataset(slug);
}

// ─── Download & Save to Telebey Cloud Drive ─────────────────────────────────

export function buildModelCardMarkdown(m: CloudAiModel): string {
  const lines = [
    `# ${m.name}`,
    '',
    `- **Publisher:** ${m.publisher}`,
    `- **Version:** ${m.version}`,
    `- **Framework:** ${m.framework}`,
    `- **Task:** ${m.task}`,
    `- **Stage:** ${m.stage}`,
    `- **License:** ${m.license}`,
    m.baseModel ? `- **Base model:** ${m.baseModel}` : '',
    m.downloadUrl ? `- **Source:** ${m.downloadUrl}` : '',
    '',
    '## Summary',
    m.summary,
    ''
  ].filter((l) => l !== '');

  if (m.installCommand) {
    lines.push('', '## Install', '```bash', m.installCommand, '```');
  }
  if (m.metrics.length) {
    lines.push('', '## Metrics', ...m.metrics.map((x) => `- **${x.name}:** ${x.value}`));
  }
  if (m.modelCard) {
    lines.push('', '## Model Card', m.modelCard);
  }
  return `${lines.join('\n')}\n`;
}

export function datasetDownloadPayload(d: CloudDataset): { fileName: string; mime: string; content: string } {
  if (d.sampleData.trim()) {
    const ext = d.format === 'jsonl' ? 'jsonl' : d.format === 'json' ? 'json' : 'csv';
    const mime = ext === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8';
    return { fileName: `${d.slug}.${ext}`, mime, content: `${d.sampleData.trim()}\n` };
  }
  if (d.format === 'jsonl' || d.format === 'json') {
    const row = Object.fromEntries(d.schemaColumns.map((c) => [c.column, c.type]));
    return {
      fileName: `${d.slug}.${d.format}`,
      mime: 'application/json; charset=utf-8',
      content: `${JSON.stringify(row, null, d.format === 'json' ? 2 : 0)}\n`
    };
  }
  const header = d.schemaColumns.length ? d.schemaColumns.map((c) => c.column).join(',') : 'id,value';
  return { fileName: `${d.slug}.csv`, mime: 'text/csv; charset=utf-8', content: `${header}\n` };
}

export async function saveModelToCloudDrive(slug: string, actor: CatalogActor, folderHash = '0'): Promise<{ file: CloudFile; model: CloudAiModel }> {
  const model = await getCloudModel(slug);
  if (!model) throw new Error('Model not found.');
  const md = buildModelCardMarkdown(model);
  const fileObj = new File([md], `${model.slug}-model-card.md`, { type: 'text/plain' });
  const saved = await saveWholeFile(fileObj, {
    ownerId: actor.id,
    ownerEmail: actor.email,
    ownerName: actor.displayName,
    folderHash: folderHash || '0',
    actorName: actor.displayName
  });
  const updated = (await recordModelDownload(slug)) ?? model;
  return { file: saved.file, model: updated };
}

export async function saveDatasetToCloudDrive(slug: string, actor: CatalogActor, folderHash = '0'): Promise<{ file: CloudFile; dataset: CloudDataset }> {
  const dataset = await getCloudDataset(slug);
  if (!dataset) throw new Error('Dataset not found.');
  const payload = datasetDownloadPayload(dataset);
  const fileObj = new File([payload.content], payload.fileName, { type: 'text/plain' });
  const saved = await saveWholeFile(fileObj, {
    ownerId: actor.id,
    ownerEmail: actor.email,
    ownerName: actor.displayName,
    folderHash: folderHash || '0',
    actorName: actor.displayName
  });
  const updated = (await recordDatasetDownload(slug)) ?? dataset;
  return { file: saved.file, dataset: updated };
}
