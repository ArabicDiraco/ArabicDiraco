/**
 * Website operating system API: collections designed in the admin, their records, roles and modules.
 * Every check (validation, permissions, locks) happens on the server; these are typed calls only.
 */

export type CmsFieldType =
  | "text" | "textarea" | "email" | "url" | "slug" | "color" | "number" | "boolean" | "date" | "datetime"
  | "select" | "relationship" | "image" | "json" | "group" | "array";

export interface CmsFieldOption { value: string; label: string }

export interface CmsFieldCondition { field: string; equalsValue?: unknown; notEmpty?: boolean | null }

export interface CmsField {
  name: string;
  label?: string | null;
  type: CmsFieldType | string;
  description?: string | null;
  placeholder?: string | null;
  width?: "full" | "half" | "third" | string | null;
  required?: boolean;
  unique?: boolean;
  readOnly?: boolean;
  private?: boolean;
  searchable?: boolean | null;
  defaultValue?: unknown;
  min?: number | null;
  max?: number | null;
  integer?: boolean | null;
  minLength?: number | null;
  maxLength?: number | null;
  pattern?: string | null;
  patternMessage?: string | null;
  options?: CmsFieldOption[] | null;
  hasMany?: boolean;
  relationTo?: string | null;
  from?: string | null;
  fields?: CmsField[] | null;
  minRows?: number | null;
  maxRows?: number | null;
  condition?: CmsFieldCondition | null;
}

export interface CmsCollectionSettings {
  titleField?: string | null;
  drafts?: boolean;
  publicRead?: boolean;
  listColumns?: string[] | null;
  defaultSort?: string | null;
  maxVersions?: number;
}

export type CmsAction = "read" | "create" | "update" | "delete" | "publish" | "manage";

