/** What lies on top of the page, the last one uppermost. Only that one listens to Escape, and the page behind keeps still until all are gone. */
const layers: symbol[] = [];

export const useLayer = (isOpen: () => boolean, escape: () => void) => {
  const me = Symbol('layer');
  const lift = () => {
    const at = layers.indexOf(me);
    if (at >= 0) layers.splice(at, 1);
    if (at >= 0 && !layers.length) document.body.style.overflow = '';
  };
  const onTop = () => layers.at(-1) === me;
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !onTop() || e.defaultPrevented) return;
    e.preventDefault();
    escape();
  };

  watch(isOpen, (open) => {
    if (!import.meta.client) return;
    lift();
    if (!open) return;
    layers.push(me);
    document.body.style.overflow = 'hidden';
  }, { immediate: true });
  onMounted(() => window.addEventListener('keydown', onKey));
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKey);
    lift();
  });
  return { onTop };
};
