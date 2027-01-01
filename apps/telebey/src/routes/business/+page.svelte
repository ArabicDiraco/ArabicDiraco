<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import CompanyForm from '$lib/components/company/CompanyForm.svelte';
  import { keepTeam, keptTeam, MOST, type Counts } from '$lib/components/company/team';
  import MarketNote from '$lib/components/MarketNote.svelte';
  import Questions from '$lib/components/Questions.svelte';
  import SceneHero from '$lib/components/SceneHero.svelte';
  import Steps from '$lib/components/Steps.svelte';
  import Tiles from '$lib/components/Tiles.svelte';
  import { comma, l, media, t, tx } from '$lib/i18n';
  import { swipeRow } from '$lib/swipeRow';
  import { post } from '$lib/post';
  import type { PageData } from './$types';

  export let data: PageData;

  const tiles = [
    { sticker: '/stickers/full-bars.svg', href: '/plans', color: 'var(--yellow)', name: tx('Lines for everybody'), text: tx('Order SIMs or eSIMs for your whole team at once. Everybody gets their own line in their own account.'), action: tx('See plans') },
    { sticker: '/stickers/wifi-up.svg', href: '/homenet', color: '#a9d7fb', name: tx('Internet for your office'), text: tx('A 5G router that you plug in yourself. First check if we can come to your address.'), action: tx('Check an address') },
    { sticker: '/stickers/karak.svg', href: '/cloud', color: '#5fd6b4', name: tx('A place for your files'), text: tx('Keep files in Telebey Cloud and share a folder with your team or a customer.'), action: tx('Open Telebey Cloud') },
    { sticker: '/stickers/no-signal.svg', href: '/company', color: '#ff8a6e', name: tx('A phone got lost?'), text: tx('Block the line yourself, day or night, before somebody else uses it.'), action: tx('Open my company') }
  ];

  // ─── Which kind of company ───
  const kinds = {
    small: {
      chip: tx('Small team'), sticker: '/stickers/hello.svg', color: '#fff1c4',
      name: tx('Start today, without a contract'), text: tx('We check your company right away. After that you order as many lines as you need, for one period at a time.'),
      points: [tx('Everybody scans their own eSIM code'), tx('See per line how much data is left'), tx('Somebody leaves? Give the line to the next person')]
    },
    large: {
      chip: tx('Large company'), sticker: '/stickers/call-me.svg', color: '#d9edfe',
      name: tx('Many lines, one payment'), text: tx('Paste your list of people and everybody gets a line. Tick the lines you want to keep and renew them all at once.'),
      points: [tx('Let managers order and renew for you'), tx('Every order has a bill in your company’s name'), tx('Need more lines than you can order? Message us and we look at your limit')]
    },
    partner: {
      chip: tx('Resellers and partners'), sticker: '/stickers/yalla.svg', color: '#d2f4ea',
      name: tx('Sell Telebey to your own customers'), text: tx('For travel agencies, hotels, builders and shops. Tell us what you have in mind. A person reads it and answers by email.'),
      points: [tx('eSIMs for travellers'), tx('HomeNet for buildings and sites'), tx('We agree the price together, before anything starts')]
    }
  };
  type Kind = keyof typeof kinds;
  const KINDS = Object.keys(kinds) as Kind[];
  let kind: Kind = 'small';
  $: chosenKind = kinds[kind];

  // ─── What it costs ───
  const usual = data.plans.find((p) => p.popular)?.id ?? data.plans[0]?.id ?? '';
  const only = (n: number): Counts => Object.fromEntries(data.plans.map((p) => [p.id, p.id === usual ? n : 0]));
  let counts: Counts = only(5);
  $: lines = data.plans.reduce((n, p) => n + (counts[p.id] ?? 0), 0);
  $: total = data.plans.reduce((n, p) => n + (counts[p.id] ?? 0) * p.price, 0);
  /** Plans run for different numbers of days, so only then it can say for how long. */
  $: days = [...new Set(data.plans.filter((p) => (counts[p.id] ?? 0) > 0).map((p) => p.days ?? 30))];
  $: open = data.companies.find((c) => c.state === 'approved');
  let kept = false;

  function change(id: string, by: number) {
    const next = (counts[id] ?? 0) + by;
    if (next < 0 || (by > 0 && lines >= MOST)) return;
    counts = { ...counts, [id]: next };
    kept = false;
  }
  async function order() {
    keepTeam(counts);
    if (open) return void goto($l(`/company?id=${open.id}&order=1`));
    kept = true;
    document.getElementById('open')?.scrollIntoView();
  }
  onMount(() => {
    const was = keptTeam();
    if (data.plans.some((p) => was[p.id])) {
      counts = Object.fromEntries(data.plans.map((p) => [p.id, was[p.id] ?? 0]));
      kept = true;
    }
  });

  const steps = [
    { name: tx('Open your account'), text: tx('Fill in your company. The site checks it and you see the answer right away.') },
    { name: tx('Order the lines'), text: tx('One order and one payment for the whole team.') },
    { name: tx('Everybody goes online'), text: tx('Each person finds their SIM in their own account and switches it on.') }
  ];
  const questions = [
    { q: tx('Do we sign a contract?'), a: tx('No. You pay for one period at a time. Nothing renews by itself and you can stop any line.') },
    { q: tx('What do you see of my team, and what do I see?'), a: tx('You see how much data each line used and when it ends. You don’t see where somebody was, or what they did online.') },
    { q: tx('Who can order and pay?'), a: tx('The owner, and everybody the owner makes a manager. Other people only see their own line.') },
    { q: tx('Do people need an account?'), a: tx('Yes, with the email address you order their line for. They sign in, find the SIM and switch it on.') },
    { q: tx('What if somebody leaves?'), a: tx('Take them off your list. You choose if their lines stop, or stay for somebody else.') },
    { q: tx('Do I get a bill?'), a: tx('Yes, for every order, with your company’s name, address and tax number on it.') }
  ];

  // ─── A message for what the site can't do by itself ───
  let from = data.user?.displayName ?? '';
  let email = data.user?.email ?? '';
  let firm = data.companies[0]?.name ?? '';
  let about = '';
  let text = '';
  let sending = false;
  let sendError = '';
  let sent = '';
  $: subjects = [$t('Selling Telebey'), $t('More lines than the site allows'), $t('Something else')];
  async function message() {
    if (sending) return;
    sending = true;
    sent = '';
    const topic = about || subjects[0];
    const res = await post<{ item: { id: string } }>('/api/telebey/messages', {
      kind: 'support', name: from.trim(), email: email.trim(), subject: `[Business] ${topic}, ${firm.trim()}`.slice(0, 150), message: `${firm.trim()}\n\n${text.trim()}`
    });
    sending = false;
    sendError = res.error;
    if (!sendError) {
      sent = res.body.item?.id ?? '';
      text = '';
    }
  }
  function toMessage() {
    about = kind === 'partner' ? subjects[0] : subjects[1];
  }
