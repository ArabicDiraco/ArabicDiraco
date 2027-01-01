<script lang="ts">
  import { l, lang } from '$lib/i18n';
  import type { CloudAiModel, CloudDataset } from '$lib/server/cloudCatalog';

  export let mode: 'models' | 'datasets' = 'models';
  export let models: CloudAiModel[] = [];
  export let datasets: CloudDataset[] = [];
  export let selectedModel: CloudAiModel | null = null;
  export let selectedDataset: CloudDataset | null = null;
  export let signedIn = false;
  export let userId = '';
  export let isAdmin = false;
  /** When embedded inside Telebey Cloud Drive, keeps navigation inside `/cloud?view=...`. */
  export let embedded = false;
  export let onSavedToCloud: ((fileName: string) => void) | null = null;

  $: isAr = $lang === 'ar';

  const MODEL_FILTERS = [
    ['all', 'All', 'الكل'],
    ['ollama', 'Ollama', 'Ollama'],
    ['pytorch', 'PyTorch', 'PyTorch'],
    ['tensorflow', 'TensorFlow', 'TensorFlow'],
    ['sklearn', 'scikit-learn', 'scikit-learn'],
    ['xgboost', 'XGBoost', 'XGBoost'],
    ['onnx', 'ONNX', 'ONNX']
  ] as const;

  const DATASET_FILTERS = [
    ['all', 'All', 'الكل'],
    ['cameras', 'Cameras', 'الكاميرات'],
    ['sensors', 'Sensors', 'أجهزة الاستشعار'],
    ['logs', 'Logs', 'السجلات'],
    ['business', 'Business', 'الأعمال']
  ] as const;

  let query = '';
  let filter = 'all';
  let activeModel: CloudAiModel | null = selectedModel;
  let activeDataset: CloudDataset | null = selectedDataset;
  let listModels: CloudAiModel[] = models;
  let listDatasets: CloudDataset[] = datasets;

  $: if (models !== listModels && !dirtyList) listModels = models;
  $: if (datasets !== listDatasets && !dirtyList) listDatasets = datasets;
  $: if (selectedModel) activeModel = selectedModel;
  $: if (selectedDataset) activeDataset = selectedDataset;

  let dirtyList = false;
  let busy = false;
  let statusMsg = '';
  let statusErr = '';
  let copiedCmd = false;
  let publishOpen = false;

  // Publish form fields
  let fName = '';
  let fPublisher = '';
  let fSummary = '';
  let fVersion = 'v1.0';
  let fLicense = mode === 'models' ? 'Apache-2.0' : 'CC-BY-4.0';
  let fFramework = 'ollama';
  let fTask = 'data-analysis';
  let fBaseModel = '';
  let fStage = 'production';
  let fInstall = '';
  let fDownloadUrl = '';
  let fTags = '';
  let fCard = '';
  let fSource = 'sensors';
  let fFormat = 'csv';
  let fSchemaText = 'timestamp,datetime,UTC timestamp\ndevice_id,string,Device identifier\nvalue,float,Measured value';
  let fSampleData = 'timestamp,device_id,value\n2026-04-01T10:00:00Z,unit-01,42.5';

  $: if (mode) {
    filter = 'all';
    if (!selectedModel && !selectedDataset) {
      activeModel = null;
      activeDataset = null;
    }
  }

  function formatBytes(b: number): string {
    if (!b || b <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let v = b;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v >= 10 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
  }

  function formatNum(n: number): string {
    return new Intl.NumberFormat(isAr ? 'ar' : 'en').format(n);
  }

  $: filteredModels = listModels.filter((m) => {
    if (filter !== 'all' && m.framework !== filter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.summary.toLowerCase().includes(q) ||
      m.publisher.toLowerCase().includes(q) ||
      m.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  $: filteredDatasets = listDatasets.filter((d) => {
    if (filter !== 'all' && d.source !== filter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.summary.toLowerCase().includes(q) ||
      d.publisher.toLowerCase().includes(q) ||
      d.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  function resetForm() {
    fName = '';
    fPublisher = '';
    fSummary = '';
    fVersion = 'v1.0';
    fLicense = mode === 'models' ? 'Apache-2.0' : 'CC-BY-4.0';
    fFramework = 'ollama';
    fTask = 'data-analysis';
    fBaseModel = '';
    fStage = 'production';
    fInstall = '';
    fDownloadUrl = '';
    fTags = '';
    fCard = '';
    fSource = 'sensors';
    fFormat = 'csv';
    statusErr = '';
  }

  async function copyInstall(cmd: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      copiedCmd = true;
      setTimeout(() => (copiedCmd = false), 1800);
    } catch {}
  }

  async function saveToCloud(kind: 'models' | 'datasets', slug: string) {
    if (!signedIn || busy) return;
    busy = true;
    statusErr = '';
    statusMsg = '';
    try {
      const res = await fetch(`/api/telebey/cloud/${kind}/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'save-to-cloud' })
      });
      const out = await res.json();
      if (!res.ok) {
        statusErr = out?.error || (isAr ? 'تعذّر الحفظ في Telebey Cloud.' : 'Could not save to Telebey Cloud.');
      } else {
        if (kind === 'models' && out.model) {
          activeModel = out.model;
          listModels = listModels.map((x) => (x.slug === out.model.slug ? out.model : x));
          dirtyList = true;
        }
        if (kind === 'datasets' && out.dataset) {
          activeDataset = out.dataset;
          listDatasets = listDatasets.map((x) => (x.slug === out.dataset.slug ? out.dataset : x));
          dirtyList = true;
        }
        const fileName = out.file?.name || slug;
        statusMsg = isAr
          ? `تم حفظ ${fileName} في ملفات Telebey Cloud.`
          : `Saved ${fileName} to your Telebey Cloud Files.`;
        onSavedToCloud?.(fileName);
      }
    } catch {
      statusErr = isAr ? 'تعذّر الاتصال بـ Telebey Cloud.' : 'Could not reach Telebey Cloud.';
    } finally {
      busy = false;
    }
  }

  async function trackExternalDownload(slug: string, url: string) {
    try {
      const res = await fetch(`/api/telebey/cloud/models/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'download' })
      });
      const out = await res.json();
      if (res.ok && out.model) {
        activeModel = out.model;
        listModels = listModels.map((x) => (x.slug === out.model.slug ? out.model : x));
        dirtyList = true;
      }
    } catch {}
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function submitPublish() {
    if (busy) return;
    busy = true;
    statusErr = '';
    statusMsg = '';
    try {
      const tags = fTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (mode === 'models') {
        const res = await fetch('/api/telebey/cloud/models', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: fName,
            publisher: fPublisher || undefined,
            summary: fSummary,
            framework: fFramework,
            task: fTask,
            baseModel: fBaseModel || undefined,
            version: fVersion,
            stage: fStage,
            license: fLicense,
            tags,
            installCommand: fInstall || undefined,
            downloadUrl: fDownloadUrl || undefined,
            modelCard: fCard || undefined
          })
        });
        const out = await res.json();
        if (!res.ok) {
          statusErr = out?.error || 'Could not publish model.';
        } else {
          dirtyList = true;
          listModels = [out.model, ...listModels];
          activeModel = out.model;
          publishOpen = false;
          resetForm();
          statusMsg = isAr ? 'تم نشر نموذج الذكاء الاصطناعي في Telebey Cloud.' : 'Published AI model to Telebey Cloud.';
        }
      } else {
        const schemaColumns = fSchemaText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [column = '', type = 'string', ...rest] = line.split(',');
            return { column: column.trim(), type: type.trim() || 'string', description: rest.join(',').trim() };
          })
          .filter((c) => c.column);

        const res = await fetch('/api/telebey/cloud/datasets', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: fName,
            publisher: fPublisher || undefined,
            summary: fSummary,
            source: fSource,
            format: fFormat,
            version: fVersion,
            license: fLicense,
            tags,
            schemaColumns,
            sampleData: fSampleData || undefined,
            downloadUrl: fDownloadUrl || undefined,
            datasetCard: fCard || undefined
          })
        });
        const out = await res.json();
        if (!res.ok) {
          statusErr = out?.error || 'Could not publish dataset.';
        } else {
          dirtyList = true;
          listDatasets = [out.dataset, ...listDatasets];
          activeDataset = out.dataset;
          publishOpen = false;
          resetForm();
          statusMsg = isAr ? 'تم نشر مجموعة البيانات في Telebey Cloud.' : 'Published dataset to Telebey Cloud.';
        }
      }
    } catch {
      statusErr = isAr ? 'تعذّر الاتصال بـ Telebey Cloud.' : 'Could not reach Telebey Cloud.';
    } finally {
      busy = false;
    }
  }

  async function removeItem(kind: 'models' | 'datasets', slug: string) {
    if (busy) return;
    busy = true;
    statusErr = '';
    try {
      const res = await fetch(`/api/telebey/cloud/${kind}/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      const out = await res.json();
      if (!res.ok) {
        statusErr = out?.error || 'Could not delete item.';
      } else {
        dirtyList = true;
        if (kind === 'models') {
          listModels = listModels.filter((x) => x.slug !== slug);
          activeModel = null;
        } else {
          listDatasets = listDatasets.filter((x) => x.slug !== slug);
          activeDataset = null;
        }
        statusMsg = isAr ? 'تم الحذف من السجل.' : 'Removed from catalog.';
      }
    } finally {
      busy = false;
    }
  }

  $: activeItem = mode === 'models' ? activeModel : activeDataset;
  $: canDeleteActive =
    !!activeItem &&
    signedIn &&
    (isAdmin || (activeItem.ownerId !== 'system' && activeItem.ownerId === userId));
</script>

<div class="cat-hub" class:embedded dir={isAr ? 'rtl' : 'ltr'}>
  {#if statusMsg}
    <div class="cat-banner cat-banner--ok" role="status">
      <span>{statusMsg}</span>
      {#if signedIn}
        <a href={$l('/cloud')} class="cat-banner-link">{isAr ? 'افتح الملفات' : 'Open Files'} →</a>
      {/if}
    </div>
  {/if}
  {#if statusErr}
    <div class="cat-banner cat-banner--err" role="alert">{statusErr}</div>
  {/if}

  {#if activeItem}
    <!-- Detail View (matching Platform.phylena CatalogDetailPage) -->
    <div class="cat-detail-wrap">
      {#if embedded}
        <button
          type="button"
          class="cat-back"
          on:click={() => {
            activeModel = null;
            activeDataset = null;
            statusMsg = '';
            statusErr = '';
          }}
        >
          ← {mode === 'models' ? (isAr ? 'كل النماذج' : 'All models') : (isAr ? 'كل مجموعات البيانات' : 'All datasets')}
        </button>
      {:else}
        <a href={$l(mode === 'models' ? '/cloud/models' : '/cloud/datasets')} class="cat-back">
          ← {mode === 'models' ? (isAr ? 'كل النماذج' : 'All models') : (isAr ? 'كل مجموعات البيانات' : 'All datasets')}
        </a>
      {/if}

      <div class="cat-detail-grid">
        <div class="cat-detail-main">
          <div class="cat-pills">
            {#if mode === 'models' && activeModel}
              <span class="cat-pill">{activeModel.framework}</span>
              <span class="cat-pill">{activeModel.task.replaceAll('-', ' ')}</span>
              <span class="cat-pill">{activeModel.stage}</span>
            {:else if activeDataset}
              <span class="cat-pill">{activeDataset.format.toUpperCase()}</span>
              {#if activeDataset.source !== 'other'}
                <span class="cat-pill">{activeDataset.source}</span>
              {/if}
            {/if}
          </div>

          <h1 class="cat-h1">{activeItem.name}</h1>
          <p class="cat-meta">{activeItem.publisher} · {activeItem.version}</p>
          <p class="cat-summary-lg">{activeItem.summary}</p>

          {#if mode === 'models' && activeModel}
            {#if activeModel.installCommand}
              <div class="cat-block">
                <div class="cat-block-head">
                  <h2>{isAr ? 'التثبيت' : 'Install'}</h2>
                  <button type="button" class="cat-copy-btn" on:click={() => activeModel && copyInstall(activeModel.installCommand)}>
                    {copiedCmd ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                  </button>
                </div>
                <pre class="cat-code" dir="ltr"><code>{activeModel.installCommand}</code></pre>
              </div>
            {/if}

            {#if activeModel.metrics.length}
              <div class="cat-block">
                <h2>{isAr ? 'المقاييس' : 'Metrics'}</h2>
                <div class="cat-metrics">
                  {#each activeModel.metrics as m (m.name)}
                    <div class="cat-metric-card">
                      <span>{m.name}</span>
                      <strong>{m.value}</strong>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}

            {#if activeModel.modelCard}
              <div class="cat-block">
                <h2>{isAr ? 'بطاقة النموذج' : 'Model card'}</h2>
                <div class="cat-prose">{activeModel.modelCard}</div>
              </div>
            {/if}
          {:else if activeDataset}
            {#if activeDataset.schemaColumns.length}
              <div class="cat-block">
                <h2>{isAr ? 'المخطط (Schema)' : 'Schema'}</h2>
                <div class="cat-table-wrap">
                  <table class="cat-table">
                    <thead>
                      <tr>
                        <th>{isAr ? 'العمود' : 'Column'}</th>
                        <th>{isAr ? 'النوع' : 'Type'}</th>
                        <th>{isAr ? 'الوصف' : 'Description'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each activeDataset.schemaColumns as col (col.column)}
                        <tr>
                          <td><code dir="ltr">{col.column}</code></td>
                          <td>{col.type}</td>
                          <td>{col.description}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              </div>
            {/if}

            {#if activeDataset.sampleData}
              <div class="cat-block">
                <h2>{isAr ? 'معاينة البيانات' : 'Data preview'}</h2>
                <pre class="cat-code cat-code--sample" dir="ltr"><code>{activeDataset.sampleData}</code></pre>
              </div>
            {/if}

            {#if activeDataset.datasetCard}
              <div class="cat-block">
                <h2>{isAr ? 'عن مجموعة البيانات' : 'About this dataset'}</h2>
                <div class="cat-prose">{activeDataset.datasetCard}</div>
              </div>
            {/if}
          {/if}
        </div>

        <aside class="cat-detail-side">
          <div class="cat-side-actions">
            {#if mode === 'models' && activeModel}
              {#if activeModel.downloadUrl}
                <button
                  type="button"
                  class="cat-btn-primary"
                  on:click={() => activeModel && trackExternalDownload(activeModel.slug, activeModel.downloadUrl)}
                >
                  {isAr ? 'احصل على النموذج ↗' : 'Get the model ↗'}
                </button>
              {/if}
              <a
                href={`/api/telebey/cloud/models/${encodeURIComponent(activeModel.slug)}/download`}
                class="cat-btn-ghost"
              >
                {isAr ? 'تنزيل بطاقة النموذج (.md)' : 'Download model card (.md)'}
              </a>
            {:else if activeDataset}
              <a
                href={`/api/telebey/cloud/datasets/${encodeURIComponent(activeDataset.slug)}/download`}
                class="cat-btn-primary"
              >
                {isAr ? `تنزيل البيانات (.${activeDataset.format})` : `Download dataset (.${activeDataset.format})`}
              </a>
              {#if activeDataset.downloadUrl}
                <a href={activeDataset.downloadUrl} target="_blank" rel="noopener noreferrer" class="cat-btn-ghost">
                  {isAr ? 'المصدر الخارجي ↗' : 'External source ↗'}
                </a>
              {/if}
            {/if}

            {#if signedIn}
              <button
                type="button"
                class="cat-btn-cloud"
                disabled={busy}
                on:click={() => activeItem && saveToCloud(mode, activeItem.slug)}
              >
                {busy ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ في Telebey Cloud' : 'Save to My Cloud')}
              </button>
            {:else}
              <a href={$l(`/login?next=/cloud/${mode}/${activeItem.slug}`)} class="cat-btn-cloud">
                {isAr ? 'سجّل الدخول للحفظ في Cloud' : 'Sign in to save to Cloud'}
              </a>
            {/if}

            {#if canDeleteActive}
              <button
                type="button"
                class="cat-btn-danger"
                disabled={busy}
                on:click={() => activeItem && removeItem(mode, activeItem.slug)}
              >
                {isAr ? 'حذف من السجل' : 'Delete entry'}
              </button>
            {/if}
          </div>

          <div class="cat-facts">
            {#if mode === 'models' && activeModel}
              <div><span>{isAr ? 'الإطار' : 'Framework'}</span><strong>{activeModel.framework}</strong></div>
              {#if activeModel.baseModel}<div><span>{isAr ? 'النموذج الأساسي' : 'Base model'}</span><strong>{activeModel.baseModel}</strong></div>{/if}
              <div><span>{isAr ? 'الإصدار' : 'Version'}</span><strong>{activeModel.version}</strong></div>
              <div><span>{isAr ? 'المرحلة' : 'Stage'}</span><strong>{activeModel.stage}</strong></div>
              <div><span>{isAr ? 'الرخصة' : 'License'}</span><strong>{activeModel.license}</strong></div>
              {#if activeModel.sizeBytes > 0}<div><span>{isAr ? 'الحجم' : 'Size'}</span><strong>{formatBytes(activeModel.sizeBytes)}</strong></div>{/if}
              <div><span>{isAr ? 'التنزيلات' : 'Downloads'}</span><strong>{formatNum(activeModel.downloads)}</strong></div>
            {:else if activeDataset}
              <div><span>{isAr ? 'التنسيق' : 'Format'}</span><strong>{activeDataset.format.toUpperCase()}</strong></div>
              <div><span>{isAr ? 'المصدر' : 'Source'}</span><strong>{activeDataset.source}</strong></div>
              <div><span>{isAr ? 'الإصدار' : 'Version'}</span><strong>{activeDataset.version}</strong></div>
              <div><span>{isAr ? 'الرخصة' : 'License'}</span><strong>{activeDataset.license}</strong></div>
              {#if activeDataset.rowCount > 0}<div><span>{isAr ? 'الصفوف' : 'Rows'}</span><strong>{formatNum(activeDataset.rowCount)}</strong></div>{/if}
              {#if activeDataset.columnCount > 0}<div><span>{isAr ? 'الأعمدة' : 'Columns'}</span><strong>{formatNum(activeDataset.columnCount)}</strong></div>{/if}
              {#if activeDataset.sizeBytes > 0}<div><span>{isAr ? 'الحجم' : 'Size'}</span><strong>{formatBytes(activeDataset.sizeBytes)}</strong></div>{/if}
              <div><span>{isAr ? 'التنزيلات' : 'Downloads'}</span><strong>{formatNum(activeDataset.downloads)}</strong></div>
            {/if}
          </div>

          {#if activeItem.tags.length}
            <div class="cat-pills cat-pills--mt">
              {#each activeItem.tags as tg (tg)}
                <span class="cat-pill">#{tg}</span>
              {/each}
            </div>
          {/if}
        </aside>
      </div>
    </div>
  {:else}
    <!-- List View (matching Platform.phylena CatalogListPage) -->
    <div class="cat-top">
      <div>
        {#if !embedded}
          <div class="cat-switch-row">
            <a href={$l('/cloud/models')} class="cat-tab" aria-current={mode === 'models' ? 'page' : undefined}>
              {isAr ? 'نماذج الذكاء الاصطناعي' : 'AI Models'}
            </a>
            <a href={$l('/cloud/datasets')} class="cat-tab" aria-current={mode === 'datasets' ? 'page' : undefined}>
              {isAr ? 'مجموعات البيانات' : 'Datasets'}
            </a>
            <a href={$l('/cloud')} class="cat-tab cat-tab--ghost">
              {isAr ? 'ملفات Cloud' : 'Cloud Drive'}
            </a>
          </div>
        {/if}

        <span class="cat-eyebrow">
          {mode === 'models' ? (isAr ? 'نماذج الذكاء الاصطناعي · Telebey Cloud' : 'AI MODELS · TELEBEY CLOUD') : (isAr ? 'مجموعات البيانات · Telebey Cloud' : 'DATASETS · TELEBEY CLOUD')}
        </span>
        <h2 class="cat-title">
          {mode === 'models'
            ? (isAr ? 'نماذج ذكاء اصطناعي لبياناتك' : 'AI models for your data')
            : (isAr ? 'مجموعات بيانات لأجهزة IoT وبيانات شركتك' : 'Datasets for your IoT and company data')}
        </h2>
        <p class="cat-sub">
          {mode === 'models'
            ? (isAr
                ? 'نماذج جاهزة للتشغيل لإنترنت الأشياء وأجهزة الاستشعار والتحليلات. اختر نموذجًا أو انشر نموذجك الخاص في Telebey Cloud.'
                : 'Ready-to-run models for IoT, robotics, sensors and analytics. Pick one, or publish your own into Telebey Cloud.')
            : (isAr
                ? 'بيانات حقيقية من أجهزة IoT وأجهزة الاستشعار والكاميرات والأنظمة، جاهزة للتنزيل أو الحفظ مباشرة في Telebey Cloud.'
                : 'Structured datasets from IoT devices, sensors, cameras and robotics telemetry — ready to download or save straight into Telebey Cloud.')}
        </p>
      </div>

      <div class="cat-head-cta">
        {#if signedIn}
          <button
            type="button"
            class="cat-btn-primary"
            on:click={() => {
              resetForm();
              publishOpen = true;
            }}
          >
            + {mode === 'models' ? (isAr ? 'نشر نموذج' : 'Publish model') : (isAr ? 'نشر مجموعة بيانات' : 'Publish dataset')}
          </button>
        {:else}
          <a href={$l(`/login?next=/cloud/${mode}`)} class="cat-btn-ghost">
            {isAr ? 'سجّل الدخول للنشر' : 'Sign in to publish'}
          </a>
        {/if}
      </div>
    </div>

    <div class="cat-controls">
      <input
        type="search"
        bind:value={query}
        placeholder={isAr ? 'بحث…' : 'Search models, publishers, tags…'}
        aria-label={isAr ? 'بحث' : 'Search'}
        class="cat-search"
      />
      <div class="cat-chips" role="tablist">
        {#each mode === 'models' ? MODEL_FILTERS : DATASET_FILTERS as [val, enLabel, arLabel] (val)}
          <button
            type="button"
            class="cat-chip"
            class:selected={filter === val}
            on:click={() => (filter = val)}
          >
            {isAr ? arLabel : enLabel}
          </button>
        {/each}
      </div>
    </div>

    {#if mode === 'models'}
      {#if filteredModels.length === 0}
        <p class="cat-empty">{isAr ? 'لم يتم العثور على نماذج.' : 'No models found.'}</p>
      {:else}
        <div class="cat-grid">
          {#each filteredModels as m (m.slug)}
            {#if embedded}
              <button type="button" class="cat-card" on:click={() => (activeModel = m)}>
                <div class="cat-pills">
                  <span class="cat-pill">{m.framework}</span>
                  <span class="cat-pill">{m.task.replaceAll('-', ' ')}</span>
                  <span class="cat-pill">{m.stage}</span>
                </div>
                <h3>{m.name}</h3>
                <span class="cat-card-meta">{m.publisher} · {m.version}</span>
                <p>{m.summary}</p>
                <div class="cat-card-foot">
                  <span>{m.license}</span>
                  <span>↓ {formatNum(m.downloads)}</span>
                </div>
              </button>
            {:else}
              <a href={$l(`/cloud/models/${m.slug}`)} class="cat-card">
                <div class="cat-pills">
                  <span class="cat-pill">{m.framework}</span>
                  <span class="cat-pill">{m.task.replaceAll('-', ' ')}</span>
                  <span class="cat-pill">{m.stage}</span>
                </div>
                <h3>{m.name}</h3>
                <span class="cat-card-meta">{m.publisher} · {m.version}</span>
                <p>{m.summary}</p>
                <div class="cat-card-foot">
                  <span>{m.license}</span>
                  <span>↓ {formatNum(m.downloads)}</span>
                </div>
              </a>
            {/if}
          {/each}
        </div>
      {/if}
    {:else if filteredDatasets.length === 0}
      <p class="cat-empty">{isAr ? 'لم يتم العثور على مجموعات بيانات.' : 'No datasets found.'}</p>
    {:else}
      <div class="cat-grid">
        {#each filteredDatasets as d (d.slug)}
          {#if embedded}
            <button type="button" class="cat-card" on:click={() => (activeDataset = d)}>
              <div class="cat-pills">
                <span class="cat-pill">{d.format.toUpperCase()}</span>
                {#if d.source !== 'other'}<span class="cat-pill">{d.source}</span>{/if}
              </div>
              <h3>{d.name}</h3>
              <span class="cat-card-meta">{d.publisher} · {d.version}</span>
              <p>{d.summary}</p>
              <div class="cat-card-foot">
                <span>{d.rowCount > 0 ? `${formatNum(d.rowCount)} ${isAr ? 'صف' : 'rows'}` : formatBytes(d.sizeBytes) || d.license}</span>
                <span>↓ {formatNum(d.downloads)}</span>
              </div>
            </button>
          {:else}
            <a href={$l(`/cloud/datasets/${d.slug}`)} class="cat-card">
              <div class="cat-pills">
                <span class="cat-pill">{d.format.toUpperCase()}</span>
                {#if d.source !== 'other'}<span class="cat-pill">{d.source}</span>{/if}
              </div>
              <h3>{d.name}</h3>
              <span class="cat-card-meta">{d.publisher} · {d.version}</span>
              <p>{d.summary}</p>
              <div class="cat-card-foot">
                <span>{d.rowCount > 0 ? `${formatNum(d.rowCount)} ${isAr ? 'صف' : 'rows'}` : formatBytes(d.sizeBytes) || d.license}</span>
                <span>↓ {formatNum(d.downloads)}</span>
              </div>
            </a>
          {/if}
        {/each}
      </div>
    {/if}
  {/if}

  {#if publishOpen}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
    <div class="cat-modal-bg" role="dialog" aria-modal="true" tabindex="-1" on:click={() => (publishOpen = false)}>
      <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
      <div class="cat-modal" on:click|stopPropagation>
        <div class="cat-modal-head">
          <h3>{mode === 'models' ? (isAr ? 'نشر نموذج ذكاء اصطناعي' : 'Publish AI Model') : (isAr ? 'نشر مجموعة بيانات' : 'Publish Dataset')}</h3>
          <button type="button" class="cat-modal-x" aria-label="Close" on:click={() => (publishOpen = false)}>×</button>
        </div>

        <form class="cat-form" on:submit|preventDefault={submitPublish}>
          <label>
            <span>{isAr ? 'الاسم' : 'Name'} *</span>
            <input type="text" required bind:value={fName} placeholder={mode === 'models' ? 'CA7 Robotics v2' : 'Warehouse Telemetry Q2'} />
          </label>

          <div class="cat-form-row">
            <label>
              <span>{isAr ? 'الناشر' : 'Publisher'}</span>
              <input type="text" bind:value={fPublisher} placeholder="Telebey / CA7" />
            </label>
            <label>
              <span>{isAr ? 'الإصدار' : 'Version'}</span>
              <input type="text" bind:value={fVersion} />
            </label>
          </div>

          <label>
            <span>{isAr ? 'الملخص' : 'Summary'} *</span>
            <textarea rows="2" required bind:value={fSummary} placeholder={isAr ? 'وصف مختصر…' : 'Short summary of what this model or dataset is for…'}></textarea>
          </label>

          {#if mode === 'models'}
            <div class="cat-form-row">
              <label>
                <span>{isAr ? 'الإطار' : 'Framework'}</span>
                <select bind:value={fFramework}>
                  <option value="ollama">Ollama</option>
                  <option value="pytorch">PyTorch</option>
                  <option value="tensorflow">TensorFlow</option>
                  <option value="sklearn">scikit-learn</option>
                  <option value="xgboost">XGBoost</option>
                  <option value="onnx">ONNX</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label>
                <span>{isAr ? 'المهمة' : 'Task'}</span>
                <select bind:value={fTask}>
                  <option value="data-analysis">Data analysis</option>
                  <option value="text-generation">Text generation</option>
                  <option value="vision">Computer vision</option>
                  <option value="anomaly-detection">Anomaly detection</option>
                  <option value="classification">Classification</option>
                  <option value="forecasting">Forecasting</option>
                  <option value="regression">Regression</option>
                  <option value="other">Other</option>
                </select>
              </label>
            </div>
            <div class="cat-form-row">
              <label>
                <span>{isAr ? 'النموذج الأساسي' : 'Base model'}</span>
                <input type="text" bind:value={fBaseModel} placeholder="qwen2.5:7b" />
              </label>
              <label>
                <span>{isAr ? 'الرخصة' : 'License'}</span>
                <input type="text" bind:value={fLicense} />
              </label>
            </div>
            <label>
              <span>{isAr ? 'أمر التثبيت' : 'Install command'}</span>
              <textarea rows="2" dir="ltr" bind:value={fInstall} placeholder="ollama pull qwen2.5:7b"></textarea>
            </label>
            <label>
              <span>{isAr ? 'رابط التنزيل (اختياري)' : 'Download URL (optional)'}</span>
              <input type="url" dir="ltr" bind:value={fDownloadUrl} placeholder="https://..." />
            </label>
            <label>
              <span>{isAr ? 'بطاقة النموذج' : 'Model card'}</span>
              <textarea rows="3" bind:value={fCard}></textarea>
            </label>
          {:else}
            <div class="cat-form-row">
              <label>
                <span>{isAr ? 'المصدر' : 'Source'}</span>
                <select bind:value={fSource}>
                  <option value="sensors">Sensors</option>
                  <option value="cameras">Cameras</option>
                  <option value="logs">Logs</option>
                  <option value="business">Business</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label>
                <span>{isAr ? 'التنسيق' : 'Format'}</span>
                <select bind:value={fFormat}>
                  <option value="csv">CSV</option>
                  <option value="jsonl">JSONL</option>
                  <option value="json">JSON</option>
                  <option value="parquet">Parquet</option>
                  <option value="images">Images</option>
                  <option value="other">Other</option>
                </select>
              </label>
            </div>
            <label>
              <span>{isAr ? 'الأعمدة (column,type,description لكل سطر)' : 'Schema columns (column,type,description per line)'}</span>
              <textarea rows="3" dir="ltr" bind:value={fSchemaText}></textarea>
            </label>
            <label>
              <span>{isAr ? 'بيانات العينة (CSV / JSONL)' : 'Sample data (CSV / JSONL)'}</span>
              <textarea rows="4" dir="ltr" bind:value={fSampleData}></textarea>
            </label>
          {/if}

          <label>
            <span>{isAr ? 'الوسوم (مفصولة بفاصلة)' : 'Tags (comma-separated)'}</span>
            <input type="text" bind:value={fTags} placeholder="robotics, 5g, iot" />
          </label>

          <div class="cat-form-foot">
            <button type="button" class="cat-btn-ghost" on:click={() => (publishOpen = false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" class="cat-btn-primary" disabled={busy}>
              {busy ? (isAr ? 'جارٍ النشر…' : 'Publishing…') : (isAr ? 'نشر في Cloud' : 'Publish to Cloud')}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}
</div>

<style>
  .cat-hub {
    color: #131416;
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
  }
  .cat-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1.1rem;
    border-radius: 12px;
    margin-bottom: 1.25rem;
    font-size: 0.92rem;
    font-weight: 500;
  }
  .cat-banner--ok {
    background: #ecfdf3;
    border: 1px solid #abefc6;
    color: #067647;
  }
  .cat-banner--err {
    background: #fef3f2;
    border: 1px solid #fecdca;
    color: #b42318;
  }
  .cat-banner-link {
    color: #0a57ae;
    font-weight: 700;
    text-decoration: none;
  }

  .cat-switch-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 1.25rem;
  }
  .cat-tab {
    display: inline-flex;
    align-items: center;
    padding: 0.45rem 0.95rem;
    border-radius: 999px;
    font-size: 0.88rem;
    font-weight: 600;
    color: #4b5563;
    background: #f3f4f6;
    text-decoration: none;
  }
  .cat-tab[aria-current='page'] {
    background: #131416;
    color: #ffffff;
  }
  .cat-tab--ghost {
    background: transparent;
    border: 1px solid #e5e7eb;
  }

  .cat-top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.25rem;
    margin-bottom: 1.5rem;
  }
  .cat-eyebrow {
    display: inline-block;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.09em;
    color: #1e56ff;
    margin-bottom: 0.45rem;
  }
  .cat-title {
    margin: 0;
    font-size: clamp(1.65rem, 3.2vw, 2.35rem);
    line-height: 1.12;
    font-weight: 600;
    letter-spacing: -0.03em;
    color: #131416;
  }
  .cat-sub {
    margin: 0.6rem 0 0;
    max-width: 40rem;
    font-size: 0.96rem;
    line-height: 1.55;
    color: #586069;
  }

  .cat-controls {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    margin-bottom: 1.75rem;
  }
  .cat-search {
    width: 100%;
    max-width: 26rem;
    height: 2.7rem;
    padding: 0 0.95rem;
    border-radius: 12px;
    border: 1px solid #e4e6ea;
    background: #ffffff;
    font: inherit;
    font-size: 0.92rem;
    color: #131416;
  }
  .cat-search:focus {
    outline: none;
    border-color: #1e56ff;
  }
  .cat-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .cat-chip {
    padding: 0.42rem 0.9rem;
    border-radius: 999px;
    border: 1px solid #e4e6ea;
    background: #ffffff;
    color: #4b5563;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
  }
  .cat-chip.selected {
    background: #131416;
    border-color: #131416;
    color: #ffffff;
  }

  .cat-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 1rem;
  }
  .cat-card {
    display: flex;
    flex-direction: column;
    text-align: start;
    border: 1px solid #eceef2;
    border-radius: 16px;
    padding: 1.25rem;
    background: #f4f5f7;
    color: inherit;
    text-decoration: none;
    font: inherit;
    cursor: pointer;
    transition: background-color 150ms ease, border-color 150ms ease, transform 150ms ease;
  }
  .cat-card:hover {
    background: #eceef2;
    border-color: #d6dbe4;
    transform: translateY(-2px);
  }
  .cat-card h3 {
    margin: 0.85rem 0 0.15rem;
    font-size: 1.08rem;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: #131416;
  }
  .cat-card-meta {
    font-size: 0.78rem;
    color: #7c818c;
  }
  .cat-card p {
    margin: 0.65rem 0 1.1rem;
    flex: 1;
    font-size: 0.85rem;
    line-height: 1.55;
    color: #586069;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .cat-card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.78rem;
    color: #586069;
    border-top: 1px solid rgba(0, 0, 0, 0.06);
    padding-top: 0.75rem;
  }

  .cat-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .cat-pills--mt {
    margin-top: 1rem;
  }
  .cat-pill {
    display: inline-block;
    padding: 0.18rem 0.55rem;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid #e4e6ea;
    font-size: 0.7rem;
    font-weight: 600;
    color: #4b5563;
  }

  .cat-empty {
    padding: 2.5rem;
    text-align: center;
    color: #7c818c;
    background: #f4f5f7;
    border-radius: 14px;
  }

  /* Detail View */
  .cat-back {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    border: 0;
    background: transparent;
    padding: 0;
    margin-bottom: 1.25rem;
    font: inherit;
    font-size: 0.86rem;
    font-weight: 600;
    color: #586069;
    text-decoration: none;
    cursor: pointer;
  }
  .cat-back:hover {
    color: #131416;
  }
  .cat-detail-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 290px;
    gap: 2rem;
    align-items: start;
  }
  @media (max-width: 900px) {
    .cat-detail-grid {
      grid-template-columns: 1fr;
    }
  }
  .cat-h1 {
    margin: 0.85rem 0 0.3rem;
    font-size: clamp(1.8rem, 3.6vw, 2.6rem);
    line-height: 1.1;
    font-weight: 600;
    letter-spacing: -0.03em;
  }
  .cat-meta {
    margin: 0;
    font-size: 0.86rem;
    color: #7c818c;
  }
  .cat-summary-lg {
    margin: 1rem 0 0;
    font-size: 0.98rem;
    line-height: 1.65;
    color: #4b5563;
  }
  .cat-block {
    margin-top: 2rem;
  }
  .cat-block h2 {
    margin: 0 0 0.7rem;
    font-size: 0.92rem;
    font-weight: 700;
    color: #131416;
  }
  .cat-block-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.55rem;
  }
  .cat-block-head h2 {
    margin: 0;
  }
  .cat-copy-btn {
    padding: 0.25rem 0.65rem;
    border-radius: 7px;
    border: 1px solid #e4e6ea;
    background: #ffffff;
    font: inherit;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }
  .cat-code {
    margin: 0;
    padding: 0.95rem 1.1rem;
    border-radius: 12px;
    background: #171717;
    color: #f5f5f5;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.82rem;
    line-height: 1.55;
    overflow-x: auto;
  }
  .cat-code--sample {
    max-height: 260px;
  }
  .cat-metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  .cat-metric-card {
    padding: 0.9rem 1.1rem;
    border-radius: 12px;
    background: #f4f5f7;
    min-width: 130px;
  }
  .cat-metric-card span {
    display: block;
    font-size: 0.72rem;
    color: #7c818c;
  }
  .cat-metric-card strong {
    display: block;
    margin-top: 0.2rem;
    font-size: 1.25rem;
    font-weight: 600;
    color: #131416;
  }
  .cat-table-wrap {
    overflow-x: auto;
    border-radius: 12px;
    border: 1px solid #eceef2;
    background: #f8f9fb;
  }
  .cat-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.84rem;
  }
  .cat-table th,
  .cat-table td {
    padding: 0.7rem 0.9rem;
    text-align: start;
    border-bottom: 1px solid #eceef2;
  }
  .cat-table th {
    font-size: 0.75rem;
    color: #7c818c;
    font-weight: 600;
  }
  .cat-table tbody tr:last-child td {
    border-bottom: 0;
  }
  .cat-prose {
    white-space: pre-line;
    font-size: 0.92rem;
    line-height: 1.7;
    color: #4b5563;
  }

  .cat-side-actions {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    margin-bottom: 1rem;
  }
  .cat-btn-primary,
  .cat-btn-cloud,
  .cat-btn-ghost,
  .cat-btn-danger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    min-height: 2.6rem;
    padding: 0.55rem 1rem;
    border-radius: 10px;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .cat-btn-primary {
    background: #131416;
    color: #ffffff;
  }
  .cat-btn-primary:hover {
    opacity: 0.9;
  }
  .cat-btn-cloud {
    background: #1e56ff;
    color: #ffffff;
  }
  .cat-btn-cloud:hover {
    opacity: 0.92;
  }
  .cat-btn-ghost {
    background: #ffffff;
    border-color: #d6dbe4;
    color: #131416;
  }
  .cat-btn-ghost:hover {
    background: #f4f5f7;
  }
  .cat-btn-danger {
    background: #fef3f2;
    border-color: #fecdca;
    color: #b42318;
  }
  .cat-facts {
    border-radius: 14px;
    border: 1px solid #eceef2;
    background: #ffffff;
    padding: 0.9rem 1.1rem;
  }
  .cat-facts > div {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.45rem 0;
    font-size: 0.84rem;
    border-bottom: 1px solid #f2f4f7;
  }
  .cat-facts > div:last-child {
    border-bottom: 0;
  }
  .cat-facts span {
    color: #7c818c;
  }
  .cat-facts strong {
    font-weight: 600;
    color: #131416;
  }

  /* Modal */
  .cat-modal-bg {
    position: fixed;
    inset: 0;
    z-index: 80;
    background: rgba(15, 23, 42, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }
  .cat-modal {
    width: 100%;
    max-width: 560px;
    max-height: 90vh;
    overflow-y: auto;
    border-radius: 16px;
    background: #ffffff;
    padding: 1.5rem;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
  }
  .cat-modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
  }
  .cat-modal-head h3 {
    margin: 0;
    font-size: 1.15rem;
  }
  .cat-modal-x {
    border: 0;
    background: transparent;
    font-size: 1.5rem;
    line-height: 1;
    cursor: pointer;
    color: #586069;
  }
  .cat-form {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  .cat-form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  @media (max-width: 520px) {
    .cat-form-row {
      grid-template-columns: 1fr;
    }
  }
  .cat-form label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: #374151;
  }
  .cat-form input,
  .cat-form select,
  .cat-form textarea {
    width: 100%;
    padding: 0.55rem 0.75rem;
    border-radius: 10px;
    border: 1px solid #d6dbe4;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 400;
    color: #131416;
    background: #ffffff;
  }
  .cat-form-foot {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
    margin-top: 0.5rem;
  }
</style>
