<script lang="ts">
  import type { TelebeyPlan } from '$lib/data/telebey';
  import { comma, l, media, t } from '$lib/i18n';

  /** Cheapest first. */
  export let plans: TelebeyPlan[];

  export let picked = plans.find((p) => p.popular)?.id ?? plans[0]?.id ?? '';
  $: plan = plans.find((p) => p.id === picked) ?? plans[0];
  const days = (p: TelebeyPlan) => p.days ?? 30;
</script>

<div class="pick">
  <div class="choose" role="radiogroup" aria-labelledby="how-much">
    <p id="how-much">{$t('How much data do you need?')}</p>
    <div class="options">
      {#each plans as p (p.id)}
        <label class:on={picked === p.id}>
          <input type="radio" name="data" value={p.id} bind:group={picked} />
          <span class="mini {p.tone}" aria-hidden="true"><i class="sim-shape"></i></span>
          <span class="what"><b>{$t(p.data)}</b> <span class="name">{$t(p.name)}</span></span>
          <span class="cost">${p.price}<span class="for">&nbsp;{$t('for {n} days', { n: days(p) })}</span></span>
        </label>
      {/each}
    </div>
  </div>

  <div class="cover" aria-live="polite">
    <div class="stage {plan.tone}" aria-hidden="true">
      <img class="mast" src="/stickers/five-g.svg" alt="" width="170" height="170" />
      {#key plan.id}
        <div class="card sim-shape" class:long={$t(plan.data).length > 5}>
          <span>{$t(plan.data)}</span>
          <svg viewBox="0 0 76 60" width="92" height="73">
            <rect x="2" y="2" width="72" height="56" rx="11" fill="#fff" stroke="#10203a" stroke-width="4" />
            <path d="M26 2v56M50 2v56M2 30h24M50 30h24" stroke="#10203a" stroke-width="4" fill="none" />
          </svg>
        </div>
      {/key}
      <img class="bey" src={$media('home.pick', '/stickers/hello.svg')} alt="" width="210" height="210" />
    </div>
    <div class="text">
      <div class="about">
        {#if plan.popular}<span class="ours">{$t('Our pick')}</span>{/if}
        <h3>{$t(plan.name)}</h3>
        <p>{$t(plan.description)}</p>
        {#if plan.countries?.length}<p>{$t('Works in')} {plan.countries.length > 3 ? $t('{n} countries', { n: plan.countries.length }) : plan.countries.map((c) => $t(c)).join($comma)}</p>{/if}
      </div>
      <div class="buy">
        <div class="price"><strong>${plan.price}</strong> {$t('for {n} days', { n: days(plan) })}</div>
        <a class="btn btn--ink" href={$l(`/cart?add=${plan.id}`)} rel="nofollow">{$t('Choose {name}', { name: $t(plan.name) })}</a>
      </div>
    </div>
  </div>
</div>

<style>
  .pick { display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); gap: clamp(1.5rem, 4vw, 3rem); align-items: start; }
  .cover { grid-area: 1 / 1; min-width: 0; }
  .choose { grid-area: 1 / 2; min-width: 0; }

  .yellow { --tone: var(--yellow); --tint: #fff1c4; }
  .coral { --tone: #ff8a6e; --tint: #ffe0d8; }
  .mint { --tone: #5fd6b4; --tint: #d2f4ea; }
  .blue { --tone: #7cc2f8; --tint: #d9edfe; }

  #how-much { margin-bottom: 0.6rem; font-weight: 600; color: var(--muted); }
  .options { display: grid; gap: 0.35rem; }
  label { position: relative; display: grid; grid-template-columns: 5.25rem 1fr; column-gap: 1rem; align-items: center; padding: 0.55rem; border-radius: 20px; color: var(--ink); cursor: pointer; }
  label:hover { background: #f4f8fc; }
  label.on { background: var(--pale); }
  label:focus-within { outline: 3px solid var(--ink); outline-offset: 2px; }
  input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
  .mini { grid-row: span 2; display: grid; place-items: center; height: 5.25rem; border-radius: var(--r-m); background: var(--tint); }
  .mini i { --notch: 14px; position: relative; width: 2.6rem; height: 3.35rem; border-radius: 8px; background: var(--tone); }
  .mini i::after { content: ''; position: absolute; left: 8px; bottom: 9px; width: 15px; height: 12px; border-radius: 3px; background: #fff; box-shadow: 0 0 0 1.5px var(--ink); }
  .what { align-self: end; }
  .what b { font-family: var(--font-display); font-weight: 800; font-size: 1.3rem; line-height: 1.2; }
  .name { margin-inline-start: 0.3rem; font-weight: 600; }
  .cost { align-self: start; color: var(--muted); }

  .stage { position: relative; height: 25rem; border-radius: var(--r-l); background: var(--tint); overflow: hidden; transition: background-color 200ms ease; }
  /* A SIM card looks the same in Arabic, so nothing in it is mirrored. */
  .card { direction: ltr; position: absolute; left: 50%; top: 2.75rem; display: flex; flex-direction: column; justify-content: space-between; width: 15.5rem; height: 19.5rem; margin-left: -7.75rem; padding: 1.5rem 1.6rem 3.25rem; background: var(--tone); color: var(--ink); transform: rotate(-5deg); animation: drop 280ms cubic-bezier(0.2, 0.9, 0.3, 1); }
  @keyframes drop { from { transform: translateY(-34px) rotate(-9deg); } }
  .card span { font-family: var(--font-display); font-weight: 900; font-size: 4.4rem; line-height: 1; letter-spacing: -0.04em; }
  .card.long span { font-size: 2.6rem; }
  .bey { position: absolute; right: calc(50% - 17.5rem); top: 4.75rem; width: 12.5rem; transform: rotate(4deg); }
  .mast { position: absolute; left: calc(50% - 17.5rem); top: 5.5rem; width: 10.25rem; transform: rotate(-7deg); }

  .text { position: relative; display: flex; gap: 1.5rem 2rem; align-items: center; justify-content: space-between; margin: -4rem 1.35rem 0; padding: 1.5rem 1.6rem; border-radius: 20px; background: #fff; box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
  .about { min-width: 0; }
  .ours { color: var(--deep); font-weight: 700; font-size: 0.97rem; }
  h3 { font-size: 1.7rem; }
  .about p { margin-top: 0.45rem; }
  .buy { flex: none; display: grid; gap: 0.75rem; justify-items: stretch; text-align: center; }
  .price { color: var(--ink); font-weight: 600; }
  .price strong { font-family: var(--font-display); font-weight: 900; font-size: 2.1rem; line-height: 1; letter-spacing: -0.03em; }

  @media (max-width: 860px) {
    .pick { grid-template-columns: minmax(0, 1fr); gap: 1.1rem; }
    .cover, .choose { grid-area: auto; }
    .options { grid-auto-flow: column; grid-auto-columns: minmax(4.9rem, 1fr); gap: 0.45rem; margin-inline: calc(var(--gutter) * -1); padding: 4px var(--gutter); overflow-x: auto; scrollbar-width: none; }
    .options::-webkit-scrollbar { display: none; }
    label { display: block; padding: 0.6rem 0.4rem 0.55rem; border-radius: 16px; background: var(--pale); text-align: center; line-height: 1.25; }
    label:hover { background: #d3e8fc; }
    label.on { background: var(--ink); color: #fff; }
    .mini, .name, .for { display: none; }
    .what { display: block; }
    .what b { font-size: 1.2rem; }
    label.on .cost { color: #cfdcec; }
  }
  @media (max-width: 600px) {
    .stage { height: 17.5rem; }
    .card { top: 2rem; width: 12rem; height: 15.5rem; margin-left: -6rem; padding: 1.1rem 1.3rem 4.9rem; }
    .card span { font-size: 3.4rem; }
    .card.long span { font-size: 2rem; }
    .card svg { width: 72px; height: 57px; }
    .bey { top: 4.5rem; right: calc(50% - 11.25rem); width: 8.5rem; }
    .mast { top: 6rem; left: calc(50% - 11rem); width: 7rem; }
    .text { flex-direction: column; align-items: stretch; gap: 1.1rem; margin: -3rem 0.85rem 0; padding: 1.2rem 1.25rem 1.25rem; }
    .buy { grid-template-columns: auto 1fr; align-items: center; gap: 1rem; text-align: start; }
    .price strong { display: block; }
  }
</style>
