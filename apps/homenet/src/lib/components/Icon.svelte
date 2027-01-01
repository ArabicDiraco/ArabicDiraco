<script context="module" lang="ts">
  /** HomeNet's own outline icons on a 24 × 24 grid. The arrow is mirrored on the Arabic site. */
  const ICONS = {
    pin: '<path d="M12 21.5C8.2 17.6 5 14 5 10a7 7 0 0 1 14 0c0 4-3.2 7.6-7 11.5Z"/><circle cx="12" cy="10" r="2.6"/>',
    search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    menu: '<path d="M4 7.5h16M4 12h16M4 16.5h10"/>',
    heart: '<path d="M12 20.5C7 16.5 3 13 3 8.7A4.7 4.7 0 0 1 12 6.8a4.7 4.7 0 0 1 9 1.9c0 4.3-4 7.8-9 11.8Z"/>',
    chat: '<path d="M4 20.5V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4H8Z"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    roof: '<path d="M6 9.5l6 6 6-6"/>'
  } as const;
  export type IconName = keyof typeof ICONS;
  const POINTING: IconName[] = ['arrow'];
</script>

<script lang="ts">
  export let name: IconName;
  export let size = 18;
  /** Fills the shape, for something that is switched on. */
  export let solid = false;
</script>

<svg
  class="hn-icon"
  class:solid
  class:pointing={POINTING.includes(name)}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  aria-hidden="true">{@html ICONS[name]}</svg
>

<style>
  .hn-icon {
    display: block;
    flex-shrink: 0;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .solid {
    fill: currentColor;
  }

  :global([dir='rtl']) .pointing {
    transform: scaleX(-1);
  }
</style>
