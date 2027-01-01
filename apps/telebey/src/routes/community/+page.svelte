<script lang="ts">
  import { comma, date, l, media, t } from '$lib/i18n';
  import { swipeRow } from '$lib/swipeRow';
  import MountainCanvas from '$lib/components/MountainCanvas.svelte';
  import CommunityPrivateChat from '$lib/components/CommunityPrivateChat.svelte';
  import StickerPicker from '$lib/components/StickerPicker.svelte';
  import StickerText from '$lib/components/StickerText.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  let posts = data.posts;
  let rooms = data.rooms;
  let members = data.members;

  let activeTab: 'feed' | 'groups' | 'members' | 'private' = 'feed';
  let dmTargetPeer: { id: string; name: string } | null = null;

  function openPrivateChatWith(member: { id: string; name: string }) {
    dmTargetPeer = { id: member.id, name: member.name };
    activeTab = 'private';
  }
  let activeRoom = '';
  let feedFilter: 'all' | 'joined' | 'questions' | 'solved' | 'polls' = 'all';
  let sortBy: 'latest' | 'trending' | 'discussed' = 'latest';
  let searchQuery = '';
  let searchFocused = false;
  let searchPulseCount = 0;

  // Composer state
  let showComposer = false;
  let postKind: 'discussion' | 'question' | 'poll' = 'discussion';
  let selectedRoom = 'sim-setup';
  let titleDraft = '';
  let draft = '';
  let pollQuestion = '';
  let pollOptions = ['', ''];
  let busy = false;
  let errMsg = '';
  let okMsg = '';

  // Replies & reports
  let replyDrafts: Record<string, string> = {};
  let openReplies: Record<string, boolean> = {};
  let reportingPostId = '';
  let reportReason = '';

  $: roomMap = new Map(rooms.map((r) => [r.slug, r]));
  $: joinedSlugs = new Set(rooms.filter((r) => r.joined).map((r) => r.slug));
  $: q = searchQuery.trim().toLowerCase();

  $: visiblePosts = posts
    .filter((p) => !activeRoom || p.roomSlug === activeRoom)
    .filter((p) => {
      if (feedFilter === 'joined') return joinedSlugs.has(p.roomSlug);
      if (feedFilter === 'questions') return p.kind === 'question' || p.roomSlug === 'help';
      if (feedFilter === 'solved') return !!p.solvedReplyId;
      if (feedFilter === 'polls') return !!p.poll;
      return true;
    })
    .filter((p) => {
      if (!q) return true;
      const roomName = roomMap.get(p.roomSlug)?.name ?? '';
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        roomName.toLowerCase().includes(q) ||
        p.replies.some((r) => r.content.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'trending') return b.likes - a.likes || b.createdAt.localeCompare(a.createdAt);
      if (sortBy === 'discussed') return b.replies.length - a.replies.length || b.createdAt.localeCompare(a.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });

  $: visibleRooms = rooms.filter(
    (r) => !q || r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
  );

  $: visibleMembers = members.filter((m) => !q || m.name.toLowerCase().includes(q));

  function fmtTime(iso: string): string {
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return $t('Just now');
    if (diffSec < 3600) return $t('{n} min ago', { n: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return $t('{n} h ago', { n: Math.floor(diffSec / 3600) });
    return $date(iso);
  }

  function initials(name: string): string {
    return (name || 'M').trim().slice(0, 2).toUpperCase();
  }

  const withCode = (text: string, code: string) => `${text}${text && !/\s$/.test(text) ? ' ' : ''}${code} `;

  function openComposer(kind: 'discussion' | 'question' | 'poll' = 'discussion', room?: string) {
    postKind = kind;
    if (room) selectedRoom = room;
    else if (activeRoom) selectedRoom = activeRoom;
    else if (kind === 'question') selectedRoom = 'help';
    activeTab = 'feed';
    showComposer = true;
    errMsg = '';
    okMsg = '';
  }

  function addPollOption() {
    if (pollOptions.length < 5) pollOptions = [...pollOptions, ''];
  }

  function removePollOption(index: number) {
    if (pollOptions.length > 2) pollOptions = pollOptions.filter((_, i) => i !== index);
  }

  async function refresh() {
    const res = await fetch('/api/telebey/community');
    if (res.ok) {
      const payload = await res.json();
      posts = payload.posts ?? [];
      rooms = payload.rooms ?? rooms;
      members = payload.members ?? [];
    }
  }

  async function publishPost() {
    if (!data.user || !draft.trim() || busy) return;
    errMsg = '';
    okMsg = '';
    const cleanPollOpts = postKind === 'poll' ? pollOptions.map((o) => o.trim()).filter(Boolean) : [];
    if (postKind === 'poll' && cleanPollOpts.length < 2) {
      errMsg = $t('Add at least two poll options.');
      return;
    }
    busy = true;
    try {
      const roomObj = roomMap.get(selectedRoom);
      const res = await fetch('/api/telebey/community', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: titleDraft.trim(),
          content: draft.trim(),
          roomSlug: selectedRoom,
          topic: roomObj?.topic ?? 'General',
          kind: postKind,
          pollQuestion: postKind === 'poll' ? pollQuestion.trim() || titleDraft.trim() : '',
          pollOptions: cleanPollOpts
        })
      });
      const body = await res.json();
      if (!res.ok) {
        errMsg = $t(body?.error) || $t('Could not publish post.');
      } else {
        titleDraft = '';
        draft = '';
        pollQuestion = '';
        pollOptions = ['', ''];
        showComposer = false;
        okMsg = $t('Published to the community.');
        await refresh();
      }
    } catch {
      errMsg = $t('Could not reach Telebey server.');
    } finally {
      busy = false;
    }
  }

  async function toggleGroup(slug: string) {
    if (!data.user) {
      errMsg = $t('Sign in with AUTHENTIC to join groups.');
      return;
    }
    errMsg = '';
    const res = await fetch(`/api/telebey/community/groups/${slug}/join`, { method: 'POST' });
    if (res.ok) {
      const { joined, memberCount } = await res.json();
      rooms = rooms.map((r) => (r.slug === slug ? { ...r, joined, memberCount } : r));
      await refresh();
    } else {
      const body = await res.json().catch(() => null);
      errMsg = $t(body?.error) || $t('Could not update group.');
    }
  }

  async function toggleLike(postId: string) {
    if (!data.user) {
      errMsg = $t('Sign in with AUTHENTIC to like discussions.');
      return;
    }
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/like`, { method: 'POST' });
    if (res.ok) {
      const { likes, likedByMe } = await res.json();
      posts = posts.map((p) => (p.id === postId ? { ...p, likes, likedByMe } : p));
    }
  }

  async function votePoll(postId: string, optionIndex: number) {
    if (!data.user) {
      errMsg = $t('Sign in with AUTHENTIC to vote in polls.');
      return;
    }
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/vote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ optionIndex })
    });
    if (res.ok) {
      const { poll } = await res.json();
      posts = posts.map((p) => (p.id === postId ? { ...p, poll } : p));
    }
  }

  async function markSolved(postId: string, replyId: string) {
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/solve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ replyId })
    });
    if (res.ok) {
      const { solvedReplyId } = await res.json();
      posts = posts.map((p) => (p.id === postId ? { ...p, solvedReplyId } : p));
    } else {
      const body = await res.json().catch(() => null);
      errMsg = $t(body?.error) || $t('Could not mark answer.');
    }
  }

  async function addReply(postId: string) {
    const text = (replyDrafts[postId] || '').trim();
    if (!data.user || !text) return;
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/replies`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: text })
    });
    const body = await res.json();
    if (!res.ok) {
      errMsg = $t(body?.error) || $t('Could not send reply.');
      return;
    }
    replyDrafts = { ...replyDrafts, [postId]: '' };
    openReplies = { ...openReplies, [postId]: true };
    await refresh();
  }

  async function submitReport(postId: string) {
    if (!data.user || !reportReason.trim()) return;
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: reportReason.trim() })
    });
    if (res.ok) {
      reportingPostId = '';
      reportReason = '';
      okMsg = $t('Report sent to moderators.');
    } else {
      const body = await res.json().catch(() => null);
      errMsg = $t(body?.error) || $t('Could not send report.');
    }
  }

  async function toggleFollow(memberId: string) {
    if (!data.user) {
      errMsg = $t('Sign in with AUTHENTIC to follow members.');
      return;
    }
    errMsg = '';
    const res = await fetch(`/api/telebey/community/members/${memberId}/follow`, { method: 'POST' });
    if (res.ok) {
      const { following } = await res.json();
      members = members.map((m) => (m.id === memberId ? { ...m, following } : m));
    }
  }

  async function removePost(postId: string) {
    errMsg = '';
    const res = await fetch(`/api/telebey/community/${postId}`, { method: 'DELETE' });
    if (res.ok) {
      await refresh();
    } else {
      const body = await res.json().catch(() => null);
      errMsg = $t(body?.error) || $t('Could not delete post.');
    }
  }

  function selectRoom(slug: string) {
    activeRoom = activeRoom === slug ? '' : slug;
    activeTab = 'feed';
  }
