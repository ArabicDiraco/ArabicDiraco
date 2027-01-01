/**
 * @telebey/cloud-sdk
 * Zero-dependency TypeScript SDK for Telebey Cloud:
 * - Resumable chunked uploads with automatic 5G/Wi-Fi drop recovery & retry
 * - Wireless QR phone-to-cloud upload sessions
 * - File versioning, Dropbox-style file requests, folders, and live SSE sync
 */

export interface TelebeyCloudClientOptions {
  /** Base URL of the Telebey site, e.g. "https://telebey.com" or "http://localhost:3006" */
  baseUrl: string;
  /** Personal Telebey Cloud API key (`tbc_...`) */
  apiKey?: string;
  /** Time-limited Wireless QR upload token */
  wirelessToken?: string;
  /** Public File Request hash */
  requestHash?: string;
  /** Custom fetch implementation (defaults to globalThis.fetch) */
  fetch?: typeof fetch;
}

export interface UploadProgress {
  uploadId: string;
  loaded: number;
  total: number;
  percent: number;
  bytesPerSecond: number;
}

export interface ResumableUploadOptions {
  fileName?: string;
  mime?: string;
  folderHash?: string;
  actorName?: string;
  /** Chunk size in bytes (default: 1 MB) */
  chunkSize?: number;
  /** Max retries per chunk on transient network errors (default: 4) */
  maxRetries?: number;
  /** Resume an existing uploadId if previously paused or interrupted */
  resumeUploadId?: string;
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
}

export interface UploadResult {
  file: {
    id: string;
    hash: string;
    name: string;
    sizeBytes: number;
    mime: string;
    folderHash: string;
  };
  versioned: boolean;
  versionNum: number;
}

export interface WirelessSessionResult {
  session: {
    id: string;
    token: string;
    folderHash: string;
    label: string;
    uploadsCount: number;
    expiresAt: string;
  };
  dropUrl: string;
  qrSvg: string;
}

export interface CloudLiveEvent {
  type: string;
  folderHash?: string;
  fileName?: string;
  actor?: string;
  at: string;
}

