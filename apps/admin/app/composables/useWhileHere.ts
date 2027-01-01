/**
 * Does something again and again while somebody is at this page. It stops when nobody touched anything for five minutes: a page that keeps
 * asking would also keep them signed in, and somebody else could sit down at that computer.
 */
export const useWhileHere = (work: () => unknown, every = 10_000) => {
  const AWAY = 5 * 60_000;
  const SIGNS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'visibilitychange'];
  let timer: ReturnType<typeof setInterval> | undefined;
  let touched = 0;
  let last = 0;
  const go = () => {
    if (document.visibilityState !== 'visible' || Date.now() - touched > AWAY || Date.now() - last < every - 500) return;
    last = Date.now();
    void work();
  };
  const here = () => {
    touched = Date.now();
    go();
  };
  onMounted(() => {
    touched = last = Date.now();
    timer = setInterval(go, every);
    for (const sign of SIGNS) document.addEventListener(sign, here, { passive: true });
  });
  onUnmounted(() => {
    clearInterval(timer);
    for (const sign of SIGNS) document.removeEventListener(sign, here);
  });
};
