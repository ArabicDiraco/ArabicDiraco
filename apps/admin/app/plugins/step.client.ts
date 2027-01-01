/** Every page asks things with $fetch. When a server wants the second step first, the dialog comes up and the same question goes again. */
export default defineNuxtPlugin(() => {
  globalThis.$fetch = $fetch.create({
    async onResponseError({ response, options }) {
      if (response.status !== 401 || !(await takeStep(response._data?.code))) return;
      options.retry = 1;
      options.retryStatusCodes = [401];
    }
  }) as typeof globalThis.$fetch;
});
