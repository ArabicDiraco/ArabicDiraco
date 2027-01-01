/**
 * For the pages that show one overview of the Telebey site and change things in it: every change gives the new overview back.
 */
export const useOverview = <T extends object>(address: string) => {
  const { problem } = useTelebey();
  const data = ref<T | null>(null) as Ref<T | null>;
  const busy = ref(true);
  const error = ref('');
  const notice = ref('');

  /** False when it didn't work. `error` then says why. */
  async function run(body?: Record<string, unknown>, done = ''): Promise<boolean> {
    busy.value = true;
    error.value = '';
    notice.value = '';
    try {
      data.value = body ? await $fetch<T>(address, { method: 'POST', body }) : await $fetch<T>(address);
      notice.value = done;
      return true;
    } catch (e) {
      error.value = problem(e);
      return false;
    } finally {
      busy.value = false;
    }
  }
  onMounted(() => run());
  return { data, busy, error, notice, run };
};
