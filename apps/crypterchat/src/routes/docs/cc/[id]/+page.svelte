<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let filter = '';
  $: filteredDocs = filter.trim()
    ? data.catalog.filter(
        (d) =>
          d.title.toLowerCase().includes(filter.trim().toLowerCase()) ||
          d.slug.toLowerCase().includes(filter.trim().toLowerCase()) ||
          d.category.toLowerCase().includes(filter.trim().toLowerCase())
      )
    : data.catalog;

  $: currentIndex = data.catalog.findIndex((d) => d.id === data.doc.id);
  $: prevDoc = currentIndex > 0 ? data.catalog[currentIndex - 1] : null;
  $: nextDoc = currentIndex >= 0 && currentIndex < data.catalog.length - 1 ? data.catalog[currentIndex + 1] : null;
</script>

<svelte:head>
  <title>Docu #{data.doc.id} — {data.doc.title} | CrypterChat</title>
  <meta name="description" content={`CrypterChat technical documentation: ${data.doc.title}.`} />
</svelte:head>

<div class="docu-layout">
  <aside class="docu-sidebar" aria-label="Documentation navigation">
    <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 10px;">
      CrypterChat Docu
    </div>

    <input
      type="search"
      class="cc-input"
      style="padding: 8px 11px; font-size: 13px; margin-bottom: 14px;"
      placeholder="Filter docs..."
      bind:value={filter}
    />

    <nav style="display: grid; gap: 4px;">
      {#each filteredDocs as item}
        <a href={`/docs/cc/${item.id}`} class="docu-nav-item" class:active={item.id === data.doc.id}>
          <span>{item.title}</span>
          <span style="font-size: 11px; opacity: 0.6;">#{item.id}</span>
        </a>
      {/each}
    </nav>

    <div style="margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--line); display: grid; gap: 6px; font-size: 13px;">
      <a href="/docs" class="docu-nav-item">Self-Hosted Server Guide ↗</a>
      <a href="/explorer" class="docu-nav-item">CDCI X11 Explorer ↗</a>
      <a href="/api/key" class="docu-nav-item">Server Hub &amp; API Keys ↗</a>
    </div>
  </aside>

  <article style="min-width: 0;">
    <div style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #64748b; margin-bottom: 14px;">
      <span class="tag-chip">{data.doc.category}</span>
      <span>Docu #{data.doc.id}</span>
      <span>·</span>
      <code style="font-family: var(--font-mono);">{data.doc.file}</code>
    </div>

    {#if data.toc.length > 0}
      <div class="dash-panel" style="padding: 14px 18px; margin-bottom: 24px;">
        <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 8px;">
          On this page
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px 16px; font-size: 13px;">
          {#each data.toc as heading}
            <a href={`#${heading.id}`} style="color: #1a73e8; font-weight: 500;">{heading.text}</a>
          {/each}
        </div>
      </div>
    {/if}

    <div class="cc-prose">
      {@html data.html}
    </div>

    <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap;">
      {#if prevDoc}
        <a href={`/docs/cc/${prevDoc.id}`} class="cc-btn cc-btn--soft">← #{prevDoc.id} {prevDoc.title}</a>
      {:else}
        <span></span>
      {/if}
      {#if nextDoc}
        <a href={`/docs/cc/${nextDoc.id}`} class="btn btn-primary">#{nextDoc.id} {nextDoc.title} →</a>
      {/if}
    </div>
  </article>
</div>