export interface CmsCollectionSummary {
  id: string;
  slug: string;
  name: string;
  pluralName: string;
  description?: string | null;
  icon?: string | null;
  group?: string | null;
  schemaVersion: number;
  isSystem: boolean;
  recordCount: number;
  statusCounts: Record<string, number>;
  allowedActions: string[];
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

export interface CmsCollection {
  id: string;
  slug: string;
  name: string;
  pluralName: string;
  description?: string | null;
  icon?: string | null;
  group?: string | null;
  fields: CmsField[];
  settings: CmsCollectionSettings;
  schemaVersion: number;
  isSystem: boolean;
  recordCount: number;
  allowedActions: string[];
  canEditSchema: boolean;
  canDeleteCollection: boolean;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

export interface CmsCollectionInput {
  slug?: string;
  name: string;
  pluralName?: string;
  description?: string | null;
  icon?: string | null;
  group?: string | null;
  fields: CmsField[];
  settings?: CmsCollectionSettings;
  /** old field name → new field name; stored values move along */
  renames?: Record<string, string>;
  note?: string;
  expectedSchemaVersion?: number;
}

export interface CmsSchemaChanges {
  added: string[];
  removed: string[];
  renamed: { from: string; to: string }[];
  typeChanged: { field: string; from: string; to: string }[];
  nowRequired: string[];
  recordsUpdated: number;
}

export interface CmsCollectionVersion {
  version: number;
  note?: string | null;
  authorEmail?: string | null;
  createdAtUtc: string;
  changes?: unknown;
  fields?: CmsField[] | null;
}

export type CmsRecordStatus = "draft" | "published" | "changed" | "archived";

export interface CmsRecordAccess {
  canUpdate: boolean;
  canDelete: boolean;
  canPublish: boolean;
  canCreate: boolean;
  readOnlyFields: string[];
  hiddenFields: string[];
}

export interface CmsLock { userId: string; userEmail?: string | null; expiresAtUtc: string; isMine: boolean }

export interface CmsRelation { id: string; collection: string; title: string; slug?: string | null; status: string }

export type CmsData = Record<string, unknown>;

export interface CmsRecord {
  id: string;
  collection: string;
  title: string;
  slug?: string | null;
  status: CmsRecordStatus;
  revision: number;
  data: CmsData;
  publishedData?: CmsData | null;
  ownerId?: string | null;
  createdById?: string | null;
  updatedById?: string | null;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
  publishedAtUtc?: string | null;
  scheduledPublishAtUtc?: string | null;
  expiresAtUtc?: string | null;
  archivedAtUtc?: string | null;
  sortOrder: number;
  isExpired: boolean;
  access?: CmsRecordAccess | null;
  lock?: CmsLock | null;
  relations?: Record<string, CmsRelation> | null;
}

export interface CmsRecordList {
  items: CmsRecord[];
  total: number;
  page: number;
  pageSize: number;
  relations: Record<string, CmsRelation>;
}

/** A condition ({ field, op, value }) or a group ({ and: [...] } / { or: [...] }). */
export interface CmsFilter {
  field?: string;
  op?: "equals" | "not_equals" | "in" | "not_in" | "contains" | "gt" | "gte" | "lt" | "lte" | "exists";
  value?: unknown;
  and?: CmsFilter[];
  or?: CmsFilter[];
}

export interface CmsRecordQuery {
  q?: string;
  filter?: CmsFilter | null;
  /** field name, "-" in front for descending */
  sort?: string;
  /** all (without archived), draft, published, changed, archived, scheduled, expired */
  status?: string;
  page?: number;
  pageSize?: number;
}

export interface CmsRecordInput {
  data?: CmsData;
  publish?: boolean;
  baseRevision?: number;
  note?: string;
  scheduledPublishAt?: string;
  expiresAt?: string;
  ownerId?: string;
  sortOrder?: number;
}

export interface CmsRecordMetaInput {
  scheduledPublishAt?: string | null;
  clearSchedule?: boolean;
  expiresAt?: string | null;
  clearExpiry?: boolean;
  ownerId?: string | null;
  sortOrder?: number | null;
}

export type CmsBulkAction = "publish" | "unpublish" | "archive" | "unarchive" | "delete" | "set";

export interface CmsBulkResult {
  succeeded: number;
  failed: number;
  results: { id: string; ok: boolean; error?: string | null }[];
}

export interface CmsVersion {
  number: number;
  kind: string;
  note?: string | null;
  authorId?: string | null;
  authorEmail?: string | null;
  createdAtUtc: string;
  data?: CmsData | null;
}

export interface CmsDiffEntry { path: string; change: "added" | "removed" | "changed"; before?: unknown; after?: unknown }

export interface CmsCompare { from: string; to: string; changes: CmsDiffEntry[] }

export interface CmsActivity { action: string; userEmail?: string | null; timestampUtc: string; details?: unknown }

export interface CmsPermissionRule {
  resource: string;
  actions: string[];
  scope?: "all" | "own";
  conditions?: CmsFilter[] | null;
  denyRead?: string[] | null;
  denyUpdate?: string[] | null;
  environments?: string[] | null;
}

export interface CmsPermissionDocument { all?: boolean; rules: CmsPermissionRule[] }

export interface CmsRole {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  permissions: CmsPermissionDocument;
  isSystem: boolean;
  editable: boolean;
  assignedUsers: number;
}

export interface CmsRoleInput { key?: string; name: string; description?: string | null; permissions: CmsPermissionDocument }

export interface CmsUserAccess {
  userId: string;
  email: string;
  displayName: string;
  accountRole: string;
  roles: string[];
  explicit: boolean;
  defaultRole?: string | null;
}

export interface CmsNavItem { label: string; path: string; icon: string; group: string; module: string; keywords?: string | null }

export interface CmsResource { key: string; label: string; group: string; module: string; actions: string[]; allowedActions: string[] }

export interface CmsRegistryCollection { slug: string; name: string; pluralName: string; icon?: string | null; group?: string | null; allowedActions: string[] }

export interface CmsRegistry {
  coreVersion: string;
  environment: string;
  roles: string[];
  navigation: CmsNavItem[];
  resources: CmsResource[];
  collections: CmsRegistryCollection[];
  enabledModules: string[];
}

export interface CmsModule {
  key: string;
  name: string;
  description: string;
  version: string;
  requiresCore: string;
  dependencies: Record<string, string>;
  canDisable: boolean;
  enabled: boolean;
  compatible: boolean;
  problems: string[];
  configFields: CmsField[];
  config: CmsData;
  resources: { key: string; label: string; group: string; actions: string[] }[];
}

export interface CmsSearchHit { collection: string; collectionName: string; id: string; title: string; status: CmsRecordStatus; changedAtUtc: string }

export interface CmsMigration { id: string; description: string; appliedAtUtc: string; mode: string }

export interface CmsPublicRecord { id: string; slug?: string | null; title: string; data: CmsData; publishedAtUtc?: string | null; updatedAtUtc?: string | null }

export interface CmsPublicList { items: CmsPublicRecord[]; total: number; page: number; pageSize: number; relations: Record<string, CmsRelation> }

type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;

const enc = encodeURIComponent;

function query(params: CmsRecordQuery): string {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.filter) qs.set("filter", JSON.stringify(params.filter));
  if (params.sort) qs.set("sort", params.sort);
  if (params.status) qs.set("status", params.status);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  const s = qs.toString();
  return s ? `?${s}` : "";
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: JSON.stringify(body ?? {}) });