export class TelebeyCloudError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'TelebeyCloudError';
    this.status = status;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TelebeyCloudClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly wirelessToken?: string;
  private readonly requestHash?: string;
  private readonly fetcher: typeof fetch;

  constructor(options: TelebeyCloudClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.apiKey = options.apiKey?.trim() || undefined;
    this.wirelessToken = options.wirelessToken?.trim() || undefined;
    this.requestHash = options.requestHash?.trim() || undefined;
    this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  private authHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;
    if (this.wirelessToken) headers['x-wireless-token'] = this.wirelessToken;
    if (this.requestHash) headers['x-request-hash'] = this.requestHash;
    return headers;
  }

  private async requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetcher(`${this.baseUrl}${path}`, {
      ...init,
      headers: this.authHeaders((init.headers as Record<string, string>) || {})
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new TelebeyCloudError(String(body.error || `Request failed (${res.status})`), res.status);
    }
    return body as T;
  }

  /** Account info and storage quota for the authenticated API key. */
  async getUserInfo() {
    return this.requestJson<{
      user: { id: string; email: string; displayName: string };
      space: { usedBytes: number; quotaBytes: number; maxFileBytes: number; percent: number };
    }>('/api/telebey/cloud/v1/user');
  }

  /** List files inside a folder (default root `'0'`). */
  async listFiles(folderHash = '0', query = '') {
    const qs = new URLSearchParams({ folder: folderHash });
    if (query) qs.set('q', query);
    return this.requestJson<{ files: Record<string, unknown>[]; space: Record<string, unknown> }>(
      `/api/telebey/cloud/v1/files?${qs.toString()}`
    );
  }

  /** List folders inside a parent folder. */
  async listFolders(parentHash = '0') {
    const qs = new URLSearchParams({ parent: parentHash });
    return this.requestJson<{ folders: Record<string, unknown>[]; tree: Record<string, unknown>[] }>(
      `/api/telebey/cloud/v1/folders?${qs.toString()}`
    );
  }

  /** Create a new folder. */
  async createFolder(name: string, parentHash = '0') {
    return this.requestJson<{ folder: Record<string, unknown> }>('/api/telebey/cloud/v1/folders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, parentHash })
    });
  }

  /** Download a file as an ArrayBuffer (supports optional byte Range). */
  async downloadFile(hash: string, range?: string): Promise<ArrayBuffer> {
    const res = await this.fetcher(`${this.baseUrl}/api/telebey/cloud/v1/file/${encodeURIComponent(hash)}`, {
      headers: this.authHeaders(range ? { range } : {})
    });
    if (!res.ok && res.status !== 206) {
      throw new TelebeyCloudError(`Download failed (${res.status})`, res.status);
    }
    return res.arrayBuffer();
  }

  /** List saved versions of a file (Dropbox Version History). */
  async listVersions(fileHash: string) {
    return this.requestJson<{ versions: Record<string, unknown>[] }>(
      `/api/telebey/cloud/versions/${encodeURIComponent(fileHash)}`
    );
  }

  /** Restore a previous file version. */
  async restoreVersion(fileHash: string, versionId: string) {
    return this.requestJson<{ ok: true; versionNum: number }>(
      `/api/telebey/cloud/versions/${encodeURIComponent(fileHash)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ versionId })
      }
    );
  }

  /** Create a Dropbox-style File Request link. */
  async createFileRequest(input: {
    title: string;
    description?: string;
    folderHash?: string;
    password?: string;
    deadline?: string | null;
  }) {
    return this.requestJson<{ request: Record<string, unknown> }>('/api/telebey/cloud/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input)
    });
  }

  /** Create a time-limited Wireless QR upload session for phone-to-cloud drops. */
  async createWirelessSession(options: { folderHash?: string; label?: string; expiresMinutes?: number; lang?: 'en' | 'ar' } = {}) {
    return this.requestJson<WirelessSessionResult>('/api/telebey/cloud/wireless', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(options)
    });
  }

  /** Revoke a Wireless QR upload session. */
  async revokeWirelessSession(idOrToken: string) {
    return this.requestJson<{ ok: true }>(`/api/telebey/cloud/wireless?id=${encodeURIComponent(idOrToken)}`, {
      method: 'DELETE'
    });
  }

  /** Query the current byte offset of a resumable upload session. */
  async getUploadOffset(uploadId: string): Promise<{ offset: number; total: number }> {
    const res = await this.fetcher(`${this.baseUrl}/api/telebey/cloud/uploads/${encodeURIComponent(uploadId)}`, {
      method: 'HEAD',
      headers: this.authHeaders()
    });
    if (!res.ok) throw new TelebeyCloudError(`Could not inspect upload (${res.status})`, res.status);
    return {
      offset: Number(res.headers.get('upload-offset') ?? 0),
      total: Number(res.headers.get('upload-length') ?? 0)
    };
  }

  /** Abort and clean up an incomplete resumable upload. */
  async abortUpload(uploadId: string): Promise<void> {
    await this.fetcher(`${this.baseUrl}/api/telebey/cloud/uploads/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
      headers: this.authHeaders()
    });
  }

  /**
   * Resumable chunked upload designed for wireless 5G/Wi-Fi networks and large files.
   * Automatically retries dropped chunks and recovers exact server byte offsets via HEAD.
   */
  async uploadResumable(source: Blob | Uint8Array, options: ResumableUploadOptions = {}): Promise<UploadResult> {
    const blob = source instanceof Blob ? source : new Blob([new Uint8Array(source)]);
    const total = blob.size;
    const fileName = options.fileName || (source instanceof File ? source.name : 'upload.bin');
    const mime = options.mime || (blob.type || 'application/octet-stream');
    const maxRetries = options.maxRetries ?? 4;

    let uploadId = options.resumeUploadId || '';
    let offset = 0;
    let chunkSize = options.chunkSize ?? 1024 * 1024;

    if (uploadId) {
      const status = await this.getUploadOffset(uploadId);
      offset = status.offset;
    } else {
      const init = await this.requestJson<{
        uploadId: string;
        chunkSize: number;
        uploadedBytes: number;
        totalBytes: number;
      }>('/api/telebey/cloud/uploads/init', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName,
          mime,
          totalBytes: total,
          folderHash: options.folderHash ?? '0',
          actorName: options.actorName
        }),
        signal: options.signal
      });
      uploadId = init.uploadId;
      offset = init.uploadedBytes;
      if (!options.chunkSize && init.chunkSize) chunkSize = init.chunkSize;
    }

    const startedAt = Date.now();
    options.onProgress?.({
      uploadId,
      loaded: offset,
      total,
      percent: total > 0 ? Math.round((offset / total) * 100) : 0,
      bytesPerSecond: 0
    });

    while (offset < total) {
      if (options.signal?.aborted) {
        throw new TelebeyCloudError('Upload aborted.', 0);
      }

      const end = Math.min(total, offset + chunkSize);
      const slice = await blob.slice(offset, end).arrayBuffer();

      let attempt = 0;
      while (true) {
        try {
          const res = await this.fetcher(`${this.baseUrl}/api/telebey/cloud/uploads/${encodeURIComponent(uploadId)}`, {
            method: 'PATCH',
            headers: this.authHeaders({
              'content-type': 'application/offset+octet-stream',
              'upload-offset': String(offset)
            }),
            body: slice,
            signal: options.signal
          });

          if (res.status === 409) {
            // Re-sync byte offset from server and continue seamlessly
            const head = await this.getUploadOffset(uploadId);
            offset = head.offset;
            break;
          }

          if (!res.ok) {
            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            throw new TelebeyCloudError(errBody.error || `Chunk upload failed (${res.status})`, res.status);
          }

          const nextOffsetHeader = res.headers.get('upload-offset');
          offset = nextOffsetHeader ? Number(nextOffsetHeader) : end;
          const elapsedSec = Math.max(0.05, (Date.now() - startedAt) / 1000);
          options.onProgress?.({
            uploadId,
            loaded: offset,
            total,
            percent: Math.min(100, Math.round((offset / total) * 100)),
            bytesPerSecond: Math.round(offset / elapsedSec)
          });
          break;
        } catch (err) {
          if (options.signal?.aborted) throw err;
          if (err instanceof TelebeyCloudError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
            throw err;
          }
          attempt++;
          if (attempt > maxRetries) throw err;
          await sleep(Math.min(4000, 350 * 2 ** (attempt - 1)));
          // Check server offset before retrying chunk
          try {
            const head = await this.getUploadOffset(uploadId);
            if (head.offset > offset) {
              offset = head.offset;
              break;
            }
          } catch {
            // retry same chunk
          }
        }
      }
    }

    return this.requestJson<UploadResult>(
      `/api/telebey/cloud/uploads/${encodeURIComponent(uploadId)}/complete`,
      {
        method: 'POST',
        signal: options.signal
      }
    );
  }

  /**
   * Subscribe to live Telebey Cloud events via Server-Sent Events (browser / EventSource environments).
   */
  subscribeEvents(onEvent: (event: CloudLiveEvent) => void): () => void {
    if (typeof EventSource === 'undefined') {
      throw new Error('EventSource is not available in this runtime.');
    }
    const qs = this.apiKey ? `?key=${encodeURIComponent(this.apiKey)}` : '';
    const es = new EventSource(`${this.baseUrl}/api/telebey/cloud/events${qs}`, { withCredentials: true });
    es.addEventListener('cloud', (msg) => {
      try {
        onEvent(JSON.parse((msg as MessageEvent).data) as CloudLiveEvent);
      } catch {}
    });
    return () => es.close();
  }
}

/**
 * Convenience helper for uploading directly from any phone/app using a Wireless QR Drop token.
 */
export async function uploadWirelessFile(
  baseUrl: string,
  wirelessToken: string,
  file: Blob | Uint8Array,
  options: ResumableUploadOptions = {}
): Promise<UploadResult> {
  const client = new TelebeyCloudClient({ baseUrl, wirelessToken });
  return client.uploadResumable(file, options);
}
