<script lang="ts">
  export let width: string = '100%';
  export let height: string = '1rem';
  export let rounded: 'sm' | 'md' | 'lg' | 'full' = 'md';
</script>

<div
  class="skeleton skeleton-rounded-{rounded} {$$props.class || ''}"
  style="width: {width}; height: {height};"
  aria-hidden="true"
></div>

<style>
  .skeleton {
    background: linear-gradient(
      90deg,
      var(--bg-secondary) 25%,
      var(--bg-tertiary) 37%,
      var(--bg-secondary) 63%
    );
    background-size: 400% 100%;
    animation: shimmer 1.4s ease infinite;
  }

  .skeleton-rounded-sm { border-radius: var(--radius-sm); }
  .skeleton-rounded-md { border-radius: var(--radius-md); }
  .skeleton-rounded-lg { border-radius: var(--radius-lg); }
  .skeleton-rounded-full { border-radius: var(--radius-full); }

  @keyframes shimmer {
    0% { background-position: 100% 50%; }
    100% { background-position: 0 50%; }
  }
</style>
