<script lang="ts">
  import MessageForm from '$components/common/MessageForm.svelte';
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;
  export let form;

  let query = '';
  let selectedTopic = 'all';

  const TOPICS = [
    { key: 'buying', title: 'Buying', desc: 'What it costs on top of the price, and what to check before you pay.' },
    { key: 'leasing', title: 'Renting', desc: 'Papers, deposit, the Ejari registration and rent increases.' },
    { key: 'listing', title: 'Selling or renting out', desc: 'How to put your home on HomeNet and what you need for it.' },
    { key: 'visa', title: 'Living in the UAE', desc: 'Whether a home can give you a residence visa.' },
    { key: 'commercial', title: 'Offices', desc: 'What is different about renting an office in the DIFC.' }
  ];

  const FAQS = [
    {
      topic: 'buying',
      q: 'What do I pay on top of the price?',
      a: 'The Dubai Land Department asks 4% of the price for the transfer. The office that handles the transfer asks AED 4,000 plus VAT for a home of AED 500,000 or more, and AED 2,000 plus VAT below that. A broker usually asks 2% plus VAT. With a mortgage there are also costs of the bank and for registering the mortgage. The mortgage calculator adds the main ones for you.'
    },
    {
      topic: 'buying',
      q: 'Can I buy a home as a foreigner?',
      a: 'Yes, in the areas that are open to foreign owners (“freehold”), such as Dubai Marina, Downtown Dubai, Business Bay and Palm Jumeirah. Ask for the title deed and check it in the Dubai REST app of the Land Department before you pay anything.'
    },
    {
      topic: 'buying',
      q: 'How much do I need to pay myself with a mortgage?',
      a: 'For a first home up to AED 5 million a resident who is not a UAE national usually pays at least 20% of the price, plus the costs of buying. UAE nationals can sometimes pay less. People who live abroad, and homes above AED 5 million, need more. The bank decides, so ask it before you make an offer.'
    },
    {
      topic: 'leasing',
      q: 'What do I need to rent a home?',
      a: 'Usually your passport, residence visa and Emirates ID, the first payment, and a deposit. The deposit is normally 5% of the yearly rent for an empty home and 10% for a furnished one. Make sure the contract is registered in Ejari: you need that for water, electricity and your visa.'
    },
    {
      topic: 'leasing',
      q: 'May the landlord raise the rent?',
      a: 'Only when the contract is renewed, only if you were told at least 90 days before it ends, and not above what the Smart Rental Index of the Dubai Land Department allows. You can look that up yourself on the website of the Land Department or in the Dubai REST app.'
    },
    {
      topic: 'listing',
      q: 'How do I put my home on HomeNet?',
      a: 'Fill in the form on the page “Sell or rent out your home”. Have the title deed ready: a home may only be advertised in Dubai with the permission of the owner and a permit of the Land Department.'
    },
    {
      topic: 'visa',
      q: 'Does buying a home give me a residence visa?',
      a: 'It can. With property of AED 2 million or more you can apply for the ten-year Golden Visa. The Land Department and the immigration service decide, and their rules change, so check with them before you buy for this reason.'
    },
    {
      topic: 'commercial',
      q: 'What is different about an office in the DIFC?',
      a: 'The DIFC has its own laws and its own register: a lease there is registered with the DIFC and not in Ejari, and your company normally needs a licence from the DIFC.'
    }
  ];

  $: needle = query.trim().toLowerCase();

  $: filteredFaqs = FAQS.filter((f) => {
    if (selectedTopic !== 'all' && f.topic !== selectedTopic) return false;
    if (needle && !`${f.q} ${f.a}`.toLowerCase().includes(needle)) return false;
    return true;
  });

  $: filteredAgents = data.agents.filter((a) => {
    if (needle && !`${a.name} ${a.role} ${a.city} ${a.agency} ${a.bio}`.toLowerCase().includes(needle)) return false;
    return true;
  });
</script>

<SeoHead
  title="Help with buying and renting in Dubai | HomeNet"
  description="What buying and renting a home in Dubai costs, what papers you need, and what a landlord may ask."
/>

