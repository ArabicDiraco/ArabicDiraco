/**
 * Keeps the current item of a sideways-scrolling row in view.
 * `current` is only there so the row re-centres when it changes.
 */
export function swipeRow(row: HTMLElement, current: unknown) {
  let first = true;
  function centre() {
    const item = row.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]');
    if (item && row.scrollWidth > row.clientWidth) {
      const offset = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
      const calm = first || matchMedia('(prefers-reduced-motion: reduce)').matches;
      row.scrollTo({
        left: row.scrollLeft + offset - (row.clientWidth - item.offsetWidth) / 2,
        behavior: calm ? 'auto' : 'smooth'
      });
    }
    first = false;
  }
  void current;
  centre();
  return { update: () => requestAnimationFrame(centre) };
}
