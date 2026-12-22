import { onMount } from 'svelte';
import { invalidate } from '$app/navigation';

/** Looks for new messages while the page is visible. */
export function pollChat(everyMs: number): void {
  onMount(() => {
    const check = () => {
      if (!document.hidden) invalidate('homenet:chat');
    };
    const timer = setInterval(check, everyMs);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  });
}
