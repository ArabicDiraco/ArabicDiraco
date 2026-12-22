<script lang="ts">
  import { count, href, t } from '$lib/i18n/stores';
  import Icon from '$lib/components/Icon.svelte';
  import { normalizeSearch } from '$lib/i18n';

  export let data;

  let query = '';
  let selectedTopic = 'all';
  let openFaq: number | null = 0;

  const TOPICS = [
    {
      key: 'buying',
      title: 'Buying & Acquisitions',
      desc: 'Private tours, title deed verification, escrow steps, and making an offer.'
    },
    {
      key: 'leasing',
      title: 'Leasing & Relocation',
      desc: 'Ejari registration, corporate leases, deposits, and move-in checklists.'
    },
    {
      key: 'listing',
      title: 'Listing & Advisor Onboarding',
      desc: 'How verified owners and brokers publish and manage properties on HomeNet.'
    },
    {
      key: 'visa',
      title: 'UAE Golden Visa & Legal',
      desc: 'Property value thresholds, freehold zones, and cross-border ownership rules.'
    },
    {
      key: 'commercial',
      title: 'Commercial & DIFC Floors',
      desc: 'Grade-A offices, shell-and-core fit-outs, and regional headquarters leasing.'
    },
    {
      key: 'desk',
      title: 'Private Advisory Desk',
      desc: 'Off-market portfolios, family office mandates, and direct advisor verification.'
    }
  ];

  const FAQS = [
    {
      topic: 'buying',
      q: 'How do I book a private viewing with a HomeNet advisor?',
      a: 'Open any property listing on HomeNet and complete the "Schedule a viewing" form on the right side of the page, or contact the listing advisor directly via their profile. Your inquiry is routed immediately to the verified advisor and tracked in HomeNet.'
    },
    {
      topic: 'listing',
      q: 'Who can list a property on HomeNet (homenet.ae)?',
      a: 'Signed-in Arabic Diraco members, verified property owners, and licensed real estate advisors can submit listings. Sign in to unlock the List button, submit property details and photography, and our desk reviews listings for accuracy.'
    },
    {
      topic: 'listing',
      q: 'How do advisors get verified on HomeNet Dubai?',
      a: 'Advisors submit their Dubai RERA / DLD brokerage licence to our Dubai Desk at desk@homenet.ae. Once approved in Admin, your profile receives the Verified badge and direct lead routing across Dubai.'
    },
    {
      topic: 'visa',
      q: 'Which Dubai properties qualify for the UAE 10-Year Golden Visa?',
      a: 'Freehold residential properties in Dubai valued at AED 2,000,000 or above generally qualify, including mortgaged properties with a UAE bank NOC. Speak with a HomeNet Dubai advisor for current Dubai Land Department steps.'
    },
    {
      topic: 'leasing',
      q: 'What documents are required for long-term leasing in Dubai?',
      a: 'Tenants typically provide passport, Emirates ID, residency visa copy, and agreed AED cheque or transfer schedule. HomeNet Dubai advisors handle tenancy contracts and Ejari registration.'
    },
    {
      topic: 'desk',
      q: 'Can HomeNet source off-market Dubai villas or DIFC commercial floors?',
      a: 'Yes. Contact our Dubai Private Desk directly with your preferred Dubai district, asset type, and AED budget. Our RERA-licensed advisors share curated off-market Dubai mandates privately.'
    }
  ];

  $: needle = normalizeSearch(query);

  $: filteredFaqs = FAQS.filter((f) => {
    if (selectedTopic !== 'all' && f.topic !== selectedTopic) return false;
    if (needle && !normalizeSearch(`${f.q} ${f.a} ${$t(f.q)} ${$t(f.a)}`).includes(needle)) return false;
    return true;
  });

  $: filteredAgents = data.agents.filter((a) => {
    if (needle && !a.searchText.includes(needle)) return false;
    return true;
  });
</script>

<svelte:head>
  <title>{$t('Advisor Help Center | HomeNet (homenet.ae)')}</title>
  <meta
    name="description"
    content={$t('HomeNet Dubai Advisor Help Center: guides for buyers, tenants, owners, and RERA-licensed real estate advisors in Dubai.')}
  />
</svelte:head>

