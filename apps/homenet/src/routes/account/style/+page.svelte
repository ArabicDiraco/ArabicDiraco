<script lang="ts">
  import { flip } from 'svelte/animate';
  import { enhance } from '$app/forms';
  import {
    BANNERS,
    SEARCH_TABS,
    SECTIONS,
    THEMES,
    TITLE_MAX,
    styleVars,
    type BannerKey,
    type HomeStyle,
    type SectionKey,
    type ThemeKey
  } from '$lib/homeStyle';
  import { href, t } from '$lib/i18n/stores';
  export let data;
  export let form;

  let style: HomeStyle;
  let order: { key: SectionKey; on: boolean }[] = [];

  function read(saved: HomeStyle) {
    style = { ...saved };
    const hidden = (Object.keys(SECTIONS) as SectionKey[]).filter((key) => !saved.sections.includes(key));
    order = [...saved.sections.map((key) => ({ key, on: true })), ...hidden.map((key) => ({ key, on: false }))];
  }
  $: read(data.profile.homeStyle);

  function move(i: number, by: number) {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    order = next;
  }

  const themes = Object.entries(THEMES) as [ThemeKey, (typeof THEMES)[ThemeKey]][];
  // HomeNet's own photo is only offered when Admin has uploaded one.
  $: picture = (key: BannerKey) => (key === 'custom' ? data.settings.bannerImage : BANNERS[key].src);
  $: banners = (Object.keys(BANNERS) as BannerKey[])
    .filter((key) => key !== 'custom' || data.settings.bannerImage)
    .map((key) => ({ key, label: BANNERS[key].label, src: picture(key) }));
  $: colours = (key: ThemeKey) => (key === 'custom' ? data.settings.colors : THEMES[key]);
</script>

<h1>{$t('My home page')}</h1>
<p class="st-lead">{$t('Choose how HomeNet looks for you. Only you see this home page; your colour also appears on your seller page.')}</p>

