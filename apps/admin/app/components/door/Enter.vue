<script setup lang="ts">
import { KeyRound } from 'lucide-vue-next';
import type { Door } from '../../../shared/types/session';

/** The second step of somebody who has one already. */
const props = defineProps<{ door: Door }>();
const emit = defineEmits<{ (e: 'done'): void }>();

const { busy, error, ask, run, passkey, canPasskey } = useDoor();
const recovery = ref(false);
const code = ref('');
const field = ref<HTMLInputElement | null>(null);
const withPasskey = ref(false);
const typing = computed(() => recovery.value || props.door.has.app);

onMounted(() => {
  withPasskey.value = props.door.has.passkey && canPasskey();
  if (!withPasskey.value) field.value?.focus();
});

async function type() {
  if (await run(() => ask(recovery.value ? 'recovery' : 'numbers', { code: code.value }))) emit('done');
  else {
    code.value = '';
    await nextTick();
    field.value?.focus();
  }
}
const usePasskey = async () => {
  if (await passkey()) emit('done');
};
async function other() {
  recovery.value = !recovery.value;
  code.value = error.value = '';
  await nextTick();
  field.value?.focus();
}
</script>

<template>
  <div class="door">
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>

    <template v-if="withPasskey && !recovery">
      <button type="button" class="btn btn-primary" :disabled="busy" @click="usePasskey"><KeyRound :size="16" aria-hidden="true" /> Use your passkey</button>
      <p class="cms-muted">With your fingerprint, your face or a security key.</p>
    </template>

    <form v-if="typing" class="door-form" @submit.prevent="type">
      <label class="cms-field">
        <span class="cms-label">{{ recovery ? 'Recovery code' : withPasskey ? 'Or a code from your app' : 'Code from your app' }}</span>
        <input v-if="recovery" ref="field" v-model="code" class="form-input door-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" required />
        <input v-else ref="field" v-model="code" class="form-input door-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" title="Six numbers" maxlength="7" required />
      </label>
      <button type="submit" :class="['btn', withPasskey && !recovery ? 'btn-secondary' : 'btn-primary']" :disabled="busy">Go on</button>
    </form>

    <button v-if="recovery || door.has.recovery" type="button" class="door-link" @click="other">{{ recovery ? 'Back' : 'Use a recovery code' }}</button>
    <p v-if="!typing && !withPasskey" class="cms-muted">Your passkey doesn’t work in this browser. Use another one{{ door.has.recovery ? ', or a recovery code' : '' }}.</p>
  </div>
</template>

<style scoped>
.door { display: flex; flex-direction: column; gap: 0.75rem; }
.door-form { display: flex; flex-direction: column; gap: 0.75rem; }
.door-code { font-family: var(--font-mono); font-size: 1.125rem; letter-spacing: 0.08em; }
.door-link { align-self: center; font-size: 0.8125rem; color: var(--muted-foreground); text-decoration: underline; padding: 0.375rem; }
.door-link:hover { color: var(--foreground); }
</style>
