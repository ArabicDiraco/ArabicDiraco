<script lang="ts">
  /** Rows of 0 and 1, made by `lib/server/qr.ts`. */
  export let rows: string[];
  export let label: string;

  // The white edge of four squares belongs to the code: scanners need it.
  $: size = rows.length + 8;
  $: path = rows
    .flatMap((row, y) => [...row.matchAll(/1+/g)].map((run) => `M${run.index + 4} ${y + 4}h${run[0].length}v1h-${run[0].length}z`))
    .join('');
</script>

<svg viewBox="0 0 {size} {size}" role="img" aria-label={label} shape-rendering="crispEdges">
  <rect width={size} height={size} fill="#ffffff" />
  <path d={path} fill="#121417" />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
