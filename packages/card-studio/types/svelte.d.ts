/** Only for `tsc` in this package: the apps check the component itself with svelte-check. */
declare module '*.svelte' {
  import type { Component } from 'svelte';
  const component: Component<Record<string, unknown>>;
  export default component;
}
