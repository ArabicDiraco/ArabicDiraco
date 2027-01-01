/**
 * Nuxt fixes runtimeConfig while building, and afterwards only listens to its own spelling of these names. This makes
 * the names in .env.example count when the server starts too, so one build or Docker image runs on any address.
 */
const NAMES = {
  NUXT_PUBLIC_ARABIC_DIRACO_API_URL: ['NUXT_PUBLIC_ARABICDIRACO_API_URL', 'PUBLIC_ARABICDIRACO_API_URL'],
  NUXT_ARABIC_DIRACO_INTERNAL_API_URL: ['INTERNAL_ARABICDIRACO_API_URL', 'ARABICDIRACO_API_URL'],
};

export default defineNitroPlugin(() => {
  for (const [name, known] of Object.entries(NAMES)) {
    const value = known.map((n) => process.env[n]).find(Boolean);
    if (value) process.env[name] ??= value;
  }
});
