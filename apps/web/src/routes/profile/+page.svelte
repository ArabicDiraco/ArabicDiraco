<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import { itemHref } from '$lib/home/sectionPresentation';

  export let data;

  $: user = data.user;
</script>

<SeoHead
  title="My Library & Account — Arabic Diraco"
  description="Manage your Arabic Diraco library, listening history, and personal preferences."
  noIndex={true}
/>

<div class="container profile-page">
  <!-- Profile Masthead -->
  <header class="profile-masthead">
    <div class="user-avatar-large">
      {#if user.avatarUrl}
        <img src={user.avatarUrl} alt={user.displayName} class="avatar-img" />
      {:else}
        <div class="avatar-fallback">{user.displayName ? user.displayName[0] : 'U'}</div>
      {/if}
    </div>

    <div class="user-info">
      <h1 class="user-name">{user.displayName}</h1>
      <span class="user-handle">@{user.username}</span>

      {#if user.bio}
        <p class="user-bio">{user.bio}</p>
      {/if}

      <div class="header-actions">
        <a href="/settings" class="btn-settings">Edit Profile & Settings</a>
      </div>
    </div>
  </header>

  <!-- Subscription Status Banner -->
  {#if data.subscription}
    <div class="subscription-banner">
      <div class="sub-left">
        <span class="sub-label">Current Plan:</span>
        <strong class="sub-tier">{data.subscription.tier}</strong>
        <span class="sub-status">• {data.subscription.status}</span>
      </div>
      <a href="/settings#billing" class="sub-manage-link">Manage Subscription</a>
    </div>
  {/if}

  <!-- Recent Saved Content -->
  <section class="profile-section" aria-labelledby="saved-heading">
    <div class="section-title-row">
      <h2 id="saved-heading" class="section-title">Saved Items</h2>
      <a href="/saved" class="section-more">View All ({data.savedCount}) &rarr;</a>
    </div>

    {#if data.saved && data.saved.length > 0}
      <div class="saved-grid">
        {#each data.saved as item}
          <div class="saved-card">
            <span class="saved-type">{item.contentType}</span>
            <h3 class="saved-title">
              <a href={itemHref({ type: item.contentType, id: item.slug || item.contentId })}>{item.title ?? 'Untitled'}</a>
            </h3>
            {#if item.author || item.authorOrCreator}
              <p class="saved-author">{item.author || item.authorOrCreator}</p>
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <p class="empty-hint">No saved bookmarks yet. Bookmark stories, podcast episodes, or books to access them here.</p>
    {/if}
  </section>

  <!-- Playback & Reading History -->
  <section class="profile-section" aria-labelledby="history-heading">
    <div class="section-title-row">
      <h2 id="history-heading" class="section-title">Recently Consumed</h2>
    </div>

    {#if data.history && data.history.length > 0}
      <div class="history-list">
        {#each data.history as h}
          <div class="history-row">
            <div class="history-main">
              <span class="history-type">{h.type}</span>
              <h3 class="history-title">
                <a href={itemHref({ type: h.type, id: h.id })}>{h.title}</a>
              </h3>
              {#if h.creator}
                <span class="history-creator">{h.creator}</span>
              {/if}
            </div>
            {#if h.progressPercentage}
              <div class="history-progress">
                <span>{Math.round(h.progressPercentage)}% completed</span>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <p class="empty-hint">Your playback and reading history will appear here as you stream and read across Arabic Diraco.</p>
    {/if}
  </section>
</div>

<style>
  .profile-page {
    max-width: 860px;
    padding-top: 2rem;
    padding-bottom: 5rem;
  }

  .profile-masthead {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    margin-bottom: 2.5rem;
    padding-bottom: 2rem;
    border-bottom: 1px solid var(--border-color);
  }

  @media (min-width: 640px) {
    .profile-masthead {
      flex-direction: row;
      align-items: center;
      gap: 2rem;
    }
  }

  .user-avatar-large {
    width: 84px;
    height: 84px;
    border-radius: 50%;
    overflow: hidden;
    background: var(--accent);
    flex-shrink: 0;
  }

  .avatar-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-fallback {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 2rem;
    font-weight: 800;
    color: #FFFFFF;
  }

  .user-info {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    flex: 1;
  }

  .user-name {
    font-size: 1.75rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .user-handle {
    font-size: 0.875rem;
    color: var(--text-muted);
  }

  .user-bio {
    font-size: 0.9375rem;
    color: var(--text-secondary);
    margin-top: 0.25rem;
  }

  .header-actions {
    margin-top: 0.75rem;
  }

  .btn-settings {
    display: inline-flex;
    align-items: center;
    padding: 0.45rem 1rem;
    border-radius: 4px;
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    font-size: 0.8125rem;
    font-weight: 600;
    transition: all 0.15s ease;
  }

  .btn-settings:hover {
    background: var(--bg-tertiary);
  }

  .subscription-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.25rem;
    background: var(--accent-subtle);
    border: 1px solid var(--accent);
    border-radius: var(--radius-lg);
    margin-bottom: 2.5rem;
  }

  .sub-left {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
  }

  .sub-label {
    color: var(--text-secondary);
  }

  .sub-tier {
    color: var(--accent);
    text-transform: uppercase;
  }

  .sub-status {
    color: var(--text-muted);
  }

  .sub-manage-link {
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--accent);
  }

  .sub-manage-link:hover {
    text-decoration: underline;
  }

  .profile-section {
    margin-bottom: 3.5rem;
  }

  .section-title-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-bottom: 1.25rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid var(--border-color);
  }

  .section-title {
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .section-more {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--accent);
  }

  .section-more:hover {
    text-decoration: underline;
  }

  .saved-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 1rem;
  }

  .saved-card {
    padding: 1rem;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .saved-type {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--accent);
  }

  .saved-title {
    font-size: 0.9375rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .saved-title a:hover {
    color: var(--accent);
  }

  .saved-author {
    font-size: 0.8125rem;
    color: var(--text-muted);
  }

  .history-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .history-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.85rem 1.25rem;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
  }

  .history-main {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .history-type {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--accent);
  }

  .history-title {
    font-size: 0.9375rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .history-title a:hover {
    color: var(--accent);
  }

  .history-creator {
    font-size: 0.8125rem;
    color: var(--text-muted);
  }

  .history-progress {
    font-size: 0.8125rem;
    color: var(--text-muted);
    font-weight: 600;
  }

  .empty-hint {
    font-size: 0.9375rem;
    color: var(--text-muted);
    font-style: italic;
  }
</style>
