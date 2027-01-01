<script setup lang="ts">
/** What every plan on the site is bought as, at every supplier, and what we keep of its price. */
const props = defineProps<{ state: SupplierState; busy: boolean }>();
const emit = defineEmits<{ pick: [plan: string, seller: string]; choice: [how: 'cheapest' | 'order'] }>();
const { money } = useTelebey();

const at = (p: PlanPackages, id: string) => p.sellers.find((c) => c.supplier === id);
/** The one that gets the order. */
const first = (p: PlanPackages) => p.sellers.find(isPackage);
const names = computed(() => props.state.sellers.map((s) => s.name));
/** Suppliers that don't say what something costs, and where nobody filled it in yet. */
const unsaid = computed(() => props.state.sellers.filter((s) => props.state.plans.some((p) => {
  const c = at(p, s.id);
  return p.kind === 'plan' && c && isPackage(c) && c.costCents === null;
})).map((s) => s.name));
const listed = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? ''));
</script>

<template>
  <section class="cms-card">
    <h2>Which package every plan gets</h2>
    <p>Telebey looks for a package with the same data and days, that works in every country of the plan and costs less than your customer pays. You can also pick one yourself.</p>

    <fieldset v-if="state.sellers.length > 1" :disabled="busy">
      <legend>When more than one supplier has it</legend>
      <label class="cms-check-row"><input type="radio" name="buying" :checked="state.buying === 'cheapest'" @change="emit('choice', 'cheapest')" /> The cheapest gets the order</label>
      <label class="cms-check-row"><input type="radio" name="buying" :checked="state.buying === 'order'" @change="emit('choice', 'order')" /> {{ names[0] }} gets it, because that’s your first choice</label>
      <p v-if="state.buying === 'cheapest' && unsaid.length" class="cms-muted">{{ listed(unsaid) }} {{ unsaid.length > 1 ? 'don’t' : 'doesn’t' }} say what packages cost. Where you don’t fill it in, {{ names[0] }} gets the order.</p>
    </fieldset>

    <div class="scroll">
      <table class="cms-table cms-cards">
        <thead><tr><th>Plan</th><th v-for="s in state.sellers" :key="s.id">{{ s.name }}</th></tr></thead>
        <tbody>
          <tr v-for="p in state.plans" :key="p.id">
            <td>
              <strong>{{ p.name }}</strong><br />
              <span class="cms-muted">{{ [p.dataLabel, p.days ? `${p.days} days` : '', money(p.priceCents)].filter(Boolean).join(', ') }}</span>
              <template v-if="!first(p)"><br /><span class="cms-badge danger">Nobody can order it now</span></template>
            </td>
            <td v-for="s in state.sellers" :key="s.id" :data-label="s.name">
              <div v-for="c in [at(p, s.id)]" :key="c?.supplier" class="cell">
                <div v-if="c && isPackage(c)">
                  <span>{{ c.name }}</span>
                  <span class="cms-muted">{{ packageSize(c.dataMb, c.days) }}{{ c.picked ? '. Picked by hand' : '' }}</span>
                  <span v-if="c.costCents === null" class="cms-muted">Costs: not filled in</span>
                  <span v-else-if="c.costCents < p.priceCents">{{ money(c.costCents) }}, you keep {{ money(p.priceCents - c.costCents) }}</span>
                  <span v-else class="loss">{{ money(c.costCents) }}, so you lose {{ money(c.costCents - p.priceCents) }}</span>
                  <span v-if="c === first(p) && state.sellers.length > 1" class="cms-badge published">Gets the order</span>
                </div>
                <div v-else-if="c">
                  <span class="cms-muted">{{ c.problem }}</span>
                  <span v-if="c.hints[0] && !c.notHere" class="cms-muted">Closest: {{ c.hints[0].name }}. {{ c.hints[0].why }}.</span>
                </div>
                <button v-if="c" type="button" class="btn btn-secondary btn-sm" :disabled="busy" :aria-label="`Change ${p.name} at ${s.name}`" @click="emit('pick', p.id, s.id)">{{ isPackage(c) ? 'Change' : 'Pick one' }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
h2 { font-size: 1rem; font-weight: 600; margin: 0; }
p { margin: 0; font-size: 0.875rem; }
fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; align-items: center; }
fieldset p { flex-basis: 100%; }
legend { font-size: 0.8125rem; font-weight: 500; padding: 0; margin-bottom: 0.375rem; }
.scroll { overflow-x: auto; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; vertical-align: top; max-width: none; }
.cell { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
.cell > div { display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem; min-width: 0; }
.cell .btn { flex-shrink: 0; }
.loss { color: var(--danger); font-weight: 500; }
@media (max-width: 640px) {
  /* These are too long to stand beside a name. */
  .cms-table td[data-label], .cms-table td[data-label]::before { display: block; }
  .cms-table td[data-label] { padding-top: 0.625rem; }
}
@media (min-width: 641px) {
  .cms-table td:first-child { min-width: 11rem; }
  .cms-table td:not(:first-child) { min-width: 15rem; }
}
</style>
