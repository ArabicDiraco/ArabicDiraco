<script setup lang="ts">
/** Picks by hand what is bought for one plan at one supplier, or fills in what that costs. */
const props = defineProps<{ plan: PlanPackages | null; seller: SupplierState['sellers'][number] | null; busy: boolean; trouble: string }>();
const emit = defineEmits<{ close: []; change: [body: { supplierCodes?: Record<string, string>; supplierCosts?: Record<string, number | null> }, done: string] }>();
const { problem, money } = useTelebey();

interface Found { code: string; name: string; data: string; days: number | null; where: string; costCents: number | null; note: string; why: string }
const words = ref('');
const found = ref<Found[]>([]);
const more = ref(0);
const looking = ref(false);
const lost = ref('');
const cost = ref<number | ''>('');
const typed = ref('');

const now = computed(() => props.plan?.sellers.find((c) => c.supplier === props.seller?.id));
const chosen = computed(() => (now.value && isPackage(now.value) ? now.value : null));
const notHere = computed(() => !!now.value && !isPackage(now.value) && now.value.notHere);

let asked = 0;
async function look() {
  if (!props.plan || !props.seller?.hasList) return;
  const mine = ++asked;
  looking.value = true;
  try {
    const got = await $fetch<{ items: Found[]; more: number }>('/api/telebey/supplier/plans', { query: { supplier: props.seller.id, plan: props.plan.id, q: words.value } });
    // Somebody typed on in the meantime.
    if (mine !== asked) return;
    found.value = got.items;
    more.value = got.more;
    lost.value = '';
  } catch (e) {
    if (mine === asked) lost.value = problem(e);
  } finally {
    if (mine === asked) looking.value = false;
  }
}
let soon: ReturnType<typeof setTimeout> | undefined;
watch(words, () => {
  clearTimeout(soon);
  soon = setTimeout(look, 250);
});
onBeforeUnmount(() => clearTimeout(soon));

const toCost = () => (cost.value = chosen.value && chosen.value.costCents !== null ? chosen.value.costCents / 100 : '');
watch(() => props.plan && props.seller && `${props.plan.id} ${props.seller.id}`, (open) => {
  if (!open) return;
  clearTimeout(soon);
  words.value = lost.value = '';
  found.value = [];
  more.value = 0;
  typed.value = chosen.value?.picked ? chosen.value.code : '';
  toCost();
  void look();
}, { immediate: true });
watch(() => chosen.value?.code, toCost);

/** What somebody filled in was for the package from before, so that goes. */
function pick(code: string, done: string) {
  const { id } = props.seller!;
  emit('change', { supplierCodes: { [id]: code }, ...(chosen.value?.costCents != null && !chosen.value.saysCost ? { supplierCosts: { [id]: null } } : {}) }, done);
}
const saveCost = () => emit('change', { supplierCosts: { [props.seller!.id]: cost.value === '' ? null : Math.round(Number(cost.value) * 100) } }, `What ${props.plan!.name} costs at ${props.seller!.name} is saved.`);
</script>

