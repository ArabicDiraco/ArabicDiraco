<script lang="ts">
  let { form, done }: { form: { error?: string; code?: string; problems?: string[]; ok?: boolean } | null | undefined; done?: string } = $props();
</script>

{#if form?.error}
  <div class="ad-alert ad-alert--error" role="alert">
    <p>{form.error}</p>
    {#if form.problems?.length}
      <ul>
        {#each form.problems as p}<li>{p}</li>{/each}
      </ul>
    {/if}
  </div>
{:else if form?.ok && done}
  <p class="ad-alert ad-alert--ok" role="status">{done}</p>
{/if}

<style>
  ul {
    margin: 0.375rem 0 0;
    padding-inline-start: 1.25rem;
  }
</style>