{#if form?.saved}
  <p class="ad-alert ad-alert--success" role="status">
    {$t('Your home page is saved.')} <a href={$href('/')}>{$t('Open home page ›')}</a>
  </p>
{/if}

<div class="st">
  <form method="POST" action="?/save" use:enhance={() => ({ update }) => update({ reset: false })}>
    <fieldset>
      <legend>{$t('Colours')}</legend>
      <div class="st-row">
        {#each themes as [key, theme]}
          <label class="st-theme" class:on={style.theme === key}>
            <input type="radio" name="theme" value={key} bind:group={style.theme} />
            <span class="st-swatch" style="background:linear-gradient(135deg, {colours(key).panel} 50%, {colours(key).action} 50%)"></span>
            {$t(theme.label)}
          </label>
        {/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>{$t('Banner')}</legend>
      <div class="st-row">
        {#each banners as banner (banner.key)}{@const key = banner.key}
          <label class="st-banner" class:on={style.banner === key}>
            <input type="radio" name="banner" value={key} bind:group={style.banner} />
            {#if banner.src}<img src={banner.src} alt="" />{:else}<span class="st-none"></span>{/if}
            {$t(banner.label)}
          </label>
        {/each}
      </div>
    </fieldset>

    <label class="st-field">
      <span>{$t('Your own title (optional)')}</span>
      <input class="ad-input" name="title" maxlength={TITLE_MAX} bind:value={style.title} placeholder={$t('e.g. Our search for a home by the sea')} />
    </label>

    <div class="hn-form-grid">
      <label>
        <span>{$t('Corners')}</span>
        <select class="ad-select" name="corners" bind:value={style.corners}>
          <option value="round">{$t('Round')}</option>
          <option value="square">{$t('Straight')}</option>
        </select>
      </label>
      <label>
        <span>{$t('Start with')}</span>
        <select class="ad-select" name="tab" bind:value={style.tab}>
          {#each Object.entries(SEARCH_TABS) as [key, label]}<option value={key}>{$t(label)}</option>{/each}
        </select>
      </label>
    </div>

    <label class="st-check">
      <input type="checkbox" name="shortcuts" bind:checked={style.shortcuts} />
      {$t('Show the shortcut cards under the search box')}
    </label>

    <fieldset>
      <legend>{$t('Sections, from top to bottom')}</legend>
      <ul>
        {#each order as item, i (item.key)}
          <li animate:flip={{ duration: 220 }}>
            <label class="st-check">
              {#if item.key === 'listings'}
                <input type="checkbox" checked disabled />
                <input type="hidden" name="sections" value="listings" />
              {:else}
                <input type="checkbox" name="sections" value={item.key} bind:checked={item.on} />
              {/if}
              {$t(SECTIONS[item.key])}
            </label>
            <button type="button" disabled={i === 0} aria-label={$t('Move {name} up', { name: $t(SECTIONS[item.key]) })} on:click={() => move(i, -1)}>↑</button>
            <button type="button" disabled={i === order.length - 1} aria-label={$t('Move {name} down', { name: $t(SECTIONS[item.key]) })} on:click={() => move(i, 1)}>↓</button>
          </li>
        {/each}
      </ul>
    </fieldset>

    <div class="hn-form-actions">
      <button class="ad-btn">{$t('Save my home page')}</button>
      <button class="ad-btn ad-btn--outline" formaction="?/reset">{$t('Back to standard')}</button>
    </div>
  </form>

  <div class="st-preview" aria-hidden="true">
    <span>{$t('Preview')}</span>
    <div class="pv" style={styleVars(style, data.settings.colors)}>
      {#if picture(style.banner)}
        <div class="pv-banner">
          <img src={picture(style.banner)} alt="" />
          {#if style.title}<strong>{style.title}</strong>{/if}
        </div>
      {:else if style.title}
        <strong class="pv-title">{style.title}</strong>
      {/if}
      <div class="pv-panel"><i></i><b></b></div>
      {#if style.shortcuts}<div class="pv-cards"><i></i><i></i><i></i><i></i></div>{/if}
      {#each order.filter((o) => o.on || o.key === 'listings') as item (item.key)}
        <div class="pv-section" animate:flip={{ duration: 260 }}>
          <small>{$t(SECTIONS[item.key])}</small>
          <div class="pv-cards pv-cards--3"><i></i><i></i><i></i></div>
        </div>
      {/each}
    </div>
  </div>
</div>

<style>
  .st-lead {
    max-width: 60ch;
    margin: -0.75rem 0 1.5rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .ad-alert a {
    font-weight: 600;
    text-decoration: underline;
  }

  .st {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 2rem;
    align-items: start;
  }

  form {
    display: grid;
    gap: 1.5rem;
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend,
  .st-field span {
    margin-bottom: 0.6rem;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .st-field span {
    display: block;
  }

  .st-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .st-theme,
  .st-banner {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 0.4rem;
    padding: 0.6rem;
    border: 2px solid var(--ad-line);
    border-radius: 14px;
    font-size: 0.8rem;
    font-weight: 600;
    text-align: center;
    cursor: pointer;
    transition: border-color 160ms ease, transform 160ms ease;
  }

  .st-theme:hover,
  .st-banner:hover {
    transform: translateY(-2px);
  }

  .st-theme.on,
  .st-banner.on {
    border-color: var(--ad-ink);
  }

  .st-theme:focus-within,
  .st-banner:focus-within {
    outline: 3px solid rgba(0, 113, 179, 0.3);
  }

  .st-row input {
    position: absolute;
    opacity: 0;
  }

  .st-theme {
    width: 96px;
  }

  .st-swatch {
    width: 44px;
    height: 44px;
    border-radius: 50%;
  }

  .st-banner img,
  .st-none {
    width: 112px;
    height: 66px;
    border-radius: 9px;
    object-fit: cover;
  }

  .st-none {
    background: repeating-linear-gradient(45deg, var(--ad-fill) 0 8px, #ffffff 8px 16px);
  }

  .st-check {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.92rem;
    cursor: pointer;
  }

  .st-check input {
    width: 18px;
    height: 18px;
    accent-color: var(--ad-ink);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.55rem 0;
    border-bottom: 1px solid var(--ad-line);
    background: #ffffff;
  }

  li .st-check {
    flex: 1;
  }

  li button {
    width: 34px;
    height: 34px;
    border: 0;
    border-radius: 9px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-size: 1rem;
    cursor: pointer;
  }

  li button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .hn-form-actions {
    margin-top: 0;
  }

  .st-preview {
    position: sticky;
    top: 88px;
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .pv {
    margin-top: 0.6rem;
    padding: 0.75rem;
    border: 1px solid var(--ad-line);
    border-radius: 18px;
    box-shadow: var(--shadow-lg);
    overflow: hidden;
  }

  .pv-banner {
    position: relative;
    margin-bottom: calc(var(--hn-radius) * -1);
    overflow: hidden;
    border-radius: var(--hn-radius) var(--hn-radius) 0 0;
  }

  .pv-banner img {
    width: 100%;
    height: 96px;
    object-fit: cover;
  }

  .pv-banner strong {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    padding: 1.2rem 0.6rem 1.2rem;
    color: #ffffff;
    overflow-wrap: anywhere;
    background: linear-gradient(transparent, rgba(10, 14, 22, 0.72));
  }

  .pv-title {
    display: block;
    padding: 0.4rem 0 0.6rem;
    font-size: 1rem;
    color: var(--ad-ink);
    overflow-wrap: anywhere;
  }

  .pv-panel {
    position: relative;
    display: flex;
    gap: 6px;
    padding: 12px 10px;
    border-radius: var(--hn-radius);
    background: var(--hn-panel);
    transition: background 260ms ease, border-radius 260ms ease;
  }

  .pv-panel i {
    flex: 1;
    height: 16px;
    border-radius: 4px;
    background: #ffffff;
  }

  .pv-panel b {
    width: 40px;
    border-radius: 4px;
    background: var(--hn-action);
    transition: background 260ms ease;
  }

  .pv-cards {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    margin-top: 8px;
  }

  .pv-cards i {
    height: 18px;
    border-radius: calc(var(--hn-radius) / 2.5);
    background: var(--ad-fill);
    transition: border-radius 260ms ease;
  }

  .pv-cards--3 {
    grid-template-columns: repeat(3, 1fr);
    margin-top: 4px;
  }

  .pv-cards--3 i {
    height: 34px;
    border-bottom: 5px solid var(--hn-action);
  }

  .pv-section {
    margin-top: 10px;
    font-size: 0.72rem;
  }

  @media (max-width: 1000px) {
    .st {
      grid-template-columns: minmax(0, 1fr);
    }

    .st-preview {
      position: static;
      max-width: 320px;
      order: -1;
    }
  }
</style>
