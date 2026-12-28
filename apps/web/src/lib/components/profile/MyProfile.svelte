<script lang="ts">
  import { onMount } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import ContinueListening from '$components/audio/ContinueListening.svelte';
  import ContinueReading from '$components/books/ContinueReading.svelte';
  import { deviceAccount, watchDevice } from '$lib/invest/deviceStore';
  import { squarePhoto } from '$lib/profile/photo';
  import { stickers } from '$lib/stickers';
  import { NAME_MOST, deviceProfile, faces, isPhoto, keepProfile } from '$lib/stores/deviceProfile';
  import { deviceSaves } from '$lib/stores/deviceSaves';
  import MyCard from './MyCard.svelte';
  import ProfilePicture from './ProfilePicture.svelte';
  import Tiles from './Tiles.svelte';

  /** The profile of a visitor without an account: it is about this browser, and stays in it. */
  export let canLogIn = false;

  onMount(watchDevice);

  let editing = false;
  let name = '';
  let problem = '';
  /** Stays among the choices while someone looks at the drawings. */
  let photo = '';
  $: if (isPhoto($deviceProfile)) photo = $deviceProfile.picture;
  $: ({ picture } = $deviceProfile);
  $: known = !!($deviceProfile.name || picture);

  function edit() {
    name = $deviceProfile.name;
    editing = !editing;
    problem = '';
  }
  function change(part: { name?: string; picture?: string }) {
    const kept = keepProfile({ ...$deviceProfile, ...part });
    problem = kept ? '' : 'This browser keeps nothing for websites. Your profile is gone when you close the page.';
  }
  async function take(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      change({ picture: await squarePhoto(file) });
    } catch {
      problem = 'This file can’t be used as a picture. Choose a JPG or PNG.';
    }
  }

  const count = (list: typeof $deviceSaves, kinds: string[]) => list.filter((s) => kinds.includes(s.kind)).length;
  const some = (n: number, one: string, more: string, none: string) => (n ? `${n} ${n === 1 ? one : more}` : none);
  $: yours = [
    { href: '/saved', title: 'Saved', text: some(count($deviceSaves, ['content']), 'story or show', 'stories and shows', 'Stories and shows you keep') },
    { href: '/markets/watchlist', title: 'Watchlist', text: some(count($deviceSaves, ['stock', 'crypto']), 'coin or stock', 'coins and stocks', 'Coins and stocks you follow') },
    { href: '/homenet/wishlist', title: 'Homes', text: some(count($deviceSaves, ['home']), 'home', 'homes', 'Homes you saved on HomeNet') },
    { href: '/invest/account', title: 'Practice account', text: $deviceAccount ? 'Your practice money and orders' : 'Try investing with practice money' },
    { href: '/settings', title: 'Settings', text: 'See or delete what this browser keeps' }
  ];
</script>

<SeoHead title="Your profile — Arabic Diraco" description="Your name and picture, your card, and what you saved." noIndex={true} />

<div class="au-page">
  <header>
    <span class="ring"><ProfilePicture {picture} size="6rem" /></span>
    <div class="who">
      <h1 dir="auto">{$deviceProfile.name || 'Your profile'}</h1>
      <p>
        Your profile stays on this device. You don’t need an account.
        {#if canLogIn}<a href="/login?redirectTo=/profile" data-sveltekit-reload>Log in</a> to have one on all your devices.{/if}
      </p>
    </div>
    <button type="button" class="ad-btn ad-btn--auto" class:ad-btn--outline={known || editing} aria-expanded={editing} aria-controls="edit-profile" on:click={edit}>
      {editing ? 'Done' : known ? 'Edit' : 'Add your name and picture'}
    </button>
  </header>

  <div id="edit-profile" hidden={!editing}>
    {#if editing}
      <div class="ad-form edit">
        <div class="ad-field name">
          <label for="my-name">Your name</label>
          <input
            id="my-name"
            class="ad-input"
            type="text"
            dir="auto"
            maxlength={NAME_MOST}
            autocomplete="name"
            autocapitalize="words"
            spellcheck="false"
            enterkeyhint="done"
            bind:value={name}
            on:input={() => change({ name })}
            on:keydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
        </div>

        <fieldset>
          <legend>Your picture</legend>
          <div class="faces">
            <label class="file">
              <input type="file" accept="image/*" on:change={(e) => take(e.currentTarget)} />
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2.2h5.6L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" /><circle cx="12" cy="13" r="3.4" /></svg>
              Choose a photo
            </label>
            {#each [...(photo ? [photo] : []), '', ...faces] as choice (choice)}
              <label class="face">
                <input type="radio" name="face" value={choice} checked={picture === choice} on:change={() => change({ picture: choice })} />
                <ProfilePicture picture={choice} size="3.5rem" />
                <span class="hide">{choice === photo && photo ? 'Your photo' : choice ? stickers[choice as (typeof faces)[number]].label : 'Diraco'}</span>
              </label>
            {/each}
          </div>
        </fieldset>
        <p class="ad-hint">A photo is made small on this device and stays here. We don’t get it.</p>
      </div>
    {/if}
  </div>
  <p class="ad-error" role="alert">{problem}</p>

  <div class="two">
    <MyCard />
    <section class="au-section" aria-labelledby="yours-h">
      <h2 class="au-section-title" id="yours-h">Also yours</h2>
      <Tiles items={yours} />
    </section>
  </div>

  <div class="on">
    <ContinueReading most={3} />
    <ContinueListening most={3} />
  </div>
</div>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }

  .ring {
    border-radius: 50%;
    box-shadow: 0 0 0 4px #ffffff, var(--shadow-lg);
  }

  .who {
    flex: 1;
    min-width: 0;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.75rem, 4vw, 2.5rem);
    font-weight: 700;
    line-height: 1.1;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .who p {
    max-width: 32rem;
    margin: 0.5rem 0 0;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .who a {
    font-weight: 600;
    color: var(--ad-palm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .edit {
    max-width: 44rem;
    margin-top: 2rem;
    gap: 1.25rem;
  }

  .name {
    max-width: 26rem;
  }

  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    margin-bottom: 0.625rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-text);
  }

  .faces {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .file,
  .face {
    position: relative;
    cursor: pointer;
  }

  .file {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 3.5rem;
    padding: 0 1.25rem 0 1rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-family: var(--ad-heading-font);
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .file:hover {
    background: var(--ad-fill-hover);
  }

  .file svg {
    width: 1.375rem;
    height: 1.375rem;
  }

  .face {
    border-radius: 50%;
  }

  .file input,
  .face input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .face:has(input:checked) {
    box-shadow: 0 0 0 3px #ffffff, 0 0 0 5px var(--ad-ink);
  }

  .file:focus-within,
  .face:has(input:focus-visible) {
    outline: 2px solid var(--ad-ink);
    outline-offset: 6px;
  }

  .hide {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .ad-hint,
  .ad-error {
    margin: 0;
  }

  .ad-error:not(:empty) {
    margin-top: 0.75rem;
  }

  .two {
    display: grid;
    grid-template-columns: minmax(0, 26rem) minmax(0, 1fr);
    gap: 3rem;
  }

  .two :global(ul) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .on {
    margin-top: 3rem;
  }

  @media (max-width: 860px) {
    .two {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
  }

  @media (max-width: 640px) {
    header {
      flex-wrap: wrap;
      gap: 1rem;
    }

    .who {
      flex-basis: 100%;
    }

    .two :global(ul) {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
