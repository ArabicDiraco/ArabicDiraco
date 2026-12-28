<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import MessageForm from '$components/common/MessageForm.svelte';
  import Sticker from '$components/common/Sticker.svelte';
  import { TOPICS, pieces, plainAnswer } from '$lib/support/questions';

  export let data;
  export let form;

  let query = '';
  let topic = '';
  let about = data.about;

  $: words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  $: found = data.questions.filter((item) => {
    if (topic && item.topic !== topic) return false;
    const text = `${item.q} ${plainAnswer(item.a)} ${TOPICS.find((t) => t.key === item.topic)?.name ?? ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });

  const stateText = { ok: 'Works', down: 'Not working right now', off: 'Not yet' } as const;
</script>

<SeoHead
  title="Help — Arabic Diraco"
  description="Answers to questions about Arabic Diraco: news, radio, podcasts, prices, practice investing, HomeNet, Diraco Pay and your data. Or write to us."
  schema={{
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: data.questions.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: plainAnswer(item.a) }
    }))
  }}
/>

<div class="au-page">
  <header class="head">
    <div>
      <h1 class="au-hero-big">Help</h1>
      <p class="lead">Look up your question, or <a href="#write">write to us</a>.</p>
    </div>
    <Sticker name="hello" size="clamp(6.5rem, 16vw, 9rem)" />
  </header>

  <label class="search">
    <span class="sr-only">Search the questions</span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
    <input type="search" bind:value={query} placeholder="For example: saved, gold, app" />
  </label>

  <div class="ad-chips" role="group" aria-label="Subject">
    <button type="button" class="ad-chip" class:active={!topic} aria-pressed={!topic} on:click={() => (topic = '')}>All</button>
    {#each TOPICS as t (t.key)}
      <button type="button" class="ad-chip" class:active={topic === t.key} aria-pressed={topic === t.key} on:click={() => (topic = topic === t.key ? '' : t.key)}>{t.name}</button>
    {/each}
  </div>

  <section class="questions" aria-label="Questions">
    <p class="sr-only" role="status">{found.length} {found.length === 1 ? 'question' : 'questions'}</p>
    {#each found as item (item.q)}
      <details>
        <summary>
          <span>{item.q}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <p>{#each pieces(item.a) as piece}{#if piece.href}<a href={piece.href}>{piece.text}</a>{:else}{piece.text}{/if}{/each}</p>
      </details>
    {:else}
      <p class="mk-empty"><strong>We have no answer to that here</strong><a href="#write">Ask us</a>, and we answer by email.</p>
    {/each}
  </section>

  <div class="two">
    <section id="write" class="write" aria-labelledby="write-h">
      <h2 class="au-section-title" id="write-h">Write to us</h2>
      <p>You get a number for your message straight away, and our answer by email.</p>
      <MessageForm action="/support" topic="support" {form} askPhone={false} submitLabel="Send" let:values>
        <label class="ad-field">
          <span>What is it about?</span>
          <select class="ad-input" name="about" value={values.about ?? about} on:change={(e) => (about = e.currentTarget.value)} required>
            <option value="" disabled>Choose a subject</option>
            {#each TOPICS as t (t.key)}<option value={t.key}>{t.about}</option>{/each}
            <option value="other">Something else</option>
          </select>
        </label>
        {#if about === 'site' || about === 'news' || about === 'listen'}
          <label class="ad-field">
            <span>Which page, if you know</span>
            <input class="ad-input" name="page" maxlength="300" placeholder="For example: /markets" value={values.page ?? data.from} />
          </label>
        {/if}
      </MessageForm>
    </section>

    <section class="status" aria-labelledby="status-h">
      <h2 class="au-section-title" id="status-h">What works right now</h2>
      {#await data.status}
        <p class="mk-note" role="status">Checking…</p>
      {:then status}
        {#if status}
          <ul>
            {#each status.parts as part (part.name)}
              <li>
                <span class="dot {part.state}" aria-hidden="true"></span>
                <span class="part">
                  <strong>{part.name}</strong>
                  {#if part.note}<small>{part.note}</small>{/if}
                </span>
                <span class="state {part.state}">{stateText[part.state]}</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="mk-note">We couldn’t check that just now.</p>
        {/if}
      {/await}
    </section>
  </div>
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
  }

  .head > div {
    flex: 1;
    min-width: 0;
  }

  .lead {
    margin: 0.75rem 0 0;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  a {
    color: var(--ad-palm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .search {
    position: relative;
    display: block;
    margin-top: 1.25rem;
  }

  .search svg {
    position: absolute;
    left: 1rem;
    top: 50%;
    translate: 0 -50%;
    color: var(--ad-muted);
    pointer-events: none;
  }

  .search input {
    width: 100%;
    height: 3rem;
    padding: 0 1rem 0 2.75rem;
    border: 0;
    border-radius: 999px;
    background: #ffffff;
    box-shadow: var(--shadow-md);
    font: inherit;
    font-size: 1rem;
    color: var(--ad-ink);
  }

  .search input:focus {
    outline: none;
    box-shadow: 0 0 0 4px rgba(18, 20, 23, 0.08), var(--shadow-md);
  }

  .ad-chips {
    margin-top: 1.25rem;
  }

  .questions {
    margin-top: 1.25rem;
    border-radius: 1.125rem;
    background: #ffffff;
    box-shadow: var(--shadow-md);
    overflow: hidden;
  }

  details + details {
    border-top: 1px solid var(--ad-line);
  }

  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.0625rem 1.25rem;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    line-height: 1.4;
    color: var(--ad-ink);
    list-style: none;
    cursor: pointer;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary:hover {
    background: var(--ad-band);
  }

  summary svg {
    flex: none;
    color: var(--ad-muted);
    transition: rotate 0.15s ease;
  }

  details[open] summary svg {
    rotate: 180deg;
  }

  details p {
    margin: 0;
    padding: 0 1.25rem 1.25rem;
    max-width: 46rem;
    line-height: 1.65;
    color: var(--ad-text);
  }

  .two {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    align-items: start;
    gap: 3rem;
    margin-top: 3.5rem;
  }

  .write {
    scroll-margin-top: 5.5rem;
  }

  .write > p {
    margin: 0.5rem 0 1.25rem;
    color: var(--ad-muted);
  }

  .status ul {
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }

  .status li {
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    padding: 0.75rem 0;
    border-top: 1px solid var(--ad-line);
  }

  .dot {
    flex: none;
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 50%;
    background: #b9bdc6;
  }

  .dot.ok {
    background: #2e9e63;
  }

  .dot.down {
    background: var(--ad-error);
  }

  .part {
    flex: 1;
    min-width: 0;
    display: grid;
  }

  .part strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .part small {
    font-size: 0.8125rem;
    line-height: 1.45;
    color: var(--ad-muted);
  }

  .state {
    flex: none;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .state.ok {
    color: var(--ad-success);
  }

  .state.down {
    color: var(--ad-error);
  }

  @media (max-width: 860px) {
    .two {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.5rem;
      margin-top: 2.5rem;
    }
  }

  @media (max-width: 640px) {
    .questions {
      margin-inline: calc(-1 * var(--gutter));
      border-radius: 0;
      box-shadow: none;
      border-block: 1px solid var(--ad-line);
    }
  }
</style>
