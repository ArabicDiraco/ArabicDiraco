export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  ssr: true,

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      title: 'W1 Platform Administration & CMS',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Official W1.com CMS, Editorial, Moderation, and Operations Platform' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      ],
    },
  },

  runtimeConfig: {
    w1InternalApiUrl: process.env.INTERNAL_W1_API_URL || process.env.W1_API_URL || 'http://localhost:5000',
    public: {
      w1ApiUrl: process.env.NUXT_PUBLIC_W1_API_URL || process.env.PUBLIC_W1_API_URL || 'http://localhost:5000',
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  devtools: { enabled: false },
});
