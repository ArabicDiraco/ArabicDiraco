<script lang="ts">
  import Dashboard from '$components/profile/Dashboard.svelte';
  import MyProfile from '$components/profile/MyProfile.svelte';

  export let data;
</script>

{#if data.member}
  <Dashboard member={data.member} unreadCount={data.unreadCount} chatUnread={data.chatUnread} />
{:else}
  <MyProfile canLogIn={data.canLogIn} />
{/if}
