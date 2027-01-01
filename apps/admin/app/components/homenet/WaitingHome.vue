<script setup lang="ts">
import { Check, ExternalLink, Pencil, Undo2 } from 'lucide-vue-next';
import { homePrice, type HomeNetProperty } from '~/composables/useHomeNet';

/** One home that a member sent in. It stays off the site until it is approved here. */
const props = defineProps<{ home: HomeNetProperty; advisor?: string }>();
const emit = defineEmits<{ (e: 'approved'): void; (e: 'refuse'): void; (e: 'edit'): void }>();

const { photo, problem } = useHomeNet();
const permitNo = ref(props.home.permitNo);
const permitUrl = ref(props.home.permitUrl);
const saving = ref(false);
const error = ref('');

/** Where the Dubai Land Department lets anyone look up a permit. */
const CHECK_PERMITS = 'https://dubailand.gov.ae/en/eservices/validate-real-estate-licenses-and-permits/';

const PLACED_BY = { buyer: 'member', seller: 'private owner', agent: 'agent' };
const kind = computed(() => `${props.home.category}, ${props.home.purpose === 'buy' ? 'sale' : 'rent'}`);
const facts = computed(() => {
  const h = props.home;
  return [
    h.bedrooms && `${h.bedrooms} bedrooms`,
    h.bathrooms && `${h.bathrooms} bathrooms`,
    h.kitchens && `${h.kitchens} kitchens`,
    h.areaSqft && `${h.areaSqft.toLocaleString('en-US')} sq ft`,
    h.yearBuilt && `built in ${h.yearBuilt}`,
  ].filter(Boolean).join(' · ');
});

async function approve() {
  saving.value = true;
  error.value = '';
  try {
    await $fetch(`/api/homenet/properties/${props.home.id}`, {
      method: 'PATCH',
      body: { permitNo: permitNo.value, permitUrl: permitUrl.value, review: 'approved' },
    });
    emit('approved');
  } catch (e) {
    error.value = problem(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <article class="cms-card">
    <div class="wh-top">
      <img :src="photo(home.images[0])" alt="" />
      <div>
        <h3>{{ home.title }}</h3>
        <p><span class="wh-cap">{{ kind }}</span> · {{ homePrice(home) }}</p>
        <p class="cms-muted">{{ [home.address, home.neighborhood, home.city].filter(Boolean).join(', ') }}</p>
        <p class="cms-muted">
          Placed by {{ home.owner ? `${home.owner.name}, ${PLACED_BY[home.owner.kind]}` : 'a member' }}<template v-if="home.owner?.phone"> · <a :href="`tel:${home.owner.phone.replace(/[^+\d]/g, '')}`">{{ home.owner.phone }}</a></template>
          · Advisor: {{ advisor ?? 'none' }}
        </p>
      </div>
    </div>

    <details>
      <summary>Read the whole advert and see all photos</summary>
      <p v-if="facts" class="cms-muted">{{ facts }}</p>
      <p class="wh-text">{{ home.description || 'No description.' }}</p>
      <p v-if="home.amenities.length" class="cms-muted">Features: {{ home.amenities.join(', ') }}</p>
      <div class="wh-photos">
        <a v-for="src in home.images" :key="src" :href="photo(src)" target="_blank" rel="noopener"><img :src="photo(src)" alt="" loading="lazy" /></a>
      </div>
    </details>

    <form class="wh-form" @submit.prevent="approve">
      <label class="cms-field"><span class="cms-label">Permit number (Trakheesi) <span class="req">*</span></span><input v-model="permitNo" class="form-input" maxlength="40" required /></label>
      <label class="cms-field"><span class="cms-label">Link in the QR code of the permit</span><input v-model="permitUrl" class="form-input" inputmode="url" maxlength="400" placeholder="https://" /></label>
      <p class="cms-hint">
        Check the number before you approve:
        <a v-if="home.permitUrl" :href="home.permitUrl" target="_blank" rel="noopener noreferrer">open this permit <ExternalLink :size="12" /></a>
        <a v-else :href="CHECK_PERMITS" target="_blank" rel="noopener noreferrer">permits at the Dubai Land Department <ExternalLink :size="12" /></a>
      </p>
      <p v-if="error" class="cms-field-error" role="alert">{{ error }}</p>
      <div class="cms-actions">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="saving"><Check :size="15" /> {{ saving ? 'Saving…' : 'Approve and put online' }}</button>
        <button type="button" class="btn btn-secondary btn-sm" :disabled="saving" @click="emit('refuse')"><Undo2 :size="15" /> Send back</button>
        <button type="button" class="btn btn-secondary btn-sm" :disabled="saving" @click="emit('edit')"><Pencil :size="15" /> Edit</button>
      </div>
    </form>
  </article>
</template>

<style scoped>
.wh-top { display: flex; gap: 1rem; }
.wh-top img { width: 9rem; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius-md); background: var(--secondary); flex: none; }
.wh-top > div { display: grid; gap: 0.25rem; align-content: start; min-width: 0; font-size: 0.875rem; overflow-wrap: anywhere; }
h3 { font-size: 1rem; font-weight: 600; }
.wh-cap { text-transform: capitalize; }
summary { cursor: pointer; font-size: 0.875rem; font-weight: 500; }
details[open] > * + * { margin-top: 0.75rem; }
.wh-text { white-space: pre-line; overflow-wrap: anywhere; font-size: 0.875rem; max-width: 70ch; }
.wh-photos { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.wh-photos img { height: 7rem; border-radius: var(--radius-md); }
.wh-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.75rem; }
.wh-form > :not(label) { grid-column: 1 / -1; }
.cms-hint a { color: var(--foreground); text-decoration: underline; white-space: nowrap; }
.cms-hint svg { display: inline; }
@media (max-width: 560px) {
  .wh-top { flex-direction: column; }
  .wh-top img { width: 100%; }
}
</style>