<template>
  <AppModal :open="!!plan && !!seller" size="lg" :title="plan && seller ? `${plan.name} at ${seller.name}` : ''" :description="plan ? `Your customer gets ${plan.dataLabel}${plan.days ? ` for ${plan.days} days` : ''} and pays ${money(plan.priceCents)}.` : ''" :busy="busy" @close="emit('close')">
    <div v-if="plan && seller" class="body">
      <div v-if="trouble" class="cms-error" role="alert">{{ trouble }}</div>
      <section>
        <p v-if="chosen"><strong>{{ chosen.name }}</strong> {{ chosen.picked ? 'was picked by one of you.' : 'was found by Telebey.' }} {{ packageSize(chosen.dataMb, chosen.days) }}{{ chosen.saysCost ? `, for ${money(chosen.costCents!)}` : '' }}</p>
        <p v-else-if="notHere">You don’t buy this plan here.</p>
        <p v-else-if="now && !isPackage(now)">{{ now.problem }}</p>
        <div class="cms-actions">
          <button v-if="chosen?.picked || notHere" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="pick('', `Telebey picks the package for ${plan.name} again.`)">Let Telebey pick it</button>
          <button v-if="!notHere" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="pick('-', `${plan.name} isn’t bought at ${seller.name} any more.`)">Don’t buy it here</button>
        </div>
      </section>

      <form v-if="chosen && !chosen.saysCost" class="line" @submit.prevent="saveCost">
        <label class="cms-field">
          <span class="cms-label">What this costs you at {{ seller.name }}, in dollars</span>
          <input v-model="cost" type="number" min="0" max="100000" step="any" class="form-input" />
          <span class="cms-hint">{{ seller.name }} doesn’t say it here, so look it up in your agreement. Then the cheapest supplier gets the order, and you see what you keep.</span>
        </label>
        <button type="submit" class="btn btn-secondary" :disabled="busy">Save</button>
      </form>

      <form v-if="!seller.hasList" class="line" @submit.prevent="pick(typed, `${plan.name} is bought as ${typed || 'its own code'} at ${seller.name}.`)">
        <label class="cms-field">
          <span class="cms-label">What {{ seller.name }} calls this package</span>
          <input v-model="typed" maxlength="120" class="form-input" autocomplete="off" />
          <span class="cms-hint">{{ seller.name }} has no list, so type the code yourself. Empty means the code of the plan.</span>
        </label>
        <button type="submit" class="btn btn-secondary" :disabled="busy">Save</button>
      </form>

      <section v-else>
        <label class="cms-field">
          <span class="cms-label">Pick another one</span>
          <input v-model="words" type="search" class="form-input" placeholder="A country, 10 GB, or a name" autocomplete="off" />
        </label>
        <div v-if="lost" class="cms-error" role="alert">{{ lost }}</div>
        <p v-else-if="!looking && !found.length" class="cms-muted">Nothing found.</p>
        <ul :class="{ looking }">
          <li v-for="p in found" :key="p.code">
            <div>
              <strong>{{ p.name }}</strong>
              <p class="cms-muted">{{ [p.data, p.days ? `${p.days} days` : '', p.costCents === null ? '' : money(p.costCents), p.where].filter(Boolean).join(', ') }}</p>
              <p v-if="p.why" class="why">{{ p.why }}</p>
              <p v-if="p.note" class="cms-muted">{{ p.note }}</p>
            </div>
            <span v-if="chosen?.code === p.code" class="cms-badge published">This one now</span>
            <button v-else type="button" class="btn btn-secondary btn-sm" :disabled="busy" :aria-label="`Use ${p.name}`" @click="pick(p.code, `${plan.name} is bought as ${p.name} at ${seller.name} from now on.`)">Use this</button>
          </li>
        </ul>
        <p v-if="more" class="cms-muted">And {{ more.toLocaleString() }} more. Type something to find them.</p>
      </section>
    </div>
  </AppModal>
</template>

<style scoped>
.body, section { display: grid; gap: 0.875rem; align-content: start; }
.body { gap: 1.25rem; }
p { margin: 0; font-size: 0.875rem; }
.cms-muted { font-size: 0.8125rem; }
.why { font-size: 0.8125rem; color: var(--warning-foreground); }
.line { display: flex; gap: 0.625rem; align-items: flex-start; }
.line .cms-field { flex: 1; }
.line .btn { margin-top: 1.5625rem; }
ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--border); transition: opacity 0.15s ease; }
ul.looking { opacity: 0.6; }
ul:empty { border: 0; }
li { display: flex; gap: 0.75rem; align-items: center; justify-content: space-between; padding: 0.625rem 0; border-bottom: 1px solid var(--border); font-size: 0.875rem; }
li > div { min-width: 0; overflow-wrap: anywhere; }
li > .btn, li > .cms-badge { flex-shrink: 0; }
@media (prefers-reduced-motion: reduce) { ul { transition: none; } }
</style>
