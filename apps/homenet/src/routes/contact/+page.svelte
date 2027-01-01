<script lang="ts">
  import { enhance } from '$app/forms';
  import CmsBlocks from '$lib/components/CmsBlocks.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import Sticker from '$lib/components/Sticker.svelte';
  import { href, t } from '$lib/i18n/stores';

  export let data;
  export let form;

  let f = { name: '', email: '', phone: '', message: '', ...(form && 'values' in form ? form.values : {}) };
  let sending = false;

  $: page = data.cms?.page;
  $: email = data.site?.contactEmail || 'desk@homenet.ae';
  $: phone = data.site?.contactPhone;
</script>

<Seo
  title={page?.seoTitle || $t('{title} | HomeNet (homenet.ae)', { title: $t('Contact') })}
  description={page?.seoDescription || page?.summary || $t('Ask us about a home, a viewing, or placing your own home.')}
/>

<div class="hn-container ct">
  <div class="ct-head">
    <h1>{page?.title || $t('Contact HomeNet')}</h1>
    <p>{page?.summary || $t('Ask us about a home, a viewing, or placing your own home.')}</p>
  </div>

  <div class="ct-grid">
    <section>
      {#if form?.sent}
        <div class="ct-sent" role="status">
          <Sticker name="sent" size="92px" />
          <h2>{$t('Your message is sent')}</h2>
          <p>{$t('We answer by email or phone.')}</p>
          <a class="ad-btn" href={$href('/')}>{$t('Search homes')}</a>
        </div>
      {:else}
        {#if form?.error}<p class="ad-alert ad-alert--error" role="alert">{form.error}</p>{/if}
        <form
          method="POST"
          use:enhance={() => {
            sending = true;
            return async ({ update }) => {
              await update({ reset: false });
              sending = false;
            };
          }}
        >
          <div class="hn-form-grid">
            <label class="span-2">
              <span>{$t('Full name')}</span>
              <input class="ad-input" name="name" required maxlength="80" autocomplete="name" bind:value={f.name} />
            </label>
            <label>
              <span>{$t('Email address')}</span>
              <input class="ad-input" type="email" dir="ltr" name="email" required maxlength="160" autocomplete="email" bind:value={f.email} />
            </label>
            <label>
              <span>{$t('Phone number (optional)')}</span>
              <input class="ad-input" type="tel" dir="ltr" name="phone" maxlength="40" autocomplete="tel" bind:value={f.phone} />
            </label>
            <label class="span-2">
              <span>{$t('Your message')}</span>
              <textarea class="ad-textarea" name="message" rows="6" required maxlength="2000" bind:value={f.message}></textarea>
            </label>
          </div>
          <div class="hn-form-actions">
            <button class="ad-btn" disabled={sending}>{$t(sending ? 'Sending…' : 'Send')}</button>
          </div>
        </form>
      {/if}
    </section>

    <aside>
      <h2>{$t('HomeNet desk')}</h2>
      <dl>
        <dt>{$t('Email')}</dt>
        <dd><a href="mailto:{email}"><bdi dir="ltr">{email}</bdi></a></dd>
        {#if phone}
          <dt>{$t('Phone')}</dt>
          <dd><a href="tel:{phone.replace(/[^+\d]/g, '')}"><bdi dir="ltr">{phone}</bdi></a></dd>
        {/if}
        <dt>{$t('Address')}</dt>
        <dd>{data.site?.address || $t('Dubai, United Arab Emirates')}</dd>
      </dl>
      <p>
        {$t('Looking for a quick answer?')}
        <a href={$href('/agents')}>{$t('Frequently asked questions')}</a>
      </p>
    </aside>
  </div>

  {#if page}<CmsBlocks site={data.site} sections={page.sections} collections={data.cms?.collections ?? {}} />{/if}
</div>

<style>
  .ct {
    padding-block: 2.5rem 3.5rem;
  }

  .ct-head {
    max-width: 62ch;
    margin-bottom: 2rem;
  }

  h1 {
    font-size: clamp(1.9rem, 4vw, 2.7rem);
  }

  .ct-head p {
    margin: 0.7rem 0 0;
    font-size: 1.02rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .ct-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    gap: 3rem;
    align-items: start;
  }

  .ct-sent {
    display: grid;
    justify-items: start;
    gap: 0.6rem;
  }

  .ct-sent p {
    margin: 0 0 0.6rem;
    color: var(--ad-muted);
  }

  section > .ad-alert {
    margin: 0 0 1rem;
  }

  aside {
    padding-inline-start: 2rem;
    border-inline-start: 1px solid var(--ad-line);
  }

  h2 {
    font-size: 1.25rem;
  }

  dl {
    margin: 1rem 0 1.5rem;
  }

  dt {
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  dd {
    margin: 0.15rem 0 1rem;
    font-weight: 600;
    color: var(--ad-ink);
    overflow-wrap: anywhere;
  }

  aside p {
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  aside a {
    color: var(--hn-action);
  }

  aside a:hover {
    text-decoration: underline;
  }

  @media (max-width: 820px) {
    .ct-grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.25rem;
    }

    aside {
      padding: 1.75rem 0 0;
      border-inline-start: none;
      border-top: 1px solid var(--ad-line);
    }
  }
</style>
