export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4,
  },

  ssr: true,

  css: ['~/assets/css/main.css', '~/assets/css/sites.css', '~/assets/css/cms.css', '~/assets/css/brokerage.css'],

  app: {
    head: {
      title: 'CMS',
      titleTemplate: 'Arabic Diraco Admin | %s',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Official ArabicDiraco CMS, Editorial, Moderation, and Operations Platform' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=2' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png?v=2' },
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico?v=2' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png?v=2' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap' },
      ],
    },
  },

  runtimeConfig: {
    arabicDiracoInternalApiUrl: process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.ARABICDIRACO_API_URL || 'http://localhost:5000',
    public: {
      arabicDiracoApiUrl: process.env.NUXT_PUBLIC_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000',
      homenetUrl: process.env.NUXT_PUBLIC_HOMENET_URL || 'http://localhost:3005',
      telebeyUrl: process.env.NUXT_PUBLIC_TELEBEY_URL || 'http://localhost:3006',
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  devtools: { enabled: false },
});
