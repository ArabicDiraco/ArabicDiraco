<script lang="ts">
  import { comma, date, l, media, t, tx } from '$lib/i18n';
  import { jsonLd } from '$lib/jsonLd';
  import AsciiWaveCanvas from '$lib/components/AsciiWaveCanvas.svelte';
  import type { PageData } from './$types';

  void [tx('new'), tx('open'), tx('resolved')];

  export let data: PageData;

  type Answer = { q: string; a: string; href?: string; link?: string };
  const groups: { title: string; items: Answer[] }[] = [
    {
      title: tx('Getting started'),
      items: [
        { q: tx('Does my phone take an eSIM?'), a: tx('Open the keypad on your phone and dial *#06#. If you see a number called EID, your phone takes an eSIM. It also can’t be locked to another network.') },
        { q: tx('How do I add an eSIM to my phone?'), a: tx('Connect to Wi-Fi and scan the code in your account. The steps for iPhone and Android are on one page.'), href: '/esim', link: tx('See the steps') },
        { q: tx('How do I switch on my SIM?'), a: tx('Put the SIM in your phone, sign in and open Switch on your SIM. Choose the line and switch it on.'), href: '/activate', link: tx('Switch on your SIM') },
        { q: tx('Can I keep my phone?'), a: tx('Yes, if it isn’t locked to another network. Choose a plan, put your Telebey SIM in the phone and switch it on in your account.') }
      ]
    },
    {
      title: tx('Data and travel'),
      items: [
        { q: tx('I have no internet'), a: tx('Check that mobile data is on and your plan hasn’t ended. Abroad, turn on data roaming for this line too. Still nothing? If Lines and data shows an APN, check that your phone uses that one.'), href: '/manage-data', link: tx('Lines and data') },
        { q: tx('Where do I see how much data I’ve used?'), a: tx('Sign in and open Lines and data. Every line on your account is listed with its own total.'), href: '/manage-data', link: tx('Lines and data') },
        { q: tx('What if my data is almost gone?'), a: tx('You get a notification at 50, 75, 90 and 100%. Renew or top up in Lines and data to keep going.') },
        { q: tx('Which countries does it work in?'), a: tx('Search for your country and see the plans that work there.'), href: '/countries', link: tx('See all countries') }
      ]
    },
    {
      title: tx('Paying and orders'),
      items: [
        { q: tx('Does my plan renew by itself?'), a: tx('No. A plan lasts for the days shown on it. Renew it in Lines and data when you want more.') },
        { q: tx('Am I tied to a contract?'), a: tx('No. You pay for one period at a time and renew when you want.') },
        { q: tx('Where is my order?'), a: tx('Sign in and open Orders. You see what is paid, what is on its way and what is done.'), href: '/order-history', link: tx('Orders') },
        { q: tx('Can I get my money back?'), a: tx('That depends on what you bought and if you’ve used it. Read the refund rules, or write to support with your order number.'), href: '/legal', link: tx('Read the rules') }
      ]
    },
    {
      title: tx('Lost or stolen'),
      items: [
        { q: tx('I lost my phone or SIM'), a: tx('Block the line right away. Sign in on another phone or a computer, open Lines and data and press Block this SIM. Then create a ticket below so we block it on the carrier too.'), href: '/manage-data', link: tx('Lines and data') }
      ]
    }
  ];

  let query = '';
  let searchFocused = false;
  let searchPulseCount = 0;
  let contactMode: 'none' | 'text' | 'ticket' = 'none';

  // Quick text
  let quickName = data.user?.displayName ?? '';
  let quickEmail = data.user?.email ?? '';
  let quickText = '';

  // Support ticket
  let category = 'eSIM & Activation';
  let reference = '';
  let name = data.user?.displayName ?? '';
  let email = data.user?.email ?? '';
  let subject = '';
  let message = '';

  let sending = false;
  let error = '';
  let sentOk = '';
  let messages = data.messages ?? [];

  $: q = query.trim().toLowerCase();
  $: found = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !q || `${$t(i.q)} ${$t(i.a)}`.toLowerCase().includes(q)) }))
    .filter((g) => g.items.length > 0);
  $: matchedPosts = (data.posts ?? []).filter(
    (p) => !q || `${p.content} ${p.topic} ${p.authorName} ${p.replies.map((r) => r.content).join(' ')}`.toLowerCase().includes(q)
  );
  $: faq = jsonLd({
    '@type': 'FAQPage',
    mainEntity: groups.flatMap((g) => g.items).map((i) => ({ '@type': 'Question', name: $t(i.q), acceptedAnswer: { '@type': 'Answer', text: $t(i.a) } }))
  });

  function chooseMode(mode: 'text' | 'ticket', scroll = false) {
    contactMode = mode;
    error = '';
    sentOk = '';
    if (scroll && typeof document !== 'undefined') {
      document.getElementById('help-contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function makeIdemKey() {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `tk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  async function submitQuickText() {
    error = '';
    sentOk = '';
    if (!quickText.trim()) {
      error = $t('Please type your message.');
      return;
    }
    sending = true;
    try {
      const idemKey = makeIdemKey();
      const res = await fetch('/api/telebey/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': idemKey },
        body: JSON.stringify({
          kind: 'support',
          name: quickName.trim() || 'Telebey Visitor',
          email: quickEmail.trim(),
          subject: 'Quick Text Support',
          message: quickText.trim(),
          idempotencyKey: idemKey
        })
      });
      const body = await res.json();
      if (!res.ok) {
        error = $t(body?.error) || $t('We couldn’t send your text.');
      } else {
        sentOk = body.slack?.queued
          ? $t('Text saved (reference: {id}). Our team notification is queued and will deliver automatically.', { id: body.item.id })
          : $t('Text sent to our support team. Reference: {id}.', { id: body.item.id });
        quickText = '';
        if (data.user && !body.duplicate) messages = [body.item, ...messages];
      }
    } catch {
      error = $t('We couldn’t reach Telebey. Check your connection and try again.');
    } finally {
      sending = false;
    }
  }

  async function submitTicket() {
    error = '';
    sentOk = '';
    sending = true;
    try {
      const fullSubject = `[${category}] ${subject.trim()}`.slice(0, 150);
      const fullMessage = reference.trim()
        ? `Order / ICCID: ${reference.trim()}\n\n${message.trim()}`
        : message.trim();
      const idemKey = makeIdemKey();

      const res = await fetch('/api/telebey/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': idemKey },
        body: JSON.stringify({
          kind: 'support',
          name: name.trim(),
          email: email.trim(),
          subject: fullSubject,
          message: fullMessage,
          idempotencyKey: idemKey
        })
      });
      const body = await res.json();
      if (!res.ok) {
        error = $t(body?.error) || $t('We couldn’t create your ticket.');
      } else {
        sentOk = body.slack?.queued
          ? $t('Support ticket created (reference: {id}). Team notification is queued due to a temporary delay.', { id: body.item.id })
          : $t('Support ticket created. Reference: {id}.', { id: body.item.id });
        subject = '';
        reference = '';
        message = '';
        if (data.user && !body.duplicate) messages = [body.item, ...messages];
      }
    } catch {
      error = $t('We couldn’t reach Telebey. Check your connection and try again.');
    } finally {
      sending = false;
    }
  }
