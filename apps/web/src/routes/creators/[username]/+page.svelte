<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import StoryRow from '$components/news/StoryRow.svelte';
  import FollowButton from '$components/social/FollowButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import { count } from '$lib/listen';

  export let data;

  $: creator = data.creator;
  $: website = /^https?:\/\//.test(creator.websiteUrl ?? '') ? creator.websiteUrl! : null;
  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    'name': creator.displayName,
    'alternateName': creator.username,
    'description': creator.bio,
    'image': creator.avatarUrl,
    'url': `${$page.data.siteOrigin}/creators/${creator.username}`,
    'sameAs': website ? [website] : []
  };
</script>

<SeoHead
  title="{creator.displayName} (@{creator.username}) — Arabic Diraco"
  description={creator.bio || `Stories by ${creator.displayName} on Arabic Diraco.`}
  image={creator.avatarUrl}
  type="profile"
  {schema}
/>

<div class="au-page">
  <a href="/creators" class="ad-back">Creators</a>

  <header class="head">
    <div class="face"><CoverArt title={creator.displayName} image={creator.avatarUrl} round showTitle={false} size={320} /></div>
    <div class="text">
      <h1 class="au-hero-small" dir="auto">{creator.displayName}</h1>
      <p class="au-meta">
        <span>@{creator.username}</span>
        {#if creator.followerCount}<span class="sep"></span><span>{count(creator.followerCount, 'follower')}</span>{/if}
        {#if website}<span class="sep"></span><a href={website} target="_blank" rel="noopener noreferrer">{new URL(website).hostname.replace(/^www\./, '')}</a>{/if}
      </p>
      {#if creator.bio}<p class="bio" dir="auto">{creator.bio}</p>{/if}
      <div class="acts">
        <FollowButton creatorId={creator.id} />
        <ShareButton title="{creator.displayName} on Arabic Diraco" url="{$page.data.siteOrigin}/creators/{creator.username}" />
      </div>
    </div>
  </header>

  <section class="au-section" aria-labelledby="stories-h">
    <div class="au-section-head"><h2 class="au-section-title" id="stories-h">Stories</h2></div>
    {#if data.articles.length}
      <ul class="au-list">{#each data.articles as article (article.id)}<StoryRow {article} />{/each}</ul>
    {:else}
      <p class="mk-empty"><strong>No stories yet</strong>What {creator.displayName} publishes will be here.</p>
    {/if}
  </section>
</div>

<style>
  .head {
    display: flex;
    align-items: flex-start;
    gap: 1.75rem;
  }

  .face {
    flex: 0 0 clamp(5rem, 16vw, 7.5rem);
  }

  .text {
    min-width: 0;
  }

  .text h1 {
    font-size: clamp(1.75rem, 4vw, 2.5rem);
    font-weight: 800;
    line-height: 1.15;
  }

  .au-meta a {
    color: var(--ad-palm);
  }

  .bio {
    max-width: 38rem;
    margin: 0.875rem 0 0;
    line-height: 1.6;
    color: var(--ad-text);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 1.25rem;
  }
</style>