</script>

<svelte:head>
  <title>{$t('Community Forum | Telebey')}</title>
  <meta name="description" content={$t('Join Telebey groups, ask for eSIM or HomeNet help, vote in polls and share tips with other members.')} />
</svelte:head>

<section class="page-head community-hero">
  <div class="community-hero-bg" aria-hidden="true">
    <MountainCanvas dark={false} focused={searchFocused} pulseCount={searchPulseCount} />
  </div>
  <div class="community-hero-wash" aria-hidden="true"></div>
  <div class="tb-container head-split community-hero-content">
    <div>
      <h1>{$t('Ask someone who’s set it up')}</h1>
      <p>{$t('Join topic groups, ask for help, mark solved answers and share what worked on your phone or HomeNet.')}</p>
      <div class="hero-bar">
        <div class="search-box">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search"
            bind:value={searchQuery}
            on:focus={() => (searchFocused = true)}
            on:blur={() => (searchFocused = false)}
            on:input={() => (searchPulseCount += 1)}
            placeholder={$t('Search discussions, groups or members')}
            aria-label={$t('Search community')}
          />
        </div>
        {#if data.user}
          <button type="button" class="btn btn--ink" on:click={() => openComposer('question')}>{$t('Ask for help')}</button>
        {:else}
          <a href={$l('/login?next=/community')} class="btn btn--ink">{$t('Sign in')}</a>
        {/if}
      </div>
    </div>
    <img src={$media('community.head', '/stickers/typing.svg')} alt="" width="240" height="240" />
  </div>
</section>

<!-- Explore Rooms / Groups: Editorial cards on desktop, horizontal quick-circles on mobile -->
<section class="rooms-strip">
  <div class="tb-container">
    <div class="row-head">
      <h2>{$t('Find your group')}</h2>
      <button type="button" class="strip-link" on:click={() => (activeTab = 'groups')}>{$t('All groups')} →</button>
    </div>

    <!-- Mobile quick-circle strip (horizontal scroll, never wraps) -->
    <div class="room-circles swipe-row" role="group" aria-label={$t('Quick groups')} use:swipeRow={activeRoom}>
      <button
        type="button"
        class="circle-item circle-new"
        on:click={() => (data.user ? openComposer('discussion') : (window.location.href = $l('/login?next=/community')))}
      >
        <span class="circle-ring circle-ring--ink" aria-hidden="true">+</span>
        <small>{$t('New post')}</small>
      </button>
      {#each rooms as room (room.slug)}
        <button
          type="button"
          class="circle-item"
          aria-pressed={activeRoom === room.slug}
          on:click={() => selectRoom(room.slug)}
        >
          <span class="circle-ring" style:background={room.color}>
            <img src={room.sticker} alt="" width="40" height="40" loading="lazy" />
          </span>
          <small>{$t(room.shortName)}</small>
        </button>
      {/each}
    </div>

    <!-- Desktop pastel editorial room cards -->
    <div class="room-cards">
      {#each rooms as room (room.slug)}
        <div class="room-card" class:selected={activeRoom === room.slug} style:background={room.color}>
          <button type="button" class="room-card-hit" on:click={() => selectRoom(room.slug)}>
            <div class="room-card-top">
              <strong>{$t(room.name)}</strong>
              <span class="room-arrow" aria-hidden="true">→</span>
            </div>
            <small>{$t('{n} threads', { n: room.threadCount })}{$comma}{$t('{n} members', { n: room.memberCount })}</small>
            <img src={room.sticker} alt="" width="88" height="88" loading="lazy" />
          </button>
          <button
            type="button"
            class="room-join-pill"
            class:joined={room.joined}
            on:click|stopPropagation={() => toggleGroup(room.slug)}
          >
            {room.joined ? $t('Joined') : $t('Join')}
          </button>
        </div>
      {/each}
    </div>
  </div>
</section>

<section class="section forum-sec">
  <div class="tb-container layout">
    <div class="main-col">
      <!-- Clean underlined Tabs: Feed | Groups | Members | Private chat -->
      <div class="tabs-bar" role="tablist" aria-label={$t('Community views')}>
        <button type="button" role="tab" aria-selected={activeTab === 'feed'} class:on={activeTab === 'feed'} on:click={() => (activeTab = 'feed')}>
          {$t('Feed')} <span class="tab-count">{posts.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'groups'} class:on={activeTab === 'groups'} on:click={() => (activeTab = 'groups')}>
          {$t('Groups')} <span class="tab-count">{rooms.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'members'} class:on={activeTab === 'members'} on:click={() => (activeTab = 'members')}>
          {$t('Members')} <span class="tab-count">{members.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'private'} class:on={activeTab === 'private'} on:click={() => (activeTab = 'private')}>
          {$t('Private chat')} <span class="tab-count">{data.privateConversations?.length ?? 0}</span>
        </button>
      </div>

      {#if errMsg}<div class="alert alert--err" role="alert">{errMsg}</div>{/if}
      {#if okMsg}<div class="alert alert--ok" role="status">{okMsg}</div>{/if}

      {#if activeTab === 'feed'}
        <!-- Active room banner when filtered -->
        {#if activeRoom && roomMap.get(activeRoom)}
          {@const cur = roomMap.get(activeRoom)}
          <div class="room-banner" style:background={cur?.color}>
            <div>
              <strong>{$t(cur?.name ?? '')}</strong>
              <p>{$t(cur?.description ?? '')}</p>
            </div>
            <div class="room-banner-actions">
              <button type="button" class="btn btn--small" class:btn--ink={!cur?.joined} class:btn--white={cur?.joined} on:click={() => toggleGroup(activeRoom)}>
                {cur?.joined ? $t('Joined') : $t('Join group')}
              </button>
              <button type="button" class="btn btn--white btn--small" on:click={() => (activeRoom = '')}>{$t('All groups')}</button>
            </div>
          </div>
        {/if}

        <!-- Composer trigger / panel -->
        {#if data.user}
          {#if !showComposer}
            <div class="composer-bar">
              <span class="avatar">{initials(data.user.displayName)}</span>
              <button type="button" class="composer-prompt" on:click={() => openComposer('discussion')}>
                {$t('Start a discussion, ask for help, or create a poll…')}
              </button>
              <div class="composer-quick">
                <button type="button" class="btn btn--soft btn--small" on:click={() => openComposer('question')}>{$t('Ask help')}</button>
                <button type="button" class="btn btn--soft btn--small" on:click={() => openComposer('poll')}>{$t('Poll')}</button>
              </div>
            </div>
          {:else}
            <form class="form-panel stack composer-open" on:submit|preventDefault={publishPost}>
              <div class="composer-head">
                <div class="chips" role="group" aria-label={$t('Post type')}>
                  <button type="button" aria-pressed={postKind === 'discussion'} on:click={() => (postKind = 'discussion')}>{$t('Discussion')}</button>
                  <button type="button" aria-pressed={postKind === 'question'} on:click={() => { postKind = 'question'; selectedRoom = 'help'; }}>{$t('Ask for help')}</button>
                  <button type="button" aria-pressed={postKind === 'poll'} on:click={() => (postKind = 'poll')}>{$t('Poll')}</button>
                </div>
                <button type="button" class="text-muted" on:click={() => (showComposer = false)}>{$t('Cancel')}</button>
              </div>

              <div class="composer-row">
                <label class="field">
                  {$t('Group')}
                  <select class="input" bind:value={selectedRoom}>
                    {#each rooms as r (r.slug)}<option value={r.slug}>{$t(r.name)}</option>{/each}
                  </select>
                </label>
                <label class="field grow">
                  {$t('Title')}
                  <input class="input" type="text" maxlength="140" bind:value={titleDraft} placeholder={postKind === 'question' ? $t('e.g. eSIM not connecting in Dubai Marina?') : $t('Give your thread a clear title')} />
                </label>
              </div>

              <label class="field">
                {$t('Details')}
                <textarea class="input" bind:value={draft} rows="3" maxlength="2000" placeholder={$t('Share your phone model, country, or what you tried so members can help fast.')}></textarea>
              </label>

              {#if postKind === 'poll'}
                <div class="poll-builder">
                  <label class="field">
                    {$t('Poll question')}
                    <input class="input" type="text" maxlength="160" bind:value={pollQuestion} placeholder={$t('Which plan worked best for your trip?')} />
                  </label>
                  <div class="poll-opts">
                    {#each pollOptions as opt, idx}
                      <div class="poll-opt-row">
                        <input
                          class="input"
                          type="text"
                          maxlength="80"
                          placeholder={$t('Option {n}', { n: idx + 1 })}
                          value={opt}
                          on:input={(e) => {
                            const next = [...pollOptions];
                            next[idx] = e.currentTarget.value;
                            pollOptions = next;
                          }}
                        />
                        {#if pollOptions.length > 2}
                          <button type="button" class="text-muted" on:click={() => removePollOption(idx)}>×</button>
                        {/if}
                      </div>
                    {/each}
                  </div>
                  {#if pollOptions.length < 5}
                    <button type="button" class="link-btn" on:click={addPollOption}>+ {$t('Add option')}</button>
                  {/if}
                </div>
              {/if}

              <div class="tools">
                <StickerPicker onPick={(code) => (draft = withCode(draft, code))} />
                <button type="submit" class="btn btn--small push" disabled={busy || !draft.trim()}>{busy ? $t('Posting…') : $t('Publish')}</button>
              </div>
            </form>
          {/if}
        {:else}
          <div class="form-panel gate">
            <p>{$t('Sign in to join groups, start threads, vote in polls and reply.')}</p>
            <a href={$l('/login?next=/community')} class="btn btn--small">{$t('Sign in')}</a>
          </div>
        {/if}

        <!-- Horizontal filter pills + sort -->
        <div class="feed-controls">
          <div class="chips swipe-row" role="group" aria-label={$t('Filter discussions')} use:swipeRow={feedFilter}>
            <button type="button" aria-pressed={feedFilter === 'all'} on:click={() => (feedFilter = 'all')}>{$t('All')}</button>
            {#if data.user}
              <button type="button" aria-pressed={feedFilter === 'joined'} on:click={() => (feedFilter = 'joined')}>{$t('My groups')}</button>
            {/if}
            <button type="button" aria-pressed={feedFilter === 'questions'} on:click={() => (feedFilter = 'questions')}>{$t('Help questions')}</button>
            <button type="button" aria-pressed={feedFilter === 'solved'} on:click={() => (feedFilter = 'solved')}>{$t('Solved')}</button>
            <button type="button" aria-pressed={feedFilter === 'polls'} on:click={() => (feedFilter = 'polls')}>{$t('Polls')}</button>
          </div>
          <select class="input sort-select" bind:value={sortBy} aria-label={$t('Sort discussions')}>
            <option value="latest">{$t('Newest')}</option>
            <option value="trending">{$t('Most liked')}</option>
            <option value="discussed">{$t('Most replies')}</option>
          </select>
        </div>

        <!-- Thread feed -->
        <div class="threads">
          {#each visiblePosts as post (post.id)}
            {@const room = roomMap.get(post.roomSlug)}
            <article class="thread-card" class:solved={!!post.solvedReplyId}>
              <div class="thread-head">
                <span class="avatar" style:background={room?.color ?? 'var(--pale)'}>{initials(post.authorName)}</span>
                <div class="thread-meta">
                  <div class="thread-who">
                    <strong>{post.authorName}</strong>
                    <span class="muted">· {fmtTime(post.createdAt)}</span>
                  </div>
                  <div class="thread-tags">
                    {#if room}
                      <button type="button" class="room-tag" style:background={room.color} style:color={room.accent} on:click={() => selectRoom(room.slug)}>
                        {$t(room.shortName)}
                      </button>
                    {/if}
                    {#if post.pinned}<span class="state-tag">{$t('Pinned')}</span>{/if}
                    {#if post.solvedReplyId}<span class="state-tag state-tag--ok">{$t('Solved')}</span>{:else if post.kind === 'question'}<span class="state-tag state-tag--q">{$t('Question')}</span>{/if}
                  </div>
                </div>
                {#if post.mine}
                  <button type="button" class="text-btn push" on:click={() => removePost(post.id)}>{$t('Delete')}</button>
                {/if}
              </div>

              {#if post.title}
                <h3 class="thread-title">{post.title}</h3>
              {/if}
              <div class="thread-body"><StickerText text={post.content} /></div>

              <!-- Interactive Poll -->
              {#if post.poll}
                <div class="poll-box">
                  <p class="poll-q">{post.poll.question}</p>
                  <div class="poll-list">
                    {#each post.poll.options as opt (opt.index)}
                      {@const pct = post.poll.totalVotes > 0 ? Math.round((opt.votes / post.poll.totalVotes) * 100) : 0}
                      <button
                        type="button"
                        class="poll-opt"
                        class:picked={post.poll.myVote === opt.index}
                        on:click={() => votePoll(post.id, opt.index)}
                      >
                        <span class="poll-fill" style:width="{pct}%"></span>
                        <span class="poll-label">{opt.label}</span>
                        <span class="poll-pct">{pct}%</span>
                      </button>
                    {/each}
                  </div>
                  <small class="muted">{$t('{n} votes', { n: post.poll.totalVotes })}</small>
                </div>
              {/if}

              <!-- Action bar -->
              <div class="thread-actions">
                <button type="button" class="act-btn" aria-pressed={post.likedByMe} on:click={() => toggleLike(post.id)}>
                  <svg viewBox="0 0 24 24" width="17" height="17" fill={post.likedByMe ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
                  <span>{post.likes}</span>
                </button>
                <button
                  type="button"
                  class="act-btn"
                  on:click={() => (openReplies = { ...openReplies, [post.id]: !(openReplies[post.id] ?? post.replies.length > 0) })}
                >
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                  <span>{post.replies.length} {$t('replies')}</span>
                </button>
                {#if data.user && !post.mine}
                  <button
                    type="button"
                    class="act-btn push"
                    on:click={() => (reportingPostId = reportingPostId === post.id ? '' : post.id)}
                  >
                    {$t('Report')}
                  </button>
                {/if}
              </div>

              {#if reportingPostId === post.id}
                <form class="report-row" on:submit|preventDefault={() => submitReport(post.id)}>
                  <input class="input" type="text" maxlength="400" bind:value={reportReason} placeholder={$t('Why are you reporting this post?')} />
                  <button type="submit" class="btn btn--small" disabled={!reportReason.trim()}>{$t('Send')}</button>
                </form>
              {/if}

              {#if post.replies.length > 0 || openReplies[post.id]}
                <div class="replies">
                  {#each post.replies as r (r.id)}
                    {@const isBest = post.solvedReplyId === r.id}
                    <div class="reply-item" class:best={isBest}>
                      <div class="reply-top">
                        <strong>{r.authorName}</strong>
                        <span class="muted">{fmtTime(r.createdAt)}</span>
                        {#if isBest}<span class="state-tag state-tag--ok">{$t('Best answer')}</span>{/if}
                        {#if post.mine}
                          <button type="button" class="link-btn push" on:click={() => markSolved(post.id, r.id)}>
                            {isBest ? $t('Unmark answer') : $t('Mark as answer')}
                          </button>
                        {/if}
                      </div>
                      <StickerText text={r.content} />
                    </div>
                  {/each}

                  {#if data.user && !post.locked}
                    <form class="tools reply-form" on:submit|preventDefault={() => addReply(post.id)}>
                      <input
                        class="input grow"
                        type="text"
                        maxlength="1000"
                        placeholder={$t('Write a helpful reply…')}
                        aria-label={$t('Reply to {authorName}', { authorName: post.authorName })}
                        value={replyDrafts[post.id] || ''}
                        on:input={(e) => (replyDrafts = { ...replyDrafts, [post.id]: e.currentTarget.value })}
                      />
                      <StickerPicker onPick={(code) => (replyDrafts = { ...replyDrafts, [post.id]: withCode(replyDrafts[post.id] || '', code) })} />
                      <button type="submit" class="btn btn--small" disabled={!(replyDrafts[post.id] || '').trim()}>{$t('Reply')}</button>
                    </form>
                  {:else if post.locked}
                    <p class="fine">{$t('This thread is locked by moderators.')}</p>
                  {/if}
                </div>
              {/if}
            </article>
          {:else}
            <div class="message panel">
              <img src="/stickers/karak.svg" alt="" width="150" height="150" />
              <h2>{$t('No discussions here yet')}</h2>
              <p>{$t('Grab a karak, join a group and ask the first question or share a tip.')}</p>
              {#if data.user}
                <button type="button" class="btn btn--ink" on:click={() => openComposer('question')}>{$t('Start first thread')}</button>
              {:else}
                <a href={$l('/login?next=/community')} class="btn btn--ink">{$t('Sign in to post')}</a>
              {/if}
            </div>
          {/each}
        </div>

      {:else if activeTab === 'groups'}
        <!-- Groups Directory Tab (inspired by mobile Group list + Addictive Community Rooms) -->
        <div class="groups-list">
          {#each visibleRooms as room (room.slug)}
            <div class="group-row">
              <button type="button" class="group-row-main" on:click={() => selectRoom(room.slug)}>
                <span class="group-avatar" style:background={room.color}>
                  <img src={room.sticker} alt="" width="44" height="44" loading="lazy" />
                </span>
                <div class="group-info">
                  <div class="group-title-line">
                    <strong>{$t(room.name)}</strong>
                    {#if room.latestActivityAt}<small class="muted">{fmtTime(room.latestActivityAt)}</small>{/if}
                  </div>
                  <p class="group-desc">{room.latestPreview || $t(room.description)}</p>
                  <small class="muted">{$t('{n} threads', { n: room.threadCount })}{$comma}{$t('{n} members', { n: room.memberCount })}</small>
                </div>
              </button>
              <button
                type="button"
                class="btn btn--small"
                class:btn--ink={!room.joined}
                class:btn--soft={room.joined}
                on:click={() => toggleGroup(room.slug)}
              >
                {room.joined ? $t('Joined') : $t('Join')}
              </button>
            </div>
          {/each}
        </div>

      {:else if activeTab === 'private'}
        <CommunityPrivateChat
          user={data.user}
          initialConversations={data.privateConversations ?? []}
          initialDirectory={data.privateDirectory ?? []}
          chainSummary={data.chainSummary ?? null}
          targetPeer={dmTargetPeer}
        />

      {:else}
        <!-- Members Directory Tab (real members only, zero invented people) -->
        {#if visibleMembers.length > 0}
          <div class="members-list">
            {#each visibleMembers as m (m.id)}
              <div class="member-row">
                <span class="avatar">{initials(m.name)}</span>
                <div class="member-info">
                  <strong>{m.name} {#if m.isMe}<span class="muted">({$t('You')})</span>{/if}</strong>
                  <small class="muted">
                    {$t('{n} posts', { n: m.postsCount })}{$comma}{$t('{n} replies', { n: m.repliesCount })}{#if m.solvedCount > 0}{$comma}{$t('{n} solved', { n: m.solvedCount })}{/if}
                  </small>
                  {#if m.joinedRooms.length > 0}
                    <div class="member-rooms">
                      {#each m.joinedRooms as slug}
                        {#if roomMap.get(slug)}
                          <span class="mini-room">{$t(roomMap.get(slug)?.shortName ?? slug)}</span>
                        {/if}
                      {/each}
                    </div>
                  {/if}
                </div>
                {#if !m.isMe}
                  <div class="member-actions">
                    {#if data.user}
                      <button
                        type="button"
                        class="btn btn--small btn--soft"
                        on:click={() => openPrivateChatWith({ id: m.id, name: m.name })}
                      >
                        {$t('Message')}
                      </button>
                    {/if}
                    <button
                      type="button"
                      class="btn btn--small"
                      class:btn--soft={m.following}
                      class:btn--ink={!m.following}
                      on:click={() => toggleFollow(m.id)}
                    >
                      {m.following ? $t('Following') : $t('Follow')}
                    </button>
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {:else}
          <div class="message panel">
            <img src="/stickers/hello.svg" alt="" width="150" height="150" />
            <h2>{$t('Be the first member here')}</h2>
            <p>{$t('Join any Telebey group or post a question to appear in the community directory.')}</p>
            <button type="button" class="btn btn--ink" on:click={() => (activeTab = 'groups')}>{$t('Browse groups')}</button>
          </div>
        {/if}
      {/if}
    </div>

    <!-- Right Sidebar -->
    <aside class="sidebar">
      <div class="panel side-card">
        <h3>{$t('Your community')}</h3>
        {#if data.user}
          <p class="muted">{$t('Signed in as {name}. You joined {n} groups.', { name: data.user.displayName, n: joinedSlugs.size })}</p>
          <div class="side-actions">
            <button type="button" class="btn btn--ink btn--wide" on:click={() => openComposer('question')}>{$t('Ask a question')}</button>
            <button type="button" class="btn btn--soft btn--wide" on:click={() => openComposer('poll')}>{$t('Create a poll')}</button>
          </div>
        {:else}
          <p class="muted">{$t('Sign in with AUTHENTIC to join groups, ask for help and vote in polls.')}</p>
          <a href={$l('/login?next=/community')} class="btn btn--ink btn--wide">{$t('Sign in')}</a>
        {/if}
      </div>

      <div class="panel side-card">
        <h3>{$t('TeleChain private network')}</h3>
        <p class="muted">
          {$t('Send end-to-end encrypted private messages to other members. Only ciphertext digests are committed to TeleChain.')}
        </p>
        {#if data.chainSummary}
          <div class="chain-status-line">
            <span class="chain-dot" aria-hidden="true"></span>
            <span>{data.chainSummary.network} · Height #{data.chainSummary.height ?? 0}</span>
          </div>
        {/if}
        <div class="side-actions">
          <button type="button" class="btn btn--ink btn--wide" on:click={() => (activeTab = 'private')}>
            {$t('Open private chat')}
          </button>
          <a href="/explorer" class="btn btn--soft btn--wide">{$t('TeleChain Explorer')}</a>
        </div>
      </div>

      <div class="support-box">
        <h2>{$t('Need Telebey itself?')}</h2>
        <p>{$t('Billing, a lost SIM or a line that’s down is a job for official support.')}</p>
        <div class="side-actions">
          <a href={$l('/mail')} class="btn btn--ink btn--wide">{$t('Message support')}</a>
          <a href={$l('/help')} class="btn btn--white btn--wide">{$t('Help center')}</a>
        </div>
      </div>
    </aside>
  </div>
</section>

<style>
  /* ── White Halftone Mountain Hero ── */
  .community-hero {
    position: relative;
    overflow: hidden;
    background: #ffffff;
    min-height: clamp(360px, 42vw, 480px);
    display: flex;
    align-items: center;
  }
  .community-hero-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
  }
  .community-hero-wash {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: radial-gradient(
      ellipse 52% 68% at 24% 55%,
      rgba(255, 255, 255, 0.92) 0%,
      rgba(255, 255, 255, 0.62) 56%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  :global([dir='rtl']) .community-hero-wash {
    background: radial-gradient(
      ellipse 52% 68% at 76% 55%,
      rgba(255, 255, 255, 0.92) 0%,
      rgba(255, 255, 255, 0.62) 56%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  .community-hero-content {
    position: relative;
    z-index: 2;
  }

  /* ── Hero Search Bar ── */
  .hero-bar { display: flex; flex-wrap: wrap; gap: 0.7rem; margin-top: 1.5rem; align-items: center; }
  .search-box {
    flex: 1 1 16rem;
    max-width: 26rem;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-height: 3rem;
    padding: 0 1rem;
    border-radius: 999px;
    background: #ffffff;
    border: 1.5px solid #cbd7e6;
    color: var(--muted);
    box-shadow: 0 12px 30px -16px rgba(16, 32, 58, 0.22);
  }
  .search-box:focus-within { border-color: var(--deep); box-shadow: 0 0 0 3px rgba(34, 150, 243, 0.22); }
  .search-box input { border: 0; background: transparent; width: 100%; outline: none; color: var(--ink); font-size: 0.98rem; }

  /* ── Rooms / Groups Strip (Editorial pastel cards + Mobile circles) ── */
  .rooms-strip { padding-top: clamp(2rem, 4vw, 3rem); }
  .strip-link { border: 0; background: none; color: var(--deep); font-weight: 700; font-size: 0.98rem; padding: 0; }
  .strip-link:hover { text-decoration: underline; text-underline-offset: 4px; }

  .room-circles { display: none; }

  .room-cards {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 0.85rem;
  }
  .room-card {
    position: relative;
    display: flex;
    flex-direction: column;
    border-radius: 20px;
    padding: 1rem 1rem 0.9rem;
    color: var(--ink);
    min-height: 12.25rem;
    overflow: hidden;
    transition: transform 160ms ease, box-shadow 160ms ease;
  }
  .room-card:hover { transform: translateY(-3px); box-shadow: 0 14px 30px -16px rgba(16, 32, 58, 0.3); }
  .room-card.selected { box-shadow: 0 0 0 3px var(--ink); }
  .room-card-hit {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    text-align: start;
    border: 0;
    padding: 0;
    background: transparent;
    color: inherit;
  }
  .room-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.4rem; }
  .room-card-top strong { font-family: var(--font-display); font-size: 1.05rem; line-height: 1.15; font-weight: 800; }
  .room-arrow { font-weight: 800; opacity: 0.65; }
  .room-card small { margin-top: 0.3rem; font-size: 0.78rem; color: rgba(16, 32, 58, 0.72); font-weight: 600; }
  .room-card img { margin-top: auto; align-self: flex-end; width: 76px; height: 76px; object-fit: contain; transform: translate(6px, 6px); }
  .room-join-pill {
    position: absolute;
    inset-inline-start: 0.85rem;
    bottom: 0.85rem;
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    border: 0;
    background: rgba(255, 255, 255, 0.9);
    color: var(--ink);
    font-size: 0.76rem;
    font-weight: 700;
    box-shadow: 0 2px 6px rgba(16, 32, 58, 0.12);
  }
  .room-join-pill.joined { background: var(--ink); color: #ffffff; }

  @media (max-width: 1080px) {
    .room-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }

  /* ── Forum Main Section ── */
  .forum-sec { padding-top: clamp(1.75rem, 4vw, 2.75rem); }
  .layout { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: clamp(1.5rem, 4.5vw, 3.25rem); align-items: start; }
  .main-col { display: grid; gap: 1.25rem; min-width: 0; }

  /* Tabs Bar (Feed | Groups | Members) */
  .tabs-bar { display: flex; gap: 0.25rem; border-bottom: 1.5px solid var(--line); }
  .tabs-bar button {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.75rem 1.15rem;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-weight: 700;
    font-size: 1rem;
    white-space: nowrap;
  }
  .tabs-bar button.on { color: var(--ink); }
  .tabs-bar button.on::after {
    content: '';
    position: absolute;
    inset-inline: 0.5rem;
    bottom: -1.5px;
    height: 3px;
    border-radius: 3px 3px 0 0;
    background: var(--ink);
  }
  .tab-count {
    padding: 0.08rem 0.45rem;
    border-radius: 999px;
    background: var(--pale);
    color: var(--ink);
    font-size: 0.76rem;
    font-weight: 700;
  }

  /* Room Banner */
  .room-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem 1.25rem;
    padding: 1.1rem 1.25rem;
    border-radius: var(--r-m);
    color: var(--ink);
  }
  .room-banner strong { font-family: var(--font-display); font-size: 1.2rem; }
  .room-banner p { margin-top: 0.2rem; font-size: 0.94rem; }
  .room-banner-actions { display: flex; gap: 0.5rem; }

  /* Composer */
  .composer-bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 0.9rem;
    border-radius: var(--r-m);
    border: 1.5px solid var(--line);
    background: #ffffff;
  }
  .composer-prompt {
    flex: 1;
    text-align: start;
    border: 0;
    background: #f5f8fc;
    color: var(--muted);
    padding: 0.65rem 1rem;
    border-radius: 999px;
    font-size: 0.95rem;
  }
  .composer-prompt:hover { background: var(--pale); color: var(--ink); }
  .composer-quick { display: flex; gap: 0.45rem; }
  .composer-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  .composer-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .composer-row select { min-width: 12.5rem; }
  .poll-builder { display: grid; gap: 0.6rem; padding: 0.9rem; border-radius: var(--r-m); background: #ffffff; border: 1.5px solid var(--line); }
  .poll-opts { display: grid; gap: 0.45rem; }
  .poll-opt-row { display: flex; gap: 0.5rem; align-items: center; }

  .gate { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; color: var(--ink); font-weight: 600; }
  .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
  .grow { flex: 1 1 14rem; }
  .push { margin-inline-start: auto; }
  .text-muted { border: 0; background: none; color: var(--muted); font-weight: 700; padding: 0.25rem 0.4rem; }
  .link-btn { border: 0; background: none; color: var(--deep); font-weight: 700; font-size: 0.88rem; padding: 0; }
  .link-btn:hover { text-decoration: underline; }

  /* Feed Filter Controls */
  .feed-controls { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  .sort-select { width: auto; min-height: 2.5rem; padding-block: 0.25rem; font-size: 0.94rem; }

  /* Thread Cards */
  .threads { display: grid; gap: 1rem; }
  .thread-card {
    display: grid;
    gap: 0.8rem;
    padding: 1.25rem 1.35rem;
    border-radius: var(--r-m);
    border: 1.5px solid var(--line);
    background: #ffffff;
  }
  .thread-card.solved { border-color: #9be4cd; }
  .thread-head { display: flex; align-items: flex-start; gap: 0.75rem; }
  .avatar {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    background: var(--pale);
    color: var(--ink);
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 0.92rem;
  }
  .thread-meta { display: grid; gap: 0.25rem; min-width: 0; }
  .thread-who { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.35rem; }
  .thread-who strong { color: var(--ink); }
  .thread-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
  .room-tag {
    border: 0;
    border-radius: 999px;
    padding: 0.14rem 0.6rem;
    font-size: 0.76rem;
    font-weight: 700;
  }
  .state-tag {
    padding: 0.14rem 0.55rem;
    border-radius: 999px;
    background: #eef2f7;
    color: var(--ink);
    font-size: 0.74rem;
    font-weight: 700;
  }
  .state-tag--ok { background: #dcf6ee; color: var(--ok); }
  .state-tag--q { background: #fff1c4; color: #8a5a00; }

  .thread-title { font-size: 1.25rem; line-height: 1.25; }
  .thread-body { color: var(--text); }

  /* Poll Widget */
  .poll-box { display: grid; gap: 0.55rem; padding: 0.95rem 1rem; border-radius: var(--r-s); background: #f7fafd; border: 1px solid var(--line); }
  .poll-q { font-weight: 700; color: var(--ink); }
  .poll-list { display: grid; gap: 0.4rem; }
  .poll-opt {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
    padding: 0.55rem 0.85rem;
    border-radius: 10px;
    border: 1.5px solid #d7e3f0;
    background: #ffffff;
    color: var(--ink);
    font-weight: 600;
    overflow: hidden;
    text-align: start;
  }
  .poll-opt.picked { border-color: var(--ink); }
  .poll-fill { position: absolute; inset-block: 0; inset-inline-start: 0; background: #d9edfe; z-index: 0; transition: width 240ms ease; }
  .poll-opt.picked .poll-fill { background: #b8defd; }
  .poll-label, .poll-pct { position: relative; z-index: 1; }
  .poll-pct { font-size: 0.86rem; color: var(--muted); font-variant-numeric: tabular-nums; }

  /* Thread Actions */
  .thread-actions { display: flex; align-items: center; gap: 0.5rem; padding-top: 0.35rem; border-top: 1px solid #edf2f7; }
  .act-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.38rem 0.75rem;
    border: 0;
    border-radius: 999px;
    background: #f4f7fb;
    color: var(--ink);
    font-size: 0.88rem;
    font-weight: 700;
  }
  .act-btn:hover { background: var(--pale); }
  .act-btn[aria-pressed='true'] { background: #ffe0d8; color: #b42318; }
  .text-btn { padding: 0.25rem 0; border: 0; background: none; color: var(--error); font-weight: 700; font-size: 0.88rem; }
  .report-row { display: flex; gap: 0.5rem; }

  /* Replies */
  .replies { display: grid; gap: 0.85rem; padding-top: 0.85rem; border-top: 1px solid #edf2f7; }
  .reply-item {
    display: grid;
    gap: 0.35rem;
    padding: 0.75rem 0.9rem;
    border-radius: var(--r-s);
    background: #f8fafd;
  }
  .reply-item.best { background: #eafaf4; border: 1.5px solid #9be4cd; }
  .reply-top { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; font-size: 0.9rem; }
  .reply-top strong { color: var(--ink); }
  .reply-form { margin-top: 0.25rem; }

  /* Groups Directory List */
  .groups-list, .members-list { display: grid; border: 1.5px solid var(--line); border-radius: var(--r-m); background: #ffffff; overflow: hidden; }
  .group-row, .member-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.15rem;
    border-top: 1px solid var(--line);
  }
  .group-row:first-child, .member-row:first-child { border-top: 0; }
  .group-row-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.9rem; border: 0; background: transparent; padding: 0; text-align: start; color: inherit; }
  .group-avatar { flex: none; display: grid; place-items: center; width: 3.25rem; height: 3.25rem; border-radius: 50%; overflow: hidden; }
  .group-info, .member-info { flex: 1; min-width: 0; display: grid; gap: 0.2rem; }
  .group-title-line { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; }
  .group-title-line strong, .member-info strong { color: var(--ink); font-size: 1.02rem; }
  .group-desc { font-size: 0.92rem; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .member-rooms { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.2rem; }
  .mini-room { padding: 0.1rem 0.5rem; border-radius: 999px; background: var(--pale); color: var(--ink); font-size: 0.74rem; font-weight: 700; }

  /* Sidebar */
  .sidebar { display: grid; gap: 1.15rem; }
  .side-card { display: grid; gap: 0.75rem; }
  .side-card h3 { font-size: 1.25rem; }
  .side-actions { display: grid; gap: 0.55rem; margin-top: 0.35rem; }
  .support-box { padding: 1.45rem; border-radius: var(--r-l); background: var(--yellow); color: var(--ink); display: grid; gap: 0.65rem; }
  .support-box h2 { font-size: 1.45rem; }

  /* Mobile layout (<= 860px) */
  @media (max-width: 860px) {
    .room-cards { display: none; }
    .room-circles { display: flex; gap: 0.85rem; }
    .circle-item {
      display: grid;
      justify-items: center;
      gap: 0.4rem;
      border: 0;
      padding: 0;
      background: transparent;
      color: var(--ink);
      width: 4.4rem;
    }
    .circle-ring {
      display: grid;
      place-items: center;
      width: 3.7rem;
      height: 3.7rem;
      border-radius: 50%;
      border: 2px solid transparent;
      transition: transform 150ms ease, border-color 150ms ease;
    }
    .circle-item[aria-pressed='true'] .circle-ring { border-color: var(--ink); transform: scale(1.04); }
    .circle-ring--ink { background: var(--ink); color: #ffffff; font-size: 1.6rem; font-weight: 700; }
    .circle-item small { font-size: 0.76rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }

    .layout { grid-template-columns: minmax(0, 1fr); }
    .tabs-bar { justify-content: flex-start; overflow-x: auto; scrollbar-width: none; }
    .tabs-bar::-webkit-scrollbar { display: none; }
    .tabs-bar button { flex: none; justify-content: center; padding-inline: 0.75rem; white-space: nowrap; }
    .composer-quick { display: none; }
    .feed-controls { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.55rem; }
    .sort-select { width: 100%; }
  }

  .member-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .chain-status-line {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--ok);
    font-variant-numeric: tabular-nums;
  }

  .chain-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #16a34a;
  }
</style>
