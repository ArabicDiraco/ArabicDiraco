<script setup lang="ts">
import { KeyRound, Smartphone } from 'lucide-vue-next';
import type { Door } from '../../../shared/types/session';

/** Sets up a second step: the first one with a setup code, and more of them later. */
const props = defineProps<{ door: Door }>();
const emit = defineEmits<{ (e: 'done'): void }>();

const { busy, error, ask, run, addPasskey, canPasskey } = useDoor();
const setup = ref('');
const code = ref('');
const app = ref<{ ticket: string; secret: string; uri: string; qrSvg: string } | null>(null);
const recovery = ref<string[]>([]);
const passkeys = ref(false);
const field = ref<HTMLInputElement | null>(null);
const form = ref<HTMLFormElement | null>(null);

onMounted(() => (passkeys.value = props.door.canPasskey && canPasskey()));

/** The first one comes with recovery codes, and those come before anything else. */
const added = (res: { recovery?: string[] } | undefined) => {
  if (!res) return;
  if (res.recovery?.length) recovery.value = res.recovery;
  else emit('done');
};
const ready = () => props.door.enrolled || !!form.value?.reportValidity();
async function startPasskey() {
  if (ready()) added(await addPasskey(setup.value));
}
async function startApp() {
  if (!ready()) return;
  app.value = (await run(() => ask<NonNullable<typeof app.value>>('start-app', { setup: setup.value }))) ?? null;
  await nextTick();
  field.value?.focus();
}
async function finishApp() {
  const res = await run(() => ask<{ recovery?: string[] }>('finish-app', { ticket: app.value!.ticket, code: code.value }));
  if (!res) code.value = '';
  added(res);
}
const picture = computed(() => (app.value ? `data:image/svg+xml,${encodeURIComponent(app.value.qrSvg)}` : ''));
</script>

<template>
  <div class="setup">
    <DoorCodes v-if="recovery.length" :codes="recovery" @done="emit('done')" />

    <template v-else>
      <div v-if="error" class="cms-error" role="alert">{{ error }}</div>

      <form v-if="app" class="setup-part" @submit.prevent="finishApp">
        <p>Scan this with an app for codes, such as the Passwords app of your iPhone, Google Authenticator or 1Password.</p>
        <img :src="picture" alt="QR code for your app" class="setup-qr" />
        <p class="cms-muted">On this phone? <a :href="app.uri" class="setup-link">Open your app</a>, or type this key over:</p>
        <p class="setup-key">{{ app.secret }}</p>
        <label class="cms-field">
          <span class="cms-label">The six numbers your app shows</span>
          <input ref="field" v-model="code" class="form-input setup-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" title="Six numbers" maxlength="7" required />
        </label>
        <button type="submit" class="btn btn-primary" :disabled="busy">Go on</button>
        <button type="button" class="setup-back" @click="app = null">Back</button>
      </form>

      <form v-else ref="form" class="setup-part" @submit.prevent>
        <label v-if="!door.enrolled" class="cms-field">
          <span class="cms-label">Setup code</span>
          <input v-model="setup" class="form-input setup-code" type="text" name="setup" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60" required />
          <span class="cms-muted">{{ door.first ? 'You are the first. The code is in the log of the server that runs the Telebey site.' : 'An administrator makes one for you in Admin, under Administrators.' }}</span>
        </label>
        <button v-if="passkeys" type="button" class="btn btn-primary" :disabled="busy" @click="startPasskey"><KeyRound :size="16" aria-hidden="true" /> Use a passkey</button>
        <p v-if="passkeys" class="cms-muted">With your fingerprint, your face or a security key. A copied website can’t steal it.</p>
        <button type="button" :class="['btn', passkeys ? 'btn-secondary' : 'btn-primary']" :disabled="busy" @click="startApp"><Smartphone :size="16" aria-hidden="true" /> Use a code app</button>
      </form>
    </template>
  </div>
</template>

<style scoped>
.setup, .setup-part { display: flex; flex-direction: column; gap: 0.75rem; font-size: 0.875rem; }
.setup-qr { width: 100%; max-width: 13rem; align-self: center; background: #fff; padding: 0.5rem; border-radius: var(--radius-md); }
.setup-key { font-family: var(--font-mono); overflow-wrap: anywhere; text-align: center; }
.setup-code { font-family: var(--font-mono); font-size: 1.0625rem; letter-spacing: 0.06em; }
.setup-link { text-decoration: underline; }
.setup-back { align-self: center; font-size: 0.8125rem; color: var(--muted-foreground); text-decoration: underline; padding: 0.375rem; }
</style>
