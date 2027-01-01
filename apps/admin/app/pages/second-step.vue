<script setup lang="ts">
import { KeyRound, Plus, Smartphone, Trash2 } from 'lucide-vue-next';
import type { Door } from '../../shared/types/session';

/** For everybody who uses Admin: how they themselves come in after their password. */
useHead({ title: 'Your second step' });

const { door, fetchSession } = useAuth();
const { busy, error, ask, run } = useDoor();
const adding = ref(false);
const codes = ref<string[]>([]);
const going = ref<Door['factors'][number] | null>(null);
const asking = ref(false);

const day = (at: string) => new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' });
/** The list only comes along when somebody is in, so it is asked again after every change. */
const again = () => run(fetchSession);
async function added() {
  adding.value = false;
  await again();
}
async function remove() {
  const f = going.value!;
  going.value = null;
  if (await run(() => ask('remove', { id: f.id }))) await again();
}
async function renew() {
  asking.value = false;
  codes.value = (await run(() => ask<{ recovery: string[] }>('new-recovery')))?.recovery ?? [];
}
async function kept() {
  codes.value = [];
  await again();
}
onMounted(again);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><KeyRound :size="22" /> Your second step</h1>
        <p class="cms-desc">What you use after your password. Have two, so you can still come in when you lose one.</p>
      </div>
      <button v-if="!adding" type="button" class="btn btn-primary" :disabled="busy" @click="adding = true"><Plus :size="15" /> Add one</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>

    <section class="cms-card">
      <ul class="steps">
        <li v-for="f in door?.factors" :key="f.id">
          <component :is="f.kind === 'passkey' ? KeyRound : Smartphone" :size="18" aria-hidden="true" />
          <span>{{ f.name || (f.kind === 'passkey' ? 'Passkey' : 'Code app') }}<span class="cms-muted"> added {{ day(f.createdAt) }}, {{ f.usedAt ? `last used ${day(f.usedAt)}` : 'not used yet' }}</span></span>
          <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="going = f"><Trash2 :size="14" /> Remove</button>
        </li>
      </ul>
    </section>

    <section class="cms-card">
      <h2>Recovery codes</h2>
      <p>For when you can’t use a passkey or app. You have {{ door?.has.recovery ?? 0 }} left, and each one works once.</p>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="asking = true">Make new codes</button>
    </section>

    <AppModal :open="adding" size="sm" title="Add a second step" @close="adding = false"><DoorSetup v-if="door && adding" :door="door" @done="added" /></AppModal>
    <AppModal :open="codes.length > 0" size="sm" title="Your new recovery codes" busy @close="kept"><DoorCodes v-if="codes.length" :codes="codes" @done="kept" /></AppModal>
    <ConfirmDialog :is-open="!!going" danger title="Remove this second step?" message="You can’t come in with it any more. The others keep working." confirm-label="Remove" @confirm="remove" @cancel="going = null" />
    <ConfirmDialog :is-open="asking" title="Make new recovery codes?" message="The ones you have now stop working." confirm-label="Make new codes" @confirm="renew" @cancel="asking = false" />
  </div>
</template>

<style scoped>
.cms-card { margin-bottom: 1rem; }
h2 { font-size: 1rem; font-weight: 600; margin-bottom: 0.25rem; }
.cms-card > .btn { margin-top: 0.75rem; }
.steps { list-style: none; margin: 0; padding: 0; }
.steps li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; padding: 0.6rem 0; font-size: 0.875rem; }
.steps li + li { border-top: 1px solid var(--border); }
.steps li > span { flex: 1; min-width: 10rem; }
</style>