</script>

<svelte:head>
  <title>{$t('Help center | Telebey')}</title>
  <meta name="description" content={$t('Answers about eSIMs, data, travel, orders and lost SIMs. Still stuck? Check the community forum, send a quick text, or create a support ticket.')} />
  {@html faq}
</svelte:head>

<section class="page-head help-hero">
  <div class="help-hero-bg" aria-hidden="true">
    <AsciiWaveCanvas focused={searchFocused} pulseCount={searchPulseCount} />
  </div>
  <div class="help-hero-wash" aria-hidden="true"></div>
  <div class="tb-container head-split help-hero-content">
    <div>
      <h1>{$t('Help center')}</h1>
      <label class="field">{$t('What do you need help with?')}
        <input
          class="input help-search-input"
          type="search"
          bind:value={query}
          on:focus={() => (searchFocused = true)}
          on:blur={() => (searchFocused = false)}
          on:input={() => (searchPulseCount += 1)}
          placeholder={$t('Try eSIM, no signal, billing, forum...')}
          autocomplete="off"
        />
      </label>
    </div>
    <img src={$media('help.head', '/stickers/love.svg')} alt="" width="270" height="270" />
  </div>
</section>

<section class="section">
  <div class="tb-container cols">
    <div class="groups" aria-live="polite">
      {#each found as g (g.title)}
        <section>
          <h2>{$t(g.title)}</h2>
          {#each g.items as i (i.q)}
            <details open={q.length > 1}>
              <summary>{$t(i.q)}</summary>
              <p>{$t(i.a)}{#if i.href && i.link}{' '}<a class="link" href={$l(i.href)}>{$t(i.link)}</a>{/if}</p>
            </details>
          {/each}
        </section>
      {:else}
        <p class="none">{$t('Nothing about “{query}” here. Check the community forum or create a ticket below.', { query })}</p>
      {/each}

      <!-- Community Forum Discussions -->
      <section class="forum-sec">
        <div class="block-head">
          <h2>{$t('Community forum')}</h2>
          <a class="link" href={$l('/community')}>{$t('Open full forum')}</a>
        </div>
        {#if matchedPosts.length > 0}
          <div class="forum-list">
            {#each matchedPosts.slice(0, 4) as post (post.id)}
              <a class="forum-card" href={$l('/community')}>
                <div class="forum-top">
                  <span class="tag">{$t(post.topic)}</span>
                  <span class="fine"><bdi>{post.authorName}</bdi>{$comma}{$t('{n} replies', { n: post.replies.length })}</span>
                </div>
                <p class="forum-body">{post.content.slice(0, 160)}{post.content.length > 160 ? '…' : ''}</p>
              </a>
            {/each}
          </div>
        {:else}
          <div class="forum-empty">
            <p>{$t('No matching forum discussions yet. Ask other members or contact support below.')}</p>
            <a class="btn btn--soft btn--small" href={$l('/community')}>{$t('Ask in the forum')}</a>
          </div>
        {/if}
      </section>

      <!-- Still didn't fix it? Quick text or Create support ticket -->
      <section class="escalate" id="help-contact">
        <h2>{$t('Didn’t fix it? Reach our team')}</h2>
        <p class="muted">{$t('Send a quick text for fast questions, or create a tracked support ticket for order, eSIM, or billing issues.')}</p>

        <div class="choice-row">
          <button
            type="button"
            class="choice"
            class:active={contactMode === 'text'}
            aria-pressed={contactMode === 'text'}
            on:click={() => chooseMode('text')}
          >
            <strong>{$t('Send a quick text')}</strong>
            <span>{$t('Fast message directly to our support team')}</span>
          </button>
          <button
            type="button"
            class="choice"
            class:active={contactMode === 'ticket'}
            aria-pressed={contactMode === 'ticket'}
            on:click={() => chooseMode('ticket')}
          >
            <strong>{$t('Create a support ticket')}</strong>
            <span>{$t('Tracked case with reference ID & status updates')}</span>
          </button>
        </div>

        {#if error}<div class="alert alert--err" role="alert">{error}</div>{/if}
        {#if sentOk}<div class="alert alert--ok" role="status">{sentOk}</div>{/if}

        {#if contactMode === 'text'}
          <form class="stack form-card" on:submit|preventDefault={submitQuickText}>
            {#if !data.user}
              <div class="two">
                <label class="field">{$t('Name')}<input class="input" type="text" required autocomplete="name" bind:value={quickName} /></label>
                <label class="field">{$t('Email')}<input class="input" type="email" required autocomplete="email" bind:value={quickEmail} /></label>
              </div>
            {/if}
            <label class="field">
              {$t('Your message')}
              <textarea class="input" rows="3" required bind:value={quickText} placeholder={$t('Type your question here...')}></textarea>
            </label>
            <div class="form-foot">
              <button type="submit" class="btn btn--ink" disabled={sending}>
                {sending ? $t('Sending…') : $t('Send text')}
              </button>
              <button type="button" class="link-btn" on:click={() => chooseMode('ticket')}>
                {$t('Need to attach an order or ICCID? Create a ticket instead')}
              </button>
            </div>
          </form>
        {:else if contactMode === 'ticket'}
          <form class="stack form-card" on:submit|preventDefault={submitTicket}>
            <div class="two">
              <label class="field">
                {$t('Category')}
                <select class="input" bind:value={category}>
                  <option value="eSIM & Activation">{$t('eSIM & Activation')}</option>
                  <option value="No Signal / Network">{$t('No Signal / Network')}</option>
                  <option value="Billing & Orders">{$t('Billing & Orders')}</option>
                  <option value="HomeNet 5G">{$t('HomeNet 5G')}</option>
                  <option value="Account & Login">{$t('Account & Login')}</option>
                  <option value="Other">{$t('Other')}</option>
                </select>
              </label>
              <label class="field">
                {$t('Order ID or ICCID (optional)')}
                <input class="input" type="text" bind:value={reference} placeholder="ord-... / 89..." />
              </label>
            </div>
            <div class="two">
              <label class="field">{$t('Name')}<input class="input" type="text" required autocomplete="name" bind:value={name} /></label>
              <label class="field">{$t('Email')}<input class="input" type="email" required autocomplete="email" bind:value={email} /></label>
            </div>
            <label class="field">{$t('Subject')}<input class="input" type="text" required bind:value={subject} /></label>
            <label class="field">{$t('Describe what happened')}<textarea class="input" rows="5" required bind:value={message}></textarea></label>
            <div>
              <button type="submit" class="btn btn--ink" disabled={sending}>
                {sending ? $t('Creating ticket…') : $t('Create support ticket')}
              </button>
            </div>
          </form>
        {/if}
      </section>
    </div>

    <aside>
      <h2>{$t('Still stuck?')}</h2>
      <p>{$t('Try the community forum first, or open a quick text or support ticket right here.')}</p>
      <div class="side-actions">
        <button type="button" class="btn btn--ink" on:click={() => chooseMode('ticket', true)}>{$t('Create a support ticket')}</button>
        <button type="button" class="btn btn--soft" on:click={() => chooseMode('text', true)}>{$t('Send a quick text')}</button>
      </div>
      <a class="link" href={$l('/community')}>{$t('Ask in the community forum')}</a>
      {#if data.hasStores}<a class="link" href={$l('/find-store')}>{$t('Find a store')}</a>{/if}

      {#if data.user}
        <div class="my-tickets">
          <h3>{$t('Your tickets')}</h3>
          {#if messages.length === 0}
            <p class="fine">{$t('No support tickets yet.')}</p>
          {:else}
            {#each messages.slice(0, 4) as m (m.id)}
              <article class="ticket-row">
                <div class="row">
                  <strong>{m.subject}</strong>
                  <span class="status" class:status--ok={m.status === 'resolved'}>{$t(m.status)}</span>
                </div>
                <p class="fine">{m.id} · {$date(m.createdAt)}</p>
              </article>
            {/each}
          {/if}
        </div>
      {/if}
    </aside>
  </div>
</section>

<style>
  .help-hero {
    position: relative;
    overflow: hidden;
    background: #f6f8fb;
    min-height: clamp(340px, 40vw, 460px);
    display: flex;
    align-items: center;
  }
  .help-hero-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
  }
  .help-hero-wash {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: radial-gradient(
      ellipse 48% 64% at 24% 58%,
      rgba(255, 255, 255, 0.88) 0%,
      rgba(248, 250, 253, 0.45) 60%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  :global([dir='rtl']) .help-hero-wash {
    background: radial-gradient(
      ellipse 48% 64% at 76% 58%,
      rgba(255, 255, 255, 0.88) 0%,
      rgba(248, 250, 253, 0.45) 60%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  .help-hero-content {
    position: relative;
    z-index: 2;
  }
  .help-search-input {
    border-color: rgba(132, 148, 170, 0.48);
    box-shadow: 0 12px 30px -16px rgba(16, 32, 58, 0.22);
  }
  .page-head .field { max-width: 30rem; margin-top: 1.75rem; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) 21rem; gap: clamp(2rem, 5vw, 4rem); align-items: start; }
  .groups { display: grid; gap: 2.5rem; }
  .groups h2 { font-size: 1.55rem; margin-bottom: 0.6rem; }
  .block-head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
  details { border-top: 1.5px solid var(--line); }
  details:last-child { border-bottom: 1.5px solid var(--line); }
  summary { margin-inline-start: 1.3rem; padding: 1rem 0; list-style-position: outside; font-weight: 700; font-size: 1.08rem; cursor: pointer; }
  details p { margin-inline-start: 1.3rem; max-width: 42rem; padding-bottom: 1.2rem; }
  .none { font-size: 1.1rem; }
  .muted { color: var(--muted); margin: 0; }

  .forum-sec { display: grid; gap: 0.9rem; }
  .forum-list { display: grid; gap: 0.7rem; }
  .forum-card { display: grid; gap: 0.3rem; padding: 0.95rem 1.1rem; border-radius: var(--r-m); border: 1.5px solid var(--line); background: #fff; color: var(--ink); text-decoration: none; }
  .forum-card:hover { border-color: var(--blue); }
  .forum-top { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; }
  .forum-card p { margin: 0; color: var(--muted); font-size: 0.9rem; }
  .forum-empty { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; padding: 1rem 1.15rem; border-radius: var(--r-m); background: var(--pale); }
  .forum-empty p { margin: 0; }
  .tag { display: inline-block; padding: 0.15rem 0.55rem; border-radius: 999px; background: var(--pale); color: var(--deep); font-size: 0.76rem; font-weight: 700; }

  .escalate { display: grid; gap: 1rem; padding: 1.5rem; border-radius: var(--r-l); background: var(--pale); }
  .escalate h2 { margin: 0; }
  .choice-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; }
  .choice { display: grid; gap: 0.25rem; padding: 1rem 1.1rem; border-radius: var(--r-m); border: 2px solid transparent; background: #fff; color: var(--ink); text-align: start; font: inherit; cursor: pointer; transition: border-color 0.12s ease, box-shadow 0.12s ease; }
  .choice:hover { border-color: var(--blue); }
  .choice.active { border-color: var(--ink); box-shadow: 0 10px 24px -14px rgb(16 32 58 / 0.35); }
  .choice strong { font-size: 1.02rem; }
  .choice span { font-size: 0.84rem; color: var(--muted); }
  .form-card { padding: 1.2rem; border-radius: var(--r-m); background: #fff; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .form-foot { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
  .link-btn { border: 0; background: none; padding: 0; font: inherit; font-size: 0.88rem; color: var(--deep); font-weight: 600; text-decoration: underline; cursor: pointer; }

  aside { display: grid; justify-items: start; gap: 0.85rem; padding: 1.5rem; border-radius: var(--r-l); background: var(--pale); }
  aside h2 { font-size: 1.45rem; margin: 0; }
  .side-actions { display: grid; gap: 0.55rem; width: 100%; }
  .my-tickets { width: 100%; margin-top: 0.75rem; padding-top: 1rem; border-top: 1.5px solid var(--line); display: grid; gap: 0.55rem; }
  .my-tickets h3 { font-size: 1.1rem; margin: 0; }
  .ticket-row { padding-top: 0.5rem; border-top: 1px solid var(--line); }
  .ticket-row:first-of-type { border-top: 0; padding-top: 0; }

  @media (max-width: 860px) {
    .cols, .two, .choice-row { grid-template-columns: minmax(0, 1fr); }
  }
</style>
