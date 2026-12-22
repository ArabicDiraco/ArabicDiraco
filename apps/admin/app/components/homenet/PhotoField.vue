<script setup lang="ts">
import { ArrowLeft, ImagePlus, X } from 'lucide-vue-next';

/** Photos of a HomeNet item: upload, order (the first is the main one) and remove. */
const props = withDefaults(defineProps<{ modelValue: string[]; max?: number; label?: string }>(), {
  max: 20,
  label: 'Photos',
});
const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void; (e: 'busy', value: boolean): void }>();
const { photo, problem, upload } = useHomeNet();
const uploading = ref(false);
const error = ref('');

async function pick(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = [...(input.files ?? [])].slice(0, props.max === 1 ? 1 : props.max - props.modelValue.length);
  input.value = '';
  if (!files.length) return;
  uploading.value = true;
  emit('busy', true);
  error.value = '';
  try {
    const urls: string[] = [];
    // HomeNet takes 8 photos at a time.
    for (let i = 0; i < files.length; i += 8) urls.push(...(await upload(files.slice(i, i + 8))));
    emit('update:modelValue', props.max === 1 ? urls : [...props.modelValue, ...urls]);
  } catch (err) {
    error.value = problem(err);
  } finally {
    uploading.value = false;
    emit('busy', false);
  }
}
const remove = (i: number) => emit('update:modelValue', props.modelValue.filter((_, n) => n !== i));
function forward(i: number) {
  const next = [...props.modelValue];
  [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
  emit('update:modelValue', next);
}
</script>

<template>
  <div class="cms-field">
    <span class="cms-label">{{ label }}</span>
    <div class="pf">
      <figure v-for="(src, i) in modelValue" :key="src">
        <img :src="photo(src)" alt="" />
        <button v-if="i > 0" type="button" class="first" :aria-label="`Move photo ${i + 1} forward`" @click="forward(i)"><ArrowLeft :size="14" /></button>
        <button type="button" :aria-label="`Remove photo ${i + 1}`" @click="remove(i)"><X :size="14" /></button>
      </figure>
      <label v-if="max === 1 || modelValue.length < max" class="add">
        <ImagePlus :size="18" />
        {{ uploading ? 'Uploading…' : max === 1 && modelValue.length ? 'Replace' : 'Upload' }}
        <input type="file" accept="image/jpeg,image/png,image/webp" :multiple="max > 1" :disabled="uploading" @change="pick" />
      </label>
    </div>
    <span v-if="error" class="cms-field-error" role="alert">{{ error }}</span>
    <span v-else class="cms-hint">JPEG, PNG or WebP, at most 5 MB each.<template v-if="max > 1"> The first photo is the main one.</template></span>
  </div>
</template>

<style scoped>
.pf { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.pf figure, .add { position: relative; width: 7rem; height: 5rem; margin: 0; border-radius: var(--radius-md); overflow: hidden; border: 1px solid var(--border); }
.pf img { width: 100%; height: 100%; object-fit: cover; }
.pf button { position: absolute; top: 0.25rem; right: 0.25rem; display: grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 999px; background: rgb(0 0 0 / 0.65); color: #fff; }
.pf button.first { right: auto; left: 0.25rem; }
.add { display: grid; place-content: center; justify-items: center; gap: 0.25rem; border-style: dashed; font-size: 0.75rem; color: var(--muted-foreground); cursor: pointer; }
.add:hover, .add:focus-within { border-color: var(--ring); color: var(--foreground); }
.add input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
</style>