</script>

<svelte:head>
  <title>{$t('Telebey for business: one account for your whole team')}</title>
  <meta name="description" content={$t('Open a company account by yourself. Order, renew and stop the phone lines of your team, and office internet, in one place and with one payment.')} />
</svelte:head>

<SceneHero picture={$media('business.head', '/photos/business-wide.webp')}>
  <h1>{$t('One account for your whole team')}</h1>
  <p>{$t('Order, pay and stop everybody’s lines yourself, in one place. We check your company right away.')}</p>
  <div class="btn-row">
    {#if data.companies.length > 0}<a class="btn btn--ink" href={$l('/company')}>{$t('Open my company')}</a>
    {:else}<a class="btn btn--ink" href="#open">{$t('Open an account')}</a>{/if}
    {#if data.plans.length > 0}<a class="btn btn--soft" href="#price">{$t('See what it costs')}</a>{/if}
  </div>
</SceneHero>

<div class="tb-container parts">
  <Tiles title={$t('What your team gets')} {tiles} />

  <section>
    <div class="row-head"><h2>{$t('For every size')}</h2></div>
    <div class="chips swipe-row" role="group" aria-label={$t('Kind of company')} use:swipeRow={kind}>
      {#each KINDS as k (k)}<button type="button" aria-pressed={kind === k} on:click={() => (kind = k)}>{$t(kinds[k].chip)}</button>{/each}
    </div>
    <div class="kind">
      <div class="art" style:background={chosenKind.color}>{#key kind}<img src={chosenKind.sticker} alt="" width="240" height="240" loading="lazy" />{/key}</div>
      <div class="box">
        <h3>{$t(chosenKind.name)}</h3>
        <p>{$t(chosenKind.text)}</p>
        <ul>{#each chosenKind.points as p (p)}<li>{$t(p)}</li>{/each}</ul>
        {#if kind === 'partner'}<a class="btn" href="#message" on:click={toMessage}>{$t('Send us a message')}</a>
        {:else if open}<a class="btn" href={$l('/company')}>{$t('Open my company')}</a>
        {:else}<a class="btn" href="#open">{$t('Open an account')}</a>{/if}
      </div>
    </div>
  </section>

  {#if data.plans.length > 0}
    <section id="price">
      <div class="row-head price-head">
        <h2>{$t('What does your team cost?')}</h2>
        <div class="chips swipe-row" use:swipeRow={lines}>
          {#each [5, 15, 50] as n (n)}<button type="button" aria-pressed={lines === n && counts[usual] === n} on:click={() => { counts = only(n); kept = false; }}>{$t('{n} lines', { n })}</button>{/each}
        </div>
      </div>
      <div class="cost">
        <ul class="plans">
          {#each data.plans as p (p.id)}
            <li>
              <div>
                <h3>{$t(p.name)}</h3>
                <p>{$t(p.data)}{$comma}{$t('{n} days', { n: p.days ?? 30 })}{$comma}<bdi>${p.price}</bdi></p>
              </div>
              <div class="qty">
                <button type="button" aria-label={$t('One less {name}', { name: $t(p.name) })} disabled={!counts[p.id]} on:click={() => change(p.id, -1)}>−</button>
                <output aria-live="polite">{counts[p.id] ?? 0}</output>
                <button type="button" aria-label={$t('One more {name}', { name: $t(p.name) })} disabled={lines >= MOST} on:click={() => change(p.id, 1)}>+</button>
              </div>
            </li>
          {/each}
        </ul>
        <aside class="form-panel">
          <p class="sum"><strong><bdi>${total.toLocaleString('en-US')}</bdi></strong> <span>{days.length === 1 ? $t('for {n} days', { n: days[0] }) : ''}</span></p>
          <p>{lines === 1 ? $t('For 1 line. No contract, and nothing renews by itself.') : $t('For {n} lines. No contract, and nothing renews by itself.', { n: lines })}</p>
          <button type="button" class="btn btn--wide" disabled={!lines} on:click={order}>{$t('Order these lines')}</button>
          {#if lines >= MOST}<p class="fine">{$t('One order takes {n} lines. You can order again after that.', { n: MOST })}</p>{/if}
        </aside>
      </div>
    </section>
  {/if}

  <section id="open">
    <div class="row-head"><h2>{data.companies.length > 0 ? $t('Your companies') : $t('Open a company account')}</h2></div>
    <MarketNote />
    {#if data.companies.length > 0}
      <div class="mine">
        {#each data.companies as c (c.id)}
          <a class="panel" href={$l(`/company?id=${c.id}`)}><strong>{c.name}</strong><span>{$t('Open')}</span></a>
        {/each}
      </div>
    {/if}
    {#if data.market.open}
      <div class="open">
        <div class="form-panel">
          {#if data.companies.length > 0}<h3>{$t('Another company')}</h3>{/if}
          {#if kept && lines > 0 && !open}<p class="alert alert--ok">{lines === 1 ? $t('We keep your line ready. First open your account, then you order it.') : $t('We keep your {n} lines ready. First open your account, then you order them.', { n: lines })}</p>{/if}
          <CompanyForm countries={data.countries} on:done={(e) => goto($l(`/company?id=${e.detail.id}`))} />
        </div>
        <div class="how">
          <h3>{$t('How we check')}</h3>
          <ul>
            {#if data.codes}<li>{$t('You confirm your email address with a code.')}</li>{/if}
            <li>{$t('Your licence number and tax number have to look right, and not be here already.')}</li>
            <li>{data.lines.own === null ? $t('You start with {n} lines. Message us when you need more.', { n: data.lines.free }) : $t('With an address of your own company, such as you@yourcompany.com, you can have {n} lines. With a free address, such as Gmail, {free}.', { n: data.lines.own, free: data.lines.free })}</li>
            <li>{$t('Is your company here already? Then a person looks at it first.')}</li>
          </ul>
          <p class="fine">{$t('We can’t look in the government’s register. If something turns out not to be right, we can stop the account.')}</p>
        </div>
      </div>
    {/if}
  </section>

  <div class="halves">
    <Steps title={$t('From sign-up to online')} {steps} />
    <Questions title={$t('Good to know')} {questions} />
  </div>

  <section id="message">
    <div class="row-head"><h2>{$t('Something the site can’t do?')}</h2></div>
    <div class="write">
      <p>{$t('For selling Telebey, for a very large team, or for anything else. A person reads it and answers by email.')}</p>
      <form class="form-panel stack" on:submit|preventDefault={message}>
        <div class="two">
          <label class="field">{$t('Full name')}<input class="input" autocomplete="name" required maxlength="100" bind:value={from} /></label>
          <label class="field">{$t('Email')}<input class="input" type="email" autocomplete="email" required maxlength="200" bind:value={email} /></label>
          <label class="field">{$t('Company')}<input class="input" autocomplete="organization" required maxlength="100" bind:value={firm} /></label>
          <label class="field">{$t('What is it about?')}
            <select class="input" value={about || subjects[0]} on:change={(e) => (about = e.currentTarget.value)}>{#each subjects as s (s)}<option value={s}>{s}</option>{/each}</select>
          </label>
        </div>
        <label class="field">{$t('Your message')}<textarea class="input" rows="5" required maxlength="4000" bind:value={text}></textarea></label>
        {#if sendError}<p class="alert alert--err" role="alert">{sendError}</p>{/if}
        {#if sent}<p class="alert alert--ok" role="status">{$t('We’ve got your message. Your reference is {id}.', { id: sent })}</p>{/if}
        <button type="submit" class="btn" disabled={sending}>{sending ? $t('Sending…') : $t('Send message')}</button>
      </form>
    </div>
  </section>
</div>

<style>
  .parts { display: grid; gap: clamp(3rem, 6vw, 4.75rem); padding-block: clamp(2.5rem, 5vw, 4rem) clamp(3rem, 6vw, 4.75rem); }
  .parts > * { min-width: 0; }

  .kind { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr); align-items: center; margin-top: 1.1rem; }
  .kind .art { display: grid; place-items: center; min-height: 23rem; padding-inline-end: 2.5rem; border-radius: var(--r-l); transition: background-color 200ms ease; }
  .kind img { width: min(15rem, 80%); animation: pop 260ms cubic-bezier(0.2, 0.9, 0.3, 1); }
  @keyframes pop { from { transform: scale(0.92) rotate(-4deg); } }
  .kind .box { position: relative; margin-inline-start: -2.5rem; padding: clamp(1.35rem, 3vw, 2.1rem); border-radius: 20px; background: #fff; box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
  .kind h3 { font-size: clamp(1.45rem, 2.6vw, 1.9rem); }
  .kind p { margin-top: 0.6rem; font-size: 1.1rem; }
  .kind ul, .how ul { display: grid; gap: 0.55rem; margin: 1rem 0 1.4rem; padding: 0; list-style: none; color: var(--ink); }
  .kind li, .how li { position: relative; padding-inline-start: 1.9rem; }
  .kind li::before, .how li::before { content: ''; position: absolute; inset-inline-start: 0; top: 0.22rem; width: 1.2rem; height: 1.2rem; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%230c6b50' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 10.5l4.2 4.2 8.8-9.4'/%3E%3C/svg%3E") center / contain no-repeat; }

  .price-head { align-items: center; }
  .cost { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: clamp(1.5rem, 5vw, 4rem); align-items: start; }
  .plans { margin: 0; padding: 0; list-style: none; }
  .plans li { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.95rem 0; border-bottom: 1.5px solid var(--line); }
  .plans li:first-child { padding-top: 0; }
  .plans h3 { font-size: 1.25rem; }
  .qty { flex: none; display: flex; align-items: center; }
  .qty button { width: 44px; height: 44px; border: 0; border-radius: var(--r-s); background: var(--pale); color: var(--ink); font-size: 1.35rem; font-weight: 700; line-height: 1; }
  .qty button:disabled { opacity: 0.45; cursor: default; }
  .qty output { min-width: 2.75rem; text-align: center; font-weight: 700; color: var(--ink); }
  aside { display: grid; gap: 0.9rem; color: var(--ink); }
  .sum { font-weight: 600; }
  .sum strong { font-family: var(--font-display); font-weight: 900; font-size: 2.9rem; line-height: 1; letter-spacing: -0.03em; }

  .mine { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr)); gap: 0.8rem; margin-bottom: 1.5rem; }
  .mine a { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 1.1rem 1.25rem; color: var(--ink); }
  .mine a:hover { border-color: var(--deep); }
  .mine strong { overflow-wrap: anywhere; }
  .mine span { color: var(--deep); font-weight: 700; }
  .open { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: clamp(1.75rem, 5vw, 4rem); align-items: start; }
  .open h3 { margin-bottom: 1rem; font-size: 1.45rem; }
  .open .alert { margin-bottom: 1.1rem; }
  .how ul { margin-top: 0; gap: 0.8rem; }

  .halves { display: grid; gap: clamp(3rem, 6vw, 4.75rem) clamp(2rem, 6vw, 5rem); }
  @media (min-width: 861px) { .halves { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); } }

  .write { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.9fr); gap: clamp(1.25rem, 5vw, 4rem); align-items: start; }
  .write > p { font-size: 1.15rem; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 1.1rem; }
  .two > * { min-width: 0; }

  @media (max-width: 900px) { .cost, .open, .write { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) {
    .kind { grid-template-columns: minmax(0, 1fr); }
    .kind .art { min-height: 14rem; padding: 0 0 2.5rem; }
    .kind img { width: 10rem; }
    .kind .box { margin: -2.75rem 0.85rem 0; }
    .price-head { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }
    .two { grid-template-columns: minmax(0, 1fr); }
  }
</style>
