export default defineEventHandler(async () => {
  const config = useRuntimeConfig();
  const base = String(
    process.env.INTERNAL_W1_API_URL
    || process.env.W1_API_URL
    || process.env.NUXT_W1_INTERNAL_API_URL
    || config.w1InternalApiUrl
    || config.public.w1ApiUrl
    || 'http://localhost:5000'
  ).replace(/\/$/, '');
  return await $fetch(`${base}/api/v1/setup/status`);
});
