export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  ssr: true,

  css: ['~/assets/css/main.css', '~/assets/css/sites.css'],

  app: {
    head: {
      title: 'CMS',
      titleTemplate: 'W1 Admin | %s',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Official W1.com CMS, Editorial, Moderation, and Operations Platform' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'shortcut icon', href: '/favicon.ico' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap' },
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
