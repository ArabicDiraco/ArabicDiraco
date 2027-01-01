<script lang="ts">
  import { comma, date, l, media, t, tx } from '$lib/i18n';
  import { page } from '$app/stores';
  import type { PageData } from './$types';

  void [tx('new'), tx('open'), tx('resolved')];

  export let data: PageData;

  type FixItem = { topic: string; q: string; a: string; href?: string; link?: string };
  const fixes: FixItem[] = [
    {
      topic: tx('eSIM'),
      q: tx('Does my phone support eSIM?'),
      a: tx('Dial *#06# on your phone. If you see an EID number and your phone is unlocked, it supports Telebey eSIM.'),
      href: '/esim',
      link: tx('eSIM setup steps')
    },
    {
      topic: tx('eSIM'),
      q: tx('How do I install and switch on my eSIM QR?'),
      a: tx('Connect to Wi-Fi, open your account, scan your eSIM QR code, and tap Switch on in Activate eSIM.'),
      href: '/activate',
      link: tx('Activate eSIM')
    },
    {
      topic: tx('Network'),
      q: tx('No signal or no internet after installing eSIM'),
      a: tx('Turn on Mobile Data and Data Roaming for your Telebey line, then check your APN under Lines and data.'),
      href: '/manage-data',
      link: tx('Lines and data')
    },
    {
      topic: tx('Data'),
      q: tx('How do I check usage or top up data?'),
      a: tx('Open Lines and data in your account. You see how much each line used, and you can add data without changing your eSIM.'),
      href: '/manage-data',
      link: tx('Manage data')
    },
    {
      topic: tx('Orders'),
      q: tx('Where is my order or receipt?'),
      a: tx('Sign in and open Order history to see paid orders, delivery status, and receipts.'),
      href: '/order-history',
      link: tx('Order history')
    },
    {
      topic: tx('Security'),
      q: tx('I lost my phone or SIM'),
      a: tx('Block the line immediately in Lines and data, then create a ticket below so our team blocks it with the carrier too.'),
      href: '/manage-data',
      link: tx('Block my SIM')
    }
  ];

  const hasPrefill = Boolean($page.url.searchParams.get('subject') || $page.url.searchParams.get('message'));
  let query = '';
  let contactMode: 'none' | 'text' | 'ticket' = hasPrefill ? 'ticket' : 'none';

  // Quick text fields
  let quickName = data.user?.displayName ?? '';
  let quickEmail = data.user?.email ?? '';
  let quickText = '';

  // Full support ticket fields
  let category = 'eSIM & Activation';
  let reference = '';
  let name = data.user?.displayName ?? '';
  let email = data.user?.email ?? '';
  let subject = $page.url.searchParams.get('subject')?.slice(0, 150) ?? '';
  let message = $page.url.searchParams.get('message')?.slice(0, 2000) ?? '';

  let sending = false;
  let error = '';
  let sentOk = '';
  let messages = data.messages;

  $: q = query.trim().toLowerCase();
  $: matchedFixes = fixes.filter((f) => !q || `${$t(f.topic)} ${$t(f.q)} ${$t(f.a)}`.toLowerCase().includes(q));
  $: matchedPosts = (data.posts ?? []).filter(
    (p) => !q || `${p.content} ${p.topic} ${p.authorName} ${p.replies.map((r) => r.content).join(' ')}`.toLowerCase().includes(q)
  );

  function chooseMode(mode: 'text' | 'ticket') {
    contactMode = mode;
    error = '';
    sentOk = '';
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
  <title>{$t('Support & Self-Service | Telebey')}</title>
  <meta
    name="description"
    content={$t('Fix common eSIM, data, and order issues yourself or in the community forum. Still stuck? Send a quick text or create a support ticket.')}
  />
</svelte:head>

<section class="page-head page-head--blue">
  <div class="tb-container head-split">
    <div>
      <h1>{$t('How can we help?')}</h1>
      <p>{$t('Try a quick fix or check the community forum first. If that doesn’t solve it, send us a text or create a ticket.')}</p>
      <label class="field search-box">
        <span class="sr-only">{$t('Search fixes and community forum')}</span>
        <input
          class="input"
          type="search"
          bind:value={query}
          placeholder={$t('Search eSIM QR, no signal, top-up, billing, forum...')}
          autocomplete="off"
        />
      </label>
    </div>
    <img src={$media('mail.head', '/stickers/call-me.svg')} alt="" width="250" height="250" />
  </div>
</section>

<section class="section">
  <div class="tb-container split">
    <div class="main-col">
      <!-- Step 1: Self-Service Fixes -->
      <section class="block">
        <div class="block-head">
          <h2>{$t('1. Fix it yourself')}</h2>
          <a class="link" href={$l('/help')}>{$t('All help articles')}</a>
        </div>

        <div class="quick-grid">
          <a class="quick-card" href={$l('/activate')}>
            <strong>{$t('Activate eSIM')}</strong>
            <span>{$t('Scan QR & switch on your line')}</span>
          </a>
          <a class="quick-card" href={$l('/manage-data')}>
            <strong>{$t('Lines & data')}</strong>
            <span>{$t('Check usage, APN, top up or block SIM')}</span>
          </a>
          <a class="quick-card" href={$l('/order-history')}>
            <strong>{$t('Orders')}</strong>
            <span>{$t('Track status & receipts')}</span>
          </a>
          <a class="quick-card" href={$l('/community')}>
            <strong>{$t('Community forum')}</strong>
            <span>{$t('Browse answers or ask members')}</span>
          </a>
        </div>

        <div class="fixes" aria-live="polite">
          {#each matchedFixes as item (item.q)}
            <details open={q.length > 1}>
              <summary>
                <span class="tag">{$t(item.topic)}</span>
                <span>{$t(item.q)}</span>
              </summary>
              <p>
                {$t(item.a)}
                {#if item.href && item.link}
                  {' '}<a class="link" href={$l(item.href)}>{$t(item.link)}</a>
                {/if}
              </p>
            </details>
          {:else}
            <p class="muted">{$t('No self-service guide matches “{query}”. Check the forum or contact us below.', { query })}</p>
          {/each}
        </div>
      </section>

      <!-- Step 2: Community Forum Discussions -->
      <section class="block">
        <div class="block-head">
          <h2>{$t('2. Community forum')}</h2>
          <a class="link" href={$l('/community')}>{$t('Open full forum')}</a>
        </div>

        {#if matchedPosts.length > 0}
          <div class="forum-list">
            {#each matchedPosts.slice(0, 5) as post (post.id)}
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
            <p>{$t('No matching forum posts yet. Ask the community or contact our team below.')}</p>
            <a class="btn btn--soft btn--small" href={$l('/community')}>{$t('Ask in the forum')}</a>
          </div>
        {/if}
      </section>

      <!-- Step 3: Still not fixed? Text or Create a Ticket -->
      <section class="block escalate" id="contact-support">
        <h2>{$t('3. Didn’t fix it? Reach our team')}</h2>
        <p class="muted">{$t('Choose a quick text message for fast questions, or open a tracked support ticket for order, eSIM, or billing issues.')}</p>

        <div class="choice-row" role="group" aria-label={$t('Support contact options')}>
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
              <textarea
                class="input"
                rows="3"
                required
                bind:value={quickText}
                placeholder={$t('Type your question here...')}
              ></textarea>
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

    <aside class="side-col">
      <h2>{$t('Your tickets')}</h2>
      {#if !data.user}
        <p><a class="link" href={$l('/login?next=/mail')}>{$t('Sign in')}</a> {$t('to see your tickets.')}</p>
      {:else if messages.length === 0}
        <p class="muted">{$t('No support tickets yet.')}</p>
      {:else}
        <div class="rows">
          {#each messages as m (m.id)}
            <article class="ticket-row">
              <div class="row">
                <strong>{m.subject}</strong>
                <span class="status" class:status--ok={m.status === 'resolved'}>{$t(m.status)}</span>
              </div>
              <p>{m.message}</p>
              <p class="fine">{m.id} · {$date(m.createdAt)}</p>
            </article>
          {/each}
        </div>
      {/if}
    </aside>
  </div>
</section>

<style>
  .search-box { max-width: 34rem; margin-top: 1.25rem; }
  .split { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 0.9fr); gap: clamp(1.75rem, 4.5vw, 3.5rem); align-items: start; }
  .main-col { display: grid; gap: 2.5rem; }
  .block { display: grid; gap: 1rem; }
  .block-head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
  .block h2 { font-size: 1.45rem; margin: 0; }
  .muted { color: var(--muted); margin: 0; }

  .quick-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(11.5rem, 1fr)); gap: 0.75rem; }
  .quick-card { display: grid; gap: 0.25rem; padding: 0.95rem 1.05rem; border-radius: var(--r-m); background: var(--pale); color: var(--ink); text-decoration: none; transition: transform 0.12s ease, background-color 0.12s ease; }
  .quick-card:hover { background: #dbeeff; transform: translateY(-1px); }
  .quick-card strong { font-size: 1rem; }
  .quick-card span { font-size: 0.84rem; color: var(--muted); }

  .fixes details { border-top: 1.5px solid var(--line); }
  .fixes details:last-child { border-bottom: 1.5px solid var(--line); }
  .fixes summary { display: flex; align-items: center; gap: 0.65rem; padding: 0.95rem 0; font-weight: 700; cursor: pointer; list-style: none; }
  .fixes summary::-webkit-details-marker { display: none; }
  .fixes details p { padding: 0 0 1.05rem; color: var(--ink); max-width: 44rem; }

  .tag { display: inline-block; padding: 0.15rem 0.55rem; border-radius: 999px; background: var(--pale); color: var(--deep); font-size: 0.76rem; font-weight: 700; flex-shrink: 0; }

  .forum-list { display: grid; gap: 0.7rem; }
  .forum-card { display: grid; gap: 0.3rem; padding: 0.95rem 1.1rem; border-radius: var(--r-m); border: 1.5px solid var(--line); background: #fff; color: var(--ink); text-decoration: none; }
  .forum-card:hover { border-color: var(--blue); }
  .forum-top { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; }
  .forum-card p { margin: 0; color: var(--muted); font-size: 0.9rem; }
  .forum-empty { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; padding: 1rem 1.15rem; border-radius: var(--r-m); background: var(--pale); }
  .forum-empty p { margin: 0; }

  .escalate { padding: 1.5rem; border-radius: var(--r-l); background: var(--pale); }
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

  .side-col { padding: 1.35rem; border-radius: var(--r-l); background: var(--pale); }
  .side-col h2 { font-size: 1.35rem; margin-bottom: 0.75rem; }
  .ticket-row { padding: 0.85rem 0; border-top: 1.5px solid var(--line); }
  .ticket-row:first-child { border-top: 0; padding-top: 0; }
  .ticket-row p { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0.35rem 0 0; }

  @media (max-width: 860px) {
    .split, .two, .choice-row { grid-template-columns: minmax(0, 1fr); }
  }
</style>
