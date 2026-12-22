/** Lets an element rise in when it scrolls into view. Elements already on screen, and pages without JS, are not hidden. */
export function reveal(node: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (node.getBoundingClientRect().top < innerHeight) return;

  node.classList.add('hn-reveal');
  const done = () => node.classList.remove('hn-reveal', 'hn-in');
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    node.classList.add('hn-in');
    setTimeout(done, 700);
  });
  observer.observe(node);
  return { destroy: () => observer.disconnect() };
}