<!-- Help Center Hero -->
<section class="hc-hero">
  <div class="hn-container hc-hero-inner">
    <p class="ad-kicker">{$t('HomeNet Advisor Help Center · homenet.ae')}</p>
    <h1>{$t('How can our advisors help you today?')}</h1>
    <p class="hc-sub">
      {$t('Find answers on buying, leasing, property verification, and advisor onboarding, or connect directly with a licensed HomeNet specialist.')}
    </p>

    <div class="hc-search">
      <Icon name="search" />
      <input
        type="search"
        bind:value={query}
        placeholder={$t('Search help articles, Golden Visa, listing rules, or advisor names…')}
        aria-label={$t('Search Advisor Help Center')}
      />
      {#if query}
        <button type="button" class="hc-clear" on:click={() => (query = '')}>{$t('Clear')}</button>
      {/if}
    </div>
  </div>
</section>

<div class="hn-container hc-body">
  <!-- Help Center Topic Categories -->
  <section class="hc-section">
    <div class="hc-sec-head">
      <h2>{$t('Browse by topic')}</h2>
      {#if selectedTopic !== 'all'}
        <button type="button" class="ad-btn ad-btn--outline" on:click={() => (selectedTopic = 'all')}>{$t('Show all topics')}</button>
      {/if}
    </div>

    <div class="hc-topics">
      {#each TOPICS as topic}
        <button
          type="button"
          class="ad-card hc-topic-card"
          class:active={selectedTopic === topic.key}
          on:click={() => (selectedTopic = selectedTopic === topic.key ? 'all' : topic.key)}
        >
          <h3>{$t(topic.title)}</h3>
          <p>{$t(topic.desc)}</p>
        </button>
      {/each}
    </div>
  </section>

  <!-- FAQ Accordion -->
  <section class="hc-section">
    <div class="hc-sec-head">
      <h2>{$t('Frequently asked questions')}</h2>
      <span class="hc-meta">{$count('guide', filteredFaqs.length)}</span>
    </div>

    {#if filteredFaqs.length === 0}
      <div class="hc-empty">
        <p>{$t('No help articles matched "{q}". Try a different keyword or reach out directly to our desk below.', { q: query })}</p>
      </div>
    {:else}
      <div class="hc-faq-list">
        {#each filteredFaqs as item, idx}
          <div class="hc-faq-item" class:open={openFaq === idx}>
            <button
              type="button"
              class="hc-faq-q"
              aria-expanded={openFaq === idx}
              on:click={() => (openFaq = openFaq === idx ? null : idx)}
            >
              <span>{$t(item.q)}</span>
              <span class="hc-faq-chev" class:rotated={openFaq === idx}><Icon name="roof" /></span>
            </button>
            {#if openFaq === idx}
              <div class="hc-faq-a">
                <p>{$t(item.a)}</p>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </section>

  <!-- Verified Advisors Directory -->
  <section class="hc-section">
    <div class="hc-sec-head">
      <div>
        <h2>{$t('Speak with a verified Dubai advisor')}</h2>
        <span class="hc-meta">{$count('specialist', filteredAgents.length)}</span>
      </div>
    </div>

    <div class="hc-agents-grid">
      {#each filteredAgents as agent (agent.id)}
        <a href={$href(`/agents/${agent.id}`)} class="ad-card hc-agent">
          <img src={agent.avatarUrl || '/icons/user.png'} alt={agent.name} />
          <div class="hc-agent-info">
            <div class="hc-agent-top">
              <h3>{agent.name}</h3>
              {#if agent.example}
                <span class="hc-example">{$t('Example')}</span>
              {:else if agent.verified}
                <span class="hc-verified">{$t('Verified')}</span>
              {/if}
            </div>
            <p class="hc-role">{agent.role} · {agent.city}</p>
            {#if agent.bio}
              <p class="hc-bio">{agent.bio}</p>
            {/if}
            <div class="hc-contact">
              <span><bdi dir="ltr">{agent.phone}</bdi></span>
              <span>{agent.email}</span>
              <span>{$count('activeListing', agent.listingsCount ?? 0)}</span>
            </div>
          </div>
        </a>
      {/each}
    </div>
  </section>

  <!-- Support Desk CTA -->
  <section class="hc-support-banner">
    <div>
      <p class="ad-kicker">{$t('Direct Support · Advisor Desk')}</p>
      <h2>{$t('Need personal assistance or brokerage onboarding?')}</h2>
      <p>{$t('Our real estate desk responds within one business day for private viewings, corporate leases, and advisor verification.')}</p>
    </div>
    <div class="hc-support-actions">
      <a class="ad-btn" href={$href('/contact')}>{$t('Contact Advisor Desk')}</a>
      <a class="ad-btn ad-btn--outline" href="mailto:desk@homenet.ae">desk@homenet.ae</a>
    </div>
  </section>
</div>

<style>
  .hc-hero {
    background: linear-gradient(180deg, #fff8eb 0%, #ffffff 100%);
    border-bottom: 1px solid var(--ad-line);
    padding: 2.75rem 0 2.5rem;
  }

  .hc-hero-inner {
    max-width: 780px;
    text-align: center;
  }

  .hc-hero-inner h1 {
    margin-top: 0.45rem;
    font-size: clamp(1.9rem, 3.8vw, 2.75rem);
    line-height: 1.12;
  }

  .hc-sub {
    margin: 0.7rem auto 0;
    max-width: 60ch;
    color: var(--ad-muted);
    line-height: 1.55;
  }

  .hc-search {
    margin: 1.5rem auto 0;
    max-width: 580px;
    position: relative;
    display: flex;
    align-items: center;
  }

  .hc-search :global(svg) {
    position: absolute;
    inset-inline-start: 1rem;
    color: var(--ad-muted);
    pointer-events: none;
  }

  .hc-search input {
    width: 100%;
    height: 48px;
    padding-block: 0;
    padding-inline: 2.75rem 4.5rem;
    border-radius: 14px;
    border: 1px solid var(--ad-card-line);
    background: #ffffff;
    box-shadow: var(--shadow-md);
    font-size: 0.94rem;
    color: var(--ad-ink);
    outline: none;
  }

  .hc-search input:focus {
    border-color: var(--hn-action);
    box-shadow: 0 0 0 4px rgba(0, 113, 179, 0.12);
  }

  .hc-clear {
    position: absolute;
    inset-inline-end: 0.75rem;
    border: none;
    background: var(--ad-fill);
    color: var(--ad-ink);
    padding: 0.3rem 0.65rem;
    border-radius: 8px;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .hc-body {
    padding-top: 2.5rem;
    padding-bottom: 3.5rem;
  }

  .hc-section {
    margin-bottom: 3rem;
  }

  .hc-sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    margin-bottom: 1.25rem;
  }

  .hc-sec-head h2 {
    font-size: 1.45rem;
  }

  .hc-meta {
    font-size: 0.86rem;
    color: var(--ad-muted);
  }

  .hc-topics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.1rem;
  }

  .hc-topic-card {
    padding: 1.35rem;
    text-align: start;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .hc-topic-card.active {
    border-color: var(--hn-panel);
    background: var(--hn-soft);
  }

  .hc-topic-card h3 {
    font-size: 1.02rem;
    color: var(--hn-action);
  }

  .hc-topic-card p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .hc-faq-list {
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    overflow: hidden;
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  .hc-faq-item {
    border-bottom: 1px solid var(--ad-line);
  }

  .hc-faq-item:last-child {
    border-bottom: none;
  }

  .hc-faq-q {
    width: 100%;
    padding: 1.1rem 1.35rem;
    border: none;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    text-align: start;
    font-family: var(--font-display);
    font-size: 1rem;
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .hc-faq-q:hover {
    background: var(--ad-band);
  }

  .hc-faq-chev {
    color: var(--hn-action);
    flex-shrink: 0;
    transition: transform 160ms ease;
  }

  .hc-faq-chev.rotated {
    transform: rotate(180deg);
  }

  .hc-faq-a {
    padding: 0 1.35rem 1.2rem;
  }

  .hc-faq-a p {
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.65;
    color: var(--ad-muted);
  }

  .hc-agents-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .hc-agent {
    padding: 1.35rem;
    display: flex;
    gap: 1.15rem;
    align-items: flex-start;
  }

  .hc-agent img {
    width: 68px;
    height: 68px;
    border-radius: 999px;
    object-fit: cover;
    flex-shrink: 0;
  }

  .hc-agent-top {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .hc-agent-top h3 {
    font-size: 1.1rem;
    color: var(--hn-action);
  }

  .hc-example {
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    background: #ffe3ae;
    color: #14213a;
    font-size: 0.72rem;
    font-weight: 600;
  }

  .hc-verified {
    padding: 0.16rem 0.55rem;
    border-radius: 999px;
    background: #ecfdf5;
    color: #047857;
    font-size: 0.74rem;
    font-weight: 600;
  }

  .hc-role {
    margin: 0.25rem 0 0;
    font-size: 0.86rem;
    color: var(--ad-text);
  }

  .hc-bio {
    margin: 0.5rem 0 0;
    font-size: 0.86rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .hc-contact {
    margin-top: 0.8rem;
    padding-top: 0.7rem;
    border-top: 1px dashed var(--ad-line);
    display: flex;
    flex-wrap: wrap;
    gap: 0.85rem;
    font-size: 0.8rem;
    color: var(--ad-muted);
  }

  .hc-support-banner {
    background: var(--ad-band);
    border-radius: 18px;
    padding: 2rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
    flex-wrap: wrap;
  }

  .hc-support-banner h2 {
    margin-top: 0.3rem;
    font-size: 1.35rem;
  }

  .hc-support-banner p {
    margin: 0.4rem 0 0;
    color: var(--ad-muted);
    max-width: 56ch;
  }

  .hc-support-actions {
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .hc-empty {
    background: var(--ad-band);
    padding: 1.75rem;
    border-radius: 14px;
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .hc-topics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .hc-topics,
    .hc-agents-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