<!-- Help Center Hero -->
<section class="hc-hero">
  <div class="hc-hero-inner">
    <p class="ad-kicker">HomeNet help</p>
    <h1>Buying and renting in Dubai, explained</h1>
    <p class="hc-sub">Look up your question, or ask it at the bottom of this page.</p>

    <div class="hc-search">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        type="search"
        bind:value={query}
        placeholder="For example: deposit, Golden Visa, costs"
        aria-label="Search the questions"
      />
      {#if query}
        <button type="button" class="hc-clear" on:click={() => (query = '')}>Clear</button>
      {/if}
    </div>
  </div>
</section>

<div class="hc-body">
  <!-- Help Center Topic Categories -->
  <section class="hc-section">
    <div class="hc-sec-head">
      <h2>Browse by topic</h2>
      {#if selectedTopic !== 'all'}
        <button type="button" class="ad-btn ad-btn--outline" on:click={() => (selectedTopic = 'all')}>Show all topics</button>
      {/if}
    </div>

    <div class="hc-topics">
      {#each TOPICS as t}
        <button
          type="button"
          class="ad-card hc-topic-card"
          class:active={selectedTopic === t.key}
          aria-pressed={selectedTopic === t.key}
          on:click={() => (selectedTopic = selectedTopic === t.key ? 'all' : t.key)}
        >
          <h3>{t.title}</h3>
          <p>{t.desc}</p>
        </button>
      {/each}
    </div>
  </section>

  <!-- FAQ Accordion -->
  <section class="hc-section">
    <div class="hc-sec-head">
      <h2>Frequently asked questions</h2>
      <span class="hc-meta">{filteredFaqs.length} {filteredFaqs.length === 1 ? 'question' : 'questions'}</span>
    </div>

    {#if filteredFaqs.length === 0}
      <div class="hc-empty">
        <p>No question matches{query ? ` “${query}”` : ''}. Try another word, or <a href="#ask">ask us</a>.</p>
      </div>
    {:else}
      <div class="hc-faq-list">
        {#each filteredFaqs as item (item.q)}
          <details class="hc-faq-item">
            <summary>
              <span>{item.q}</span>
              <svg class="hc-faq-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </summary>
            <p>{item.a}</p>
          </details>
        {/each}
      </div>
    {/if}
    <p class="hc-note">
      General information, checked in December 2026. It is not legal or financial advice. The rules are made by the
      <a href="https://dubailand.gov.ae" rel="noopener" target="_blank">Dubai Land Department</a>; check with them or with your bank
      before you decide.
    </p>
  </section>

  {#if data.agents.length > 0}
    <section class="hc-section">
      <div class="hc-sec-head">
        <h2>HomeNet advisors</h2>
      </div>

      <div class="hc-agents-grid">
        {#each filteredAgents as agent (agent.id)}
          <a href="/homenet/agents/{agent.id}" class="ad-card hc-agent">
            <img src={agent.avatarUrl || '/homenet/art/advisor-tariq.svg'} alt={agent.name} />
            <div class="hc-agent-info">
              <div class="hc-agent-top">
                <h3>{agent.name}</h3>
                {#if agent.verified}
                  <span class="hc-verified">Verified</span>
                {/if}
              </div>
              <p class="hc-role">{agent.role} · {agent.city}</p>
              {#if agent.bio}
                <p class="hc-bio">{agent.bio}</p>
              {/if}
              <div class="hc-contact">
                <span>{agent.phone}</span>
                <span>{agent.email}</span>
                <span>{agent.listingsCount} active {agent.listingsCount === 1 ? 'listing' : 'listings'}</span>
              </div>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  <section class="hc-section hc-ask" id="ask" aria-labelledby="ask-h">
    <div>
      <h2 id="ask-h">Ask your question</h2>
      <p>Is your question not here? Send it to us. Say which area and what kind of home it is about, if you know.</p>
      <p>Is it about another part of Diraco, such as the news or the radio? See <a href="/support">Help</a>.</p>
    </div>
    <MessageForm action="?/ask" topic="homenet-question" {form} messageLabel="Your question" submitLabel="Send my question" />
  </section>
</div>

<style>
  .hc-hero {
    background: linear-gradient(180deg, #fff8eb 0%, #ffffff 100%);
    border-bottom: 1px solid var(--ad-line);
    padding: 2.25rem var(--gutter) 2rem;
  }

  .hc-hero-inner h1 {
    margin-top: 0.45rem;
    font-size: clamp(1.9rem, 3.8vw, 2.75rem);
    line-height: 1.12;
  }

  .hc-sub {
    margin: 0.6rem 0 0;
    max-width: 60ch;
    color: var(--ad-muted);
    line-height: 1.55;
  }

  .hc-search {
    margin: 1.25rem 0 0;
    max-width: 580px;
    position: relative;
    display: flex;
    align-items: center;
  }

  .hc-search svg {
    position: absolute;
    left: 1rem;
    color: var(--ad-muted);
    pointer-events: none;
  }

  .hc-search input {
    width: 100%;
    height: 48px;
    padding: 0 4.5rem 0 2.75rem;
    border-radius: 14px;
    border: 1px solid var(--ad-card-line);
    background: #ffffff;
    box-shadow: var(--shadow-md);
    font-size: 0.94rem;
    color: var(--ad-ink);
    outline: none;
  }

  .hc-search input:focus {
    border-color: #0071b3;
    box-shadow: 0 0 0 4px rgba(0, 113, 179, 0.12);
  }

  .hc-clear {
    position: absolute;
    right: 0.75rem;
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
    padding: 2.25rem var(--gutter) 3.5rem;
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
    text-align: left;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .hc-topic-card.active {
    border-color: #f7a100;
    background: #fffaf0;
  }

  .hc-topic-card h3 {
    font-size: 1.02rem;
    color: #0071b3;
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

  .hc-faq-item summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.1rem 1.35rem;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
    list-style: none;
  }

  .hc-faq-item summary::-webkit-details-marker {
    display: none;
  }

  .hc-faq-item summary:hover {
    background: var(--ad-band);
  }

  .hc-faq-chev {
    color: #0071b3;
    flex-shrink: 0;
    transition: transform 160ms ease;
  }

  .hc-faq-item[open] .hc-faq-chev {
    transform: rotate(180deg);
  }

  .hc-faq-item p {
    margin: 0;
    padding: 0 1.35rem 1.2rem;
    line-height: 1.65;
    color: var(--ad-muted);
  }

  .hc-note {
    margin: 1rem 0 0;
    font-size: 0.85rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .hc-note a,
  .hc-ask p a {
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .hc-ask {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
    align-items: start;
    gap: 1.5rem 3rem;
    scroll-margin-top: 5rem;
  }

  .hc-ask h2 {
    margin: 0;
    font-size: 1.45rem;
  }

  .hc-ask p {
    margin: 0.6rem 0 0;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  @media (max-width: 820px) {
    .hc-ask {
      grid-template-columns: 1fr;
    }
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
    color: #0071b3;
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
