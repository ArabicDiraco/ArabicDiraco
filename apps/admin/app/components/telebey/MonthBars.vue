<script setup lang="ts">
/** Twelve months as columns: hover or arrow keys for one month, and the same numbers as a table. */
const props = defineProps<{ title: string; items: { month: string; value: number }[]; format: (n: number) => string }>();

const active = ref(-1);
const top = computed(() => {
  const most = Math.max(...props.items.map((i) => i.value));
  if (most <= 0) return 0;
  const power = 10 ** Math.floor(Math.log10(most));
  return [1, 2, 4, 5, 10].map((m) => m * power).find((v) => v >= most)!;
});
const name = (month: string, style: 'short' | 'long' = 'short') =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}), timeZone: 'UTC' });
function move(by: number) {
  active.value = active.value < 0 ? props.items.length - 1 : Math.min(props.items.length - 1, Math.max(0, active.value + by));
}
</script>

<template>
  <section class="cms-card">
    <h2>{{ title }}</h2>
    <p v-if="!top" class="cms-muted">Nothing yet.</p>
    <template v-else>
      <p class="now" aria-live="polite">{{ active < 0 ? 'Last 12 months' : `${name(items[active]!.month, 'long')}: ${format(items[active]!.value)}` }}</p>
      <div class="plot" role="img" tabindex="0" :aria-label="title" @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)" @blur="active = -1" @pointerleave="active = -1">
        <div class="ticks" aria-hidden="true"><span>{{ format(top) }}</span><span>{{ format(top / 2) }}</span><span>{{ format(0) }}</span></div>
        <div class="area">
          <i style="top: 0" /><i style="top: 50%" /><i style="top: 100%" />
          <div v-for="(m, n) in items" :key="m.month" :class="['slot', { on: active === n }]" @pointerenter="active = n" @pointerdown="active = n">
            <span v-if="m.value > 0" :style="{ height: `${(m.value / top) * 100}%` }" />
            <small aria-hidden="true">{{ name(m.month).slice(0, 3) }}</small>
          </div>
        </div>
      </div>
      <details>
        <summary>Show as a table</summary>
        <table><tbody><tr v-for="m in [...items].reverse()" :key="m.month"><td>{{ name(m.month, 'long') }}</td><td>{{ format(m.value) }}</td></tr></tbody></table>
      </details>
    </template>
  </section>
</template>

<style scoped>
h2 { margin: 0; font-size: 1.05rem; }
.now { margin: 0.25rem 0 1.2rem; color: var(--color-text-muted, #64748b); }
.plot { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.6rem; margin-bottom: 2rem; border-radius: 4px; }
.ticks { display: flex; flex-direction: column; justify-content: space-between; height: calc(160px + 1.4em); margin-block: -0.7em; font-size: 0.75rem; line-height: 1.4; text-align: right; color: var(--color-text-muted, #64748b); font-variant-numeric: tabular-nums; }
.area { position: relative; display: flex; height: 160px; }
.area i { position: absolute; inset-inline: 0; height: 1px; background: var(--color-border, #e5e7eb); }
.slot { position: relative; flex: 1; display: flex; align-items: flex-end; justify-content: center; padding-inline: 1px; }
.slot span { width: 100%; max-width: 24px; min-height: 2px; border-radius: 4px 4px 0 0; background: #1877f2; }
.slot.on span { background: #0b4aa2; }
.slot small { position: absolute; top: calc(100% + 0.35rem); font-size: 0.72rem; color: var(--color-text-muted, #64748b); }
summary { cursor: pointer; font-weight: 600; font-size: 0.86rem; }
table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
td { padding: 0.35rem 0; border-bottom: 1px solid var(--color-border, #e5e7eb); }
td:last-child { text-align: right; }
</style>
