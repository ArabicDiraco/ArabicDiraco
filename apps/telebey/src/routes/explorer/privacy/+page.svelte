<script lang="ts">
  import ExplorerShell from '$lib/components/explorer/ExplorerShell.svelte';
  import { EXPLORER_BASE, formatBytes } from '$lib/components/explorer/explorerFormat';
  import type { PageData } from './$types';

  export let data: PageData;

  const indexedFields = [
    { key: 'Explorer reference', desc: '{HASH}/{ID-number}, derived deterministically from the X11 record hash.' },
    { key: 'Ciphertext digest', desc: 'A 64-character cryptographic digest computed on the client after encryption.' },
    { key: 'Ciphertext size', desc: 'Exact byte length of the encrypted communication envelope.' },
    { key: 'Protocol', desc: 'Transport protocol identifier (C7, C7G, ETH, X11).' },
    { key: 'Channel hash', desc: 'Optional opaque 64-char channel digest.' },
    { key: 'Fee & timestamps', desc: 'Optional fee, client version, received time, and block confirmation time.' }
  ];

  const refusedFields = [
    { key: 'Communication content', desc: 'Any plaintext or raw payload field is rejected with HTTP 400 before indexing.' },
    { key: 'Attachments & media', desc: 'Never accepted or stored in any form.' },
    { key: 'Account identities', desc: 'No usernames, phone numbers, email addresses, or device IDs.' },
    { key: 'Encryption keys', desc: 'Keys remain strictly on end-user devices and never leave client software.' }
  ];
</script>

<svelte:head>
  <title>Privacy & X11 Architecture | TeleChain Explorer | Telebey</title>
  <meta
    name="description"
    content="Exact metadata indexed by the TeleChain Block Explorer, everything refused at ingest, and the 11-round X11 hash specification."
  />
</svelte:head>

<ExplorerShell
  status={data.status}
  title="Privacy & X11 Architecture"
  subtitle="TeleChain accepts a strict schema of verification metadata only. Requests carrying communication payloads are refused before touching storage."
  breadcrumbs={[{ label: 'Privacy & X11' }]}
  compact
/>

<section class="ex-page-sec">
  <div class="tb-container">
    <div class="ex-two-col">
      <div class="ex-panel">
        <div class="ex-panel-head">
          <h2>Indexed for every record</h2>
          <p class="ex-panel-sub">Verifiable proof without disclosing content</p>
        </div>
        <dl class="ex-def-list">
          {#each indexedFields as item}
            <div class="ex-def-row">
              <dt>{item.key}</dt>
              <dd>{item.desc}</dd>
            </div>
          {/each}
        </dl>
      </div>

      <div class="ex-panel ex-panel--refuse">
        <div class="ex-panel-head">
          <h2>Never accepted, never stored</h2>
          <p class="ex-panel-sub">Enforced at the API validation layer</p>
        </div>
        <dl class="ex-def-list">
          {#each refusedFields as item}
            <div class="ex-def-row">
              <dt>{item.key}</dt>
              <dd>{item.desc}</dd>
            </div>
          {/each}
        </dl>
      </div>
    </div>

    {#if data.algorithm?.rounds?.length}
      <div class="ex-panel ex-block-gap">
        <div class="ex-panel-head ex-panel-head--row">
          <div>
            <h2>X11 11-round hashing pipeline</h2>
            <p class="ex-panel-sub">{data.algorithm.note}</p>
          </div>
          <a href="{EXPLORER_BASE}/api/v1/algorithm" target="_blank" rel="noopener noreferrer" class="btn btn--soft btn--small">
            Algorithm JSON
          </a>
        </div>

        <ol class="ex-rounds-grid">
          {#each data.algorithm.rounds as round}
            <li class="ex-round-tile">
              <span class="ex-round-num">Round {round.order}</span>
              <strong>{round.slot}</strong>
              <span class="ex-round-digest">{round.digest}</span>
            </li>
          {/each}
        </ol>
      </div>
    {/if}

    <div class="ex-panel ex-block-gap">
      <div class="ex-panel-head">
        <h2>Protocol payload ceilings</h2>
        <p class="ex-panel-sub">Maximum encrypted envelope sizes accepted per transport protocol</p>
      </div>

      <dl class="ex-proto-grid">
        {#each data.status.protocols as proto}
          <div class="ex-proto-tile">
            <dt>{proto.label}</dt>
            <dd>
              <span class="ex-proto-id">{proto.id}</span>
              <span>Up to {formatBytes(proto.maxCiphertextBytes)}</span>
            </dd>
          </div>
        {/each}
      </dl>
    </div>
  </div>
</section>

<style>
  .ex-page-sec {
    padding-block: clamp(1.75rem, 3.5vw, 2.75rem) clamp(3rem, 6vw, 4.75rem);
    background: #ffffff;
  }

  .ex-two-col {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .ex-block-gap {
    margin-top: 1.5rem;
  }

  .ex-panel {
    border: 0;
    border-radius: var(--r-m);
    background: #f8fafd;
    overflow: hidden;
  }

  .ex-panel--refuse {
    background: #f8fafd;
  }

  .ex-panel-head {
    padding: 1.15rem 1.25rem 0.75rem;
    border-bottom: 0;
  }

  .ex-panel-head--row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem 1rem;
  }

  .ex-panel-head h2 {
    font-size: 1.25rem;
  }

  .ex-panel-sub {
    margin-top: 0.25rem;
    font-size: 0.9rem;
    color: var(--muted);
    max-width: 48rem;
  }

  .ex-def-list {
    margin: 0;
    display: grid;
  }

  .ex-def-row {
    padding: 0.85rem 1.25rem;
    border-top: 0;
    display: grid;
    gap: 0.2rem;
  }

  .ex-def-row:first-child {
    border-top: 0;
  }

  .ex-def-row dt {
    font-weight: 700;
    color: var(--ink);
    font-size: 0.95rem;
  }

  .ex-def-row dd {
    margin: 0;
    color: var(--muted);
    font-size: 0.9rem;
  }

  .ex-rounds-grid {
    margin: 0;
    padding: 1.25rem;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.75rem;
  }

  .ex-round-tile {
    padding: 0.85rem 0.95rem;
    border: 0;
    border-radius: 10px;
    background: #ffffff;
    display: grid;
    gap: 0.18rem;
  }

  .ex-round-num {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--muted);
  }

  .ex-round-tile strong {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.95rem;
    color: var(--ink);
  }

  .ex-round-digest {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.78rem;
    color: var(--deep);
  }

  .ex-proto-grid {
    margin: 0;
    padding: 1.25rem;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 0.85rem;
  }

  .ex-proto-tile {
    padding: 0.95rem 1.05rem;
    border: 0;
    border-radius: 10px;
    background: #ffffff;
    display: grid;
    gap: 0.35rem;
  }

  .ex-proto-tile dt {
    font-weight: 700;
    color: var(--ink);
    font-size: 0.96rem;
  }

  .ex-proto-tile dd {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.88rem;
    color: var(--muted);
  }

  .ex-proto-id {
    padding: 0.1rem 0.45rem;
    border-radius: 6px;
    background: var(--pale);
    color: var(--ink);
    font-weight: 700;
    font-size: 0.78rem;
  }

  @media (max-width: 820px) {
    .ex-two-col {
      grid-template-columns: 1fr;
    }
  }
</style>
