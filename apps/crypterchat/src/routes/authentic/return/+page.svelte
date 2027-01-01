<script lang="ts">
  import { onMount } from 'svelte';

  let status = 'Completing sign-in…';

  onMount(async () => {
    for (let i = 0; i < 15; i++) {
      const res = await fetch('/authentic/status');
      const body = await res.json().catch(() => ({}));
      if (body.status === 'approved') {
        window.location.href = body.redirect || '/account';
        return;
      }
      if (body.status === 'expired' || body.status === 'rejected') {
        status = 'Sign-in expired. Please try again.';
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    status = 'Timed out waiting for sign-in.';
  });
</script>

<section class="cc-container" style="padding-block: 5rem; text-align: center;">
  <p>{status}</p>
  <a href="/login" class="cc-btn cc-btn--soft" style="margin-top: 1rem;">Back to sign in</a>
</section>