/** Calls of the website operating system, available as <c>client.cms</c>. */
export class CmsApi {
  constructor(private readonly request: Requester) {}

  // Platform
  registry() { return this.request<CmsRegistry>("/api/v1/cms/registry"); }
  modules() { return this.request<CmsModule[]>("/api/v1/cms/modules"); }
  updateModule(key: string, body: { enabled?: boolean; config?: CmsData }) {
    return this.request<CmsModule>(`/api/v1/cms/modules/${enc(key)}`, json("PATCH", body));
  }
  migrations() { return this.request<CmsMigration[]>("/api/v1/cms/migrations"); }
  /** Records of every collection the user may read whose searchable fields match. */
  search(q: string, perCollection = 3) {
    return this.request<CmsSearchHit[]>(`/api/v1/cms/search?q=${enc(q)}&perCollection=${perCollection}`);
  }

  // Roles
  roles() { return this.request<CmsRole[]>("/api/v1/cms/roles"); }
  createRole(body: CmsRoleInput) { return this.request<CmsRole>("/api/v1/cms/roles", json("POST", body)); }
  updateRole(id: string, body: CmsRoleInput) { return this.request<CmsRole>(`/api/v1/cms/roles/${enc(id)}`, json("PUT", body)); }
  deleteRole(id: string) { return this.request<void>(`/api/v1/cms/roles/${enc(id)}`, { method: "DELETE" }); }
  accessUsers(q?: string) { return this.request<CmsUserAccess[]>(`/api/v1/cms/access/users${q ? `?q=${enc(q)}` : ""}`); }
  setUserRoles(userId: string, roles: string[]) {
    return this.request<CmsUserAccess>(`/api/v1/cms/access/users/${enc(userId)}`, json("PUT", { roles }));
  }

  // Collections
  collections() { return this.request<CmsCollectionSummary[]>("/api/v1/cms/collections"); }
  collection(slug: string) { return this.request<CmsCollection>(`/api/v1/cms/collections/${enc(slug)}`); }
  createCollection(body: CmsCollectionInput) { return this.request<CmsCollection>("/api/v1/cms/collections", json("POST", body)); }
  updateCollection(slug: string, body: CmsCollectionInput) {
    return this.request<{ collection: CmsCollection; changes: CmsSchemaChanges }>(`/api/v1/cms/collections/${enc(slug)}`, json("PUT", body));
  }
  /** confirm must repeat the slug */
  deleteCollection(slug: string, confirm: string) {
    return this.request<void>(`/api/v1/cms/collections/${enc(slug)}?confirm=${enc(confirm)}`, { method: "DELETE" });
  }
  collectionVersions(slug: string) { return this.request<CmsCollectionVersion[]>(`/api/v1/cms/collections/${enc(slug)}/versions`); }

