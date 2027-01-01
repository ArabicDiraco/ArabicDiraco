/** Keeps the screen on while files are on their way. A phone that goes to sleep stops sending. */
export function keepAwake(): (on: boolean) => void {
  let wanted = false;
  let lock: WakeLockSentinel | null = null;
  const hold = async () => {
    if (!wanted || lock || document.visibilityState !== 'visible') return;
    lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
    lock?.addEventListener('release', () => { lock = null; });
    if (!wanted) void lock?.release();
  };
  // The phone takes it back when somebody looks at another app.
  document.addEventListener('visibilitychange', hold);
  return (on) => {
    wanted = on;
    if (on) void hold();
    else void lock?.release();
  };
}
