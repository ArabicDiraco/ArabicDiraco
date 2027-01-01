<script lang="ts">
  import ExplorerShell from '$lib/components/explorer/ExplorerShell.svelte';
  import RecordList from '$lib/components/explorer/RecordList.svelte';
  import BlockList from '$lib/components/explorer/BlockList.svelte';
  import { EXPLORER_BASE } from '$lib/components/explorer/explorerFormat';
  import type { ExplorerBlock, ExplorerRecord } from '$lib/server/chatscan';
  import type { PageData } from './$types';

  export let data: PageData;

  $: recordResults = data.result.results
    .filter((item): item is { type: 'record'; url: string; record: ExplorerRecord } => item.type === 'record')
    .map((item) => item.record);

  $: blockResults = data.result.results
    .filter((item): item is { type: 'block'; url: string; block: ExplorerBlock } => item.type === 'block')
    .map((item) => item.block);

  $: kindLabels = {
    'record-ref': 'Record reference',
    'record-hash': 'Record hash',
    'block-hash': 'Block hash',
    channel: 'Conversation channel',
    'anchor-txid': 'Anchor transaction',
    number: 'Block height / record ID',
    empty: 'Enter a query',
    unsupported: 'Unrecognized format'
  } as Record<string, string>;
</script>

<svelte:head>
  <title>{data.result.query ? `Search "${data.result.query}"` : 'Search'} | TeleChain Explorer | Telebey</title>
  <meta name="description" content="Look up encrypted communication records, X11 blocks, channel hashes, or heights on TeleChain Block Explorer." />
</svelte:head>

<ExplorerShell
  status={data.status}
  title={data.result.query ? `Results for "${data.result.query}"` : 'Search TeleChain'}
  subtitle="Match type: {kindLabels[data.result.kind] ?? data.result.kind}"
  searchValue={data.result.query}
  breadcrumbs={[{ label: 'Search' }]}
  compact
/>

<section class="ex-page-sec">
  <div class="tb-container">
    {#if data.result.results.length === 0}
      <div class="ex-empty-card">
        <h2>{data.result.query ? 'Nothing matched that query' : 'Search by reference, hash, or height'}</h2>
        <p>
          Try a full record reference (<code>{'{HASH}/{ID}'}</code>), a 64-character X11 record hash, block hash, or channel hash, a block height (like <code>1</code>), or a numeric record ID.
        </p>
        <div class="ex-quick-samples">
          <a href="{EXPLORER_BASE}/search?q=1" class="btn btn--soft btn--small">Try query: 1</a>
          <a href="{EXPLORER_BASE}/blocks" class="btn btn--soft btn--small">Browse all blocks</a>
        </div>
      </div>
    {:else}
      <div class="ex-results-stack">
        {#if recordResults.length > 0}
          <div class="ex-panel">
            <div class="ex-panel-head">
              <h2>
                {data.result.kind === 'channel'
                  ? 'Records in this channel'
                  : `Matching records (${recordResults.length})`}
              </h2>
            </div>
            <RecordList records={recordResults} />
          </div>
        {/if}

        {#if blockResults.length > 0}
          <div class="ex-panel">
            <div class="ex-panel-head">
              <h2>Matching blocks ({blockResults.length})</h2>
            </div>
            <BlockList blocks={blockResults} />
          </div>
        {/if}
      </div>
    {/if}
  </div>
</section>

<style>
  .ex-page-sec {
    padding-block: clamp(1.75rem, 3.5vw, 2.75rem) clamp(3rem, 6vw, 4.75rem);
    background: #ffffff;
  }

  .ex-empty-card {
    padding: clamp(2rem, 4vw, 3rem);
    border: 0;
    border-radius: var(--r-m);
    background: #f8fafd;
    display: grid;
    gap: 0.75rem;
    max-width: 44rem;
  }

  .ex-empty-card h2 {
    font-size: 1.45rem;
  }

  .ex-empty-card p {
    color: var(--muted);
    line-height: 1.6;
  }

  .ex-empty-card code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.88em;
    padding: 0.1rem 0.35rem;
    border-radius: 5px;
    background: var(--pale);
    color: var(--ink);
  }

  .ex-quick-samples {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-top: 0.35rem;
  }

  .ex-results-stack {
    display: grid;
    gap: 1.5rem;
  }

  .ex-panel {
    border: 0;
    border-radius: var(--r-m);
    background: #ffffff;
    overflow: hidden;
  }

  .ex-panel-head {
    padding: 1.15rem 1.25rem 0.75rem;
    border-bottom: 0;
  }

  .ex-panel-head h2 {
    font-size: 1.25rem;
  }
</style>
