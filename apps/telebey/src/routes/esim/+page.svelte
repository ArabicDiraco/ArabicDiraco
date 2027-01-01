<script lang="ts">
  import { l, t } from '$lib/i18n';
  import InstallSteps from '$lib/components/InstallSteps.svelte';
</script>

<svelte:head>
  <title>{$t('Add an eSIM to your phone | Telebey')}</title>
  <meta name="description" content={$t('Check if your phone takes an eSIM and add it in four steps, on iPhone and Android.')} />
</svelte:head>

<section class="page-head page-head--blue">
  <div class="tb-container head-split">
    <div>
      <h1>{$t('Add an eSIM to your phone')}</h1>
      <p>{$t('An eSIM is a SIM without the card. You scan a code and your phone does the rest.')}</p>
      <div class="btn-row">
        <a class="btn btn--ink" href={$l('/manage-data')}>{$t('Show my code')}</a>
        <a class="btn btn--white" href={$l('/plans')}>{$t('I need a plan first')}</a>
      </div>
    </div>
    <img src="/stickers/five-g.svg" alt="" width="270" height="270" />
  </div>
</section>

<section class="section">
  <div class="tb-container check">
    <h2>{$t('Does your phone take one?')}</h2>
    <ol>
      <li><strong>{$t('Dial *#06#')}</strong><p>{$t('Do you see a number called EID? Then your phone takes an eSIM.')}</p></li>
      <li><strong>{$t('Check the lock')}</strong><p>{$t('Your phone can’t be tied to another network. On an iPhone, look for “No SIM restrictions” under Settings, General, About.')}</p></li>
      <li><strong>{$t('Find Wi-Fi')}</strong><p>{$t('Your phone needs internet while it adds the eSIM.')}</p></li>
    </ol>
  </div>
</section>

<div class="tb-container install"><InstallSteps /></div>

<style>
  .check { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 2rem; }
  ol { margin: 0; padding: 0; list-style: none; }
  li { padding: 1.1rem 0; border-bottom: 1.5px solid var(--line); }
  li:first-child { padding-top: 0; }
  strong { font-family: var(--font-display); font-size: 1.25rem; color: var(--ink); }
  li p { margin: 0.2rem 0 0; }
  .install { padding-bottom: 4rem; }
  @media (max-width: 760px) { .check { grid-template-columns: 1fr; } }
</style>