  // Records
  private rec(slug: string, id?: string, suffix = "") {
    return `/api/v1/cms/collections/${enc(slug)}/records${id ? `/${enc(id)}` : ""}${suffix}`;
  }
  records(slug: string, params: CmsRecordQuery = {}) { return this.request<CmsRecordList>(this.rec(slug) + query(params)); }
  record(slug: string, id: string) { return this.request<CmsRecord>(this.rec(slug, id)); }
  createRecord(slug: string, body: CmsRecordInput) { return this.request<CmsRecord>(this.rec(slug), json("POST", body)); }
  updateRecord(slug: string, id: string, body: CmsRecordInput) { return this.request<CmsRecord>(this.rec(slug, id), json("PUT", body)); }
  deleteRecord(slug: string, id: string) { return this.request<void>(this.rec(slug, id), { method: "DELETE" }); }
  publishRecord(slug: string, id: string, note?: string) { return this.request<CmsRecord>(this.rec(slug, id, "/publish"), json("POST", { note })); }
  unpublishRecord(slug: string, id: string) { return this.request<CmsRecord>(this.rec(slug, id, "/unpublish"), json("POST")); }
  archiveRecord(slug: string, id: string) { return this.request<CmsRecord>(this.rec(slug, id, "/archive"), json("POST")); }
  unarchiveRecord(slug: string, id: string) { return this.request<CmsRecord>(this.rec(slug, id, "/unarchive"), json("POST")); }
  updateRecordMeta(slug: string, id: string, body: CmsRecordMetaInput) { return this.request<CmsRecord>(this.rec(slug, id, "/meta"), json("PATCH", body)); }
  duplicateRecord(slug: string, id: string) { return this.request<CmsRecord>(this.rec(slug, id, "/duplicate"), json("POST")); }
  recordVersions(slug: string, id: string) { return this.request<CmsVersion[]>(this.rec(slug, id, "/versions")); }
  recordVersion(slug: string, id: string, n: number) { return this.request<CmsVersion>(this.rec(slug, id, `/versions/${n}`)); }
  restoreVersion(slug: string, id: string, n: number) { return this.request<CmsRecord>(this.rec(slug, id, `/versions/${n}/restore`), json("POST")); }
  /** from/to: a version number, "current" or "published" */
  compare(slug: string, id: string, from: string | number, to: string | number) {
    return this.request<CmsCompare>(this.rec(slug, id, `/compare?from=${enc(String(from))}&to=${enc(String(to))}`));
  }
  lock(slug: string, id: string, force = false) { return this.request<CmsLock>(this.rec(slug, id, `/lock${force ? "?force=true" : ""}`), json("POST")); }
  unlock(slug: string, id: string) { return this.request<void>(this.rec(slug, id, "/lock"), { method: "DELETE" }); }
  activity(slug: string, id: string) { return this.request<CmsActivity[]>(this.rec(slug, id, "/activity")); }
  bulk(slug: string, body: { ids: string[]; action: CmsBulkAction; field?: string; value?: unknown }) {
    return this.request<CmsBulkResult>(this.rec(slug, undefined, "/bulk"), json("POST", body));
  }

  // Public (no sign-in; only collections that allow public reading)
  publicRecords(slug: string, params: CmsRecordQuery = {}) { return this.request<CmsPublicList>(`/api/v1/cms/public/${enc(slug)}${query(params)}`); }
  publicRecord(slug: string, idOrSlug: string) {
    return this.request<{ record: CmsPublicRecord; relations: Record<string, CmsRelation> }>(`/api/v1/cms/public/${enc(slug)}/${enc(idOrSlug)}`);
  }
}
