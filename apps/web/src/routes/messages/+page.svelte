<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
</script>

<SeoHead title="Chats — Arabic Diraco" description="Your private messages on Arabic Diraco." />

<div class="pick">
  <EmptyState
    sticker="hello"
    title="Select a chat"
    description="Pick a conversation on the left, or start a new one."
    actionLabel="New message"
    actionHref="/messages/new"
  />
</div>

<style>
  .pick {
    margin: auto;
  }
</style>
