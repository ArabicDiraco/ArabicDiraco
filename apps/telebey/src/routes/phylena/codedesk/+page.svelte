<script lang="ts">
  import { onMount } from 'svelte';
  import { l, lang } from '$lib/i18n';
  import HomeChatInput from './HomeChatInput.svelte';
  import PhylenaStage from './PhylenaStage.svelte';
  import { PHYLENA_DOTS } from './phylenaIcons';

  $: isAr = $lang === 'ar';
  $: phLang = isAr ? 'ar' : 'en';
  $: phUrl = (path: string) => `https://platform.phylena.com/${phLang}${path}`;

  // Official Arabic strings from Platform.phylena (claude/laughing-archimedes-nxdkz3 -> assets/i18n/ar.json)
  const AR: Record<string, string> = {
    'Run autonomous robotics': 'شغّل الروبوتات الذاتية',
    'on Telebey 5G': 'على شبكة Telebey 5G',
    'Start chat': 'ابدأ الدردشة',
    'Code and chat side by side': 'الكود والدردشة جنبًا إلى جنب',
    'You read along while the model writes the code.': 'تتابع القراءة بينما يكتب النموذج الكود.',
    'What do you want to know?': 'ماذا تريد أن تعرف؟',
    'Connect the data you already have': 'اربط البيانات التي لديك بالفعل',
    'REST API': 'REST API',
    'CSV files': 'ملفات CSV',
    Sensors: 'أجهزة الاستشعار',
    'Push API': 'Push API',
    'The iPhone app': 'تطبيق iPhone',
    'How it works, in four screens.': 'طريقة عمله في أربع شاشات.',
    'Ask anything': 'اسأل أي شيء',
    'Type a question. You can try it without an account.': 'اكتب سؤالًا. يمكنك التجربة من دون حساب.',
    'Get the answer': 'احصل على الإجابة',
    'Phylena reasons first, then answers with text and code.': 'تفكر Phylena أولًا، ثم تجيب بالنص والكود.',
    'Find it back': 'اعثر عليها مجددًا',
    'Your chats stay on your phone, with search.': 'تبقى محادثاتك على هاتفك، مع إمكانية البحث.',
    'Log in': 'تسجيل الدخول',
    'Use your Phylena account for more messages.': 'استخدم حساب Phylena لمزيد من الرسائل.',
    'Preview: the finished app may look a little different.': 'معاينة: قد يبدو التطبيق النهائي مختلفًا قليلًا.',
    'Download on the': 'حمّله من',
    'Get it on': 'احصل عليه من',
    'The app is not in the store yet. You can already use Phylena here in your browser.':
      'التطبيق ليس في المتجر بعد. يمكنك استخدام Phylena الآن هنا في متصفحك.',
    'CodeDesk for Mac': 'CodeDesk لأجهزة Mac',
    'A coding and robotics desk in your terminal.': 'مكتب للبرمجة والروبوتات في الطرفية.',
    'Robot tasks': 'مهام الروبوت',
    'Give a robot a task and follow every step. It only runs after you allow it.':
      'أعطِ الروبوت مهمة وتابع كل خطوة. لا تبدأ إلا بعد موافقتك.',
    'The robot task on these screens ran in a simulation.': 'نُفذت مهمة الروبوت في هذه الشاشات داخل محاكاة.',
    'Delivering tech solutions': 'حلول تقنية فعّالة',
    'We build one AI platform for your company data, so every team works with answers instead of raw data.':
      'نبني منصة ذكاء اصطناعي واحدة لبيانات شركتك، ليعمل كل فريق بالإجابات بدلاً من البيانات الخام.',
    'Use AI to get more out of your company data': 'استفد أكثر من بيانات شركتك بالذكاء الاصطناعي',
    'See what CA7 can do': 'اكتشف ما يمكن لـ CA7 فعله',
    'See how Phylena works, from data source to answer': 'تعرّف على طريقة عمل Phylena، من مصدر البيانات إلى الإجابة',
    'See our workflow': 'شاهد طريقة عملنا',
    'Questions about your data or your setup? Talk to a person on our team.':
      'لديك أسئلة عن بياناتك أو إعدادك؟ تحدّث مع شخص من فريقنا.',
    'Meet our experts': 'تعرّف على خبرائنا',
    'Try Phylena now.': 'جرّب Phylena الآن.',
    'Get Telebey for Robotics': 'احصل على Telebey للروبوتات',
    'Compare 5G plans': 'قارن باقات 5G',
    'Power it with Telebey 5G': 'شغّلها بشبكة Telebey 5G'
  };

  $: tr = (key: string) => (isAr ? AR[key] ?? key : key);

  let dark = false;
  let chatFocused = false;
  let chatPulseCount = 0;
  let storeModal: string | null = null;

  const SOURCES = [
    { label: 'REST API', icon: 'api' },
    { label: 'CSV files', icon: 'datasets' },
    { label: 'Sensors', icon: 'sensor' },
    { label: 'Push API', icon: 'integrate' }
  ];

  const PHONE_STEPS = [
    {
      img: '/phylena-assets/app/welcome-light.webp',
      title: 'Ask anything',
      desc: 'Type a question. You can try it without an account.'
    },
    {
      img: '/phylena-assets/app/chat-dark.webp',
      title: 'Get the answer',
      desc: 'Phylena reasons first, then answers with text and code.'
    },
    {
      img: '/phylena-assets/app/history.webp',
      title: 'Find it back',
      desc: 'Your chats stay on your phone, with search.'
    },
    {
      img: '/phylena-assets/app/login.webp',
      title: 'Log in',
      desc: 'Use your Phylena account for more messages.'
    }
  ];

  const NEXT_CARDS = [
    {
      title: 'Use AI to get more out of your company data',
      link: 'See what CA7 can do',
      local: '/cloud/models',
      icon: 'models'
    },
    {
      title: 'See how Phylena works, from data source to answer',
      link: 'See our workflow',
      local: '/cloud/datasets',
      icon: 'database'
    },
    {
      title: 'Questions about your data or your setup? Talk to a person on our team.',
      link: 'Meet our experts',
      local: '/help',
      icon: 'support'
    }
  ];

  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') storeModal = null;
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
</script>

<svelte:head>
  <title>Phylena CodeDesk — {tr('Run autonomous robotics')} {tr('on Telebey 5G')} | Telebey</title>
  <meta
    name="description"
    content={tr('We build one AI platform for your company data, so every team works with answers instead of raw data.')}
  />
</svelte:head>

<div id="phylena-top" class="ph-root" class:dark dir={isAr ? 'rtl' : 'ltr'}>
  <!-- 1. _Hero: Headline in Geist (single colour) + Telebey Robotics buttons + CodeDesk stage -->
  <section class="ph-sec ph-sec-hero">
    <div class="ph-container">
      <h1 class="ph-h1">
        {tr('Run autonomous robotics')}<br />{tr('on Telebey 5G')}
      </h1>

      <div class="ph-cta-gap ph-promo-actions">
        <a href={$l('/business')} class="ph-promo-btn-primary">
          <span>{tr('Get Telebey for Robotics')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </a>
        <a href={$l('/plans')} class="ph-promo-btn-ghost">
          <span>{tr('Compare 5G plans')}</span>
        </a>
      </div>

      <div class="ph-hero-stage-wrap">
        <PhylenaStage {dark} still={true} strength={0.4}>
          <div class="ph-soft-stage ph-soft-stage--hero">
            <div class="ph-stage-max">
              <div class="ph-desk-aspect">
                <div class="ph-device ph-device--window">
                  <div class="ph-device-inner">
                    <img
                      src="/phylena-assets/codedesk/desk.webp"
                      alt={tr('Code and chat side by side')}
                      class="ph-shot-img"
                      decoding="async"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </PhylenaStage>
      </div>

      <div class="ph-lead ph-lead--mt16">
        <h2>{tr('Code and chat side by side')}</h2>
        <p>{tr('You read along while the model writes the code.')}</p>
      </div>
    </div>
  </section>

  <!-- 2. _Chat: AppWindow ("Phylena") with ChatComposer on live animated SoftStage -->
  <section class="ph-sec">
    <div class="ph-container">
      <PhylenaStage {dark} still={false} strength={0.4} focused={chatFocused} pulseCount={chatPulseCount}>
        <div class="ph-soft-stage ph-soft-stage--chat">
          <div class="ph-stage-max">
            <div class="ph-app-window">
              <div class="ph-win-bar">
                <div class="ph-win-dots" aria-hidden="true">
                  <span></span><span></span><span></span>
                </div>
                <span class="ph-win-title">Phylena</span>
              </div>
              <div class="ph-win-body">
                <div class="ph-win-inner">
                  <h2 class="ph-chat-h2">{tr('What do you want to know?')}</h2>
                  <div class="ph-chat-composer-wrap">
                    <HomeChatInput
                      {dark}
                      {isAr}
                      on:focusChange={(e) => (chatFocused = e.detail)}
                      on:typingPulse={() => (chatPulseCount += 1)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </PhylenaStage>
    </div>
  </section>

  <!-- 3. _Sources: Connect the data you already have (4 dotted-icon tiles) -->
  <section class="ph-sec ph-sec--notop">
    <div class="ph-container">
      <p class="ph-sources-caption">{tr('Connect the data you already have')}</p>
      <div class="ph-sources-grid">
        {#each SOURCES as s (s.label)}
          <div class="ph-flat-card ph-source-tile">
            <img src={`/phylena-assets/icons/${s.icon}.svg`} alt="" width="28" height="28" class="ph-dot-icon" loading="lazy" />
            <span>{tr(s.label)}</span>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <!-- 4. _Phone: The iPhone app in four screens + StoreBadges -->
  <section class="ph-sec">
    <div class="ph-container">
      <div class="ph-sec-title">
        <h2>{tr('The iPhone app')}</h2>
        <p>{tr('How it works, in four screens.')}</p>
      </div>

      <div class="ph-phone-row">
        {#each PHONE_STEPS as step (step.img)}
          <article class="ph-flat-card ph-phone-card">
            <div class="ph-lead ph-phone-lead">
              <h3>{tr(step.title)}</h3>
              <p>{tr(step.desc)}</p>
            </div>
            <PhylenaStage {dark} still={true} strength={1}>
              <div class="ph-phone-stage">
                <div class="ph-device ph-device--phone">
                  <div class="ph-device-inner ph-device-inner--phone">
                    <img src={step.img} alt={tr(step.title)} class="ph-shot-img" loading="lazy" decoding="async" />
                  </div>
                </div>
              </div>
            </PhylenaStage>
          </article>
        {/each}
      </div>

      <p class="ph-faint-note">{tr('Preview: the finished app may look a little different.')}</p>

      <div class="ph-store-row">
        <button type="button" class="ph-store-btn" on:click={() => (storeModal = 'App Store')}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="#ffffff" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
          </svg>
          <span class="ph-store-copy">
            <span class="ph-store-lead">{tr('Download on the')}</span>
            <span class="ph-store-name">App Store</span>
          </span>
        </button>

        <button type="button" class="ph-store-btn" on:click={() => (storeModal = 'Google Play')}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path fill="#4285F4" d="M3.61 1.814 13.793 12 3.61 22.186a1.52 1.52 0 0 1-.61-1.22V3.034c0-.495.24-.94.61-1.22Z" />
            <path fill="#FBBC04" d="m17.304 8.488-3.511 3.512 3.511 3.512 3.963-2.256c.755-.43.755-1.582 0-2.012l-3.963-2.756Z" />
            <path fill="#EA4335" d="M3.61 22.186c.35.252.815.323 1.26.07l12.434-6.744L13.793 12 3.61 22.186Z" />
            <path fill="#34A853" d="M4.87 1.744c-.445-.253-.91-.182-1.26.07L13.793 12l3.511-3.512L4.87 1.744Z" />
          </svg>
          <span class="ph-store-copy">
            <span class="ph-store-lead ph-store-lead--caps">{tr('Get it on')}</span>
            <span class="ph-store-name">Google Play</span>
          </span>
        </button>
      </div>
    </div>
  </section>

  <!-- 5. _CodeDesk: CodeDesk for Mac + Robot tasks screenshot -->
  <section class="ph-sec">
    <div class="ph-container">
      <div class="ph-sec-title">
        <h2>{tr('CodeDesk for Mac')}</h2>
        <p>{tr('A coding and robotics desk in your terminal.')}</p>
      </div>

      <div class="ph-flat-card ph-feature-row">
        <div class="ph-feature-stage">
          <PhylenaStage {dark} still={true} strength={1}>
            <div class="ph-robot-stage">
              <div class="ph-robot-wrap">
                <div class="ph-device ph-device--window ph-device--fill">
                  <div class="ph-device-inner">
                    <img
                      src="/phylena-assets/codedesk/robot.webp"
                      alt={tr('Robot tasks')}
                      class="ph-shot-img"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                </div>
              </div>
            </div>
          </PhylenaStage>
        </div>

        <div class="ph-feature-text">
          <div class="ph-lead ph-lead--lg">
            <h3>{tr('Robot tasks')}</h3>
            <p>{tr('Give a robot a task and follow every step. It only runs after you allow it.')}</p>
          </div>
          <p class="ph-faint-note ph-faint-note--sm">
            {tr('The robot task on these screens ran in a simulation.')}
          </p>
        </div>
      </div>
    </div>
  </section>

  <!-- 6. _Next: Delivering tech solutions (3 flat cards with IconPlates on stages) -->
  <section class="ph-sec">
    <div class="ph-container">
      <div class="ph-sec-title">
        <h2>{tr('Delivering tech solutions')}</h2>
        <p>{tr('We build one AI platform for your company data, so every team works with answers instead of raw data.')}</p>
      </div>

      <div class="ph-next-grid">
        {#each NEXT_CARDS as card (card.local)}
          <a href={$l(card.local)} class="ph-flat-card ph-flat-card--link ph-next-card">
            <div class="ph-next-head">
              <h3 class="ph-next-title">{tr(card.title)}</h3>
              <span class="ph-arrow-link">
                <span>{tr(card.link)}</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </span>
            </div>
            <PhylenaStage {dark} still={true} strength={1}>
              <div class="ph-icon-stage">
                <div class="ph-icon-plate">
                  <img src={`/phylena-assets/icons/${card.icon}.svg`} alt="" width="92" height="92" loading="lazy" />
                </div>
              </div>
            </PhylenaStage>
          </a>
        {/each}
      </div>
    </div>
  </section>

  <!-- 7. _Closing: "Try Phylena now." + Start chat & Telebey 5G buttons -->
  <section class="ph-sec ph-closing">
    <div class="ph-container ph-closing-inner">
      <h2 class="ph-closing-h2">{tr('Try Phylena now.')}</h2>
      <div class="ph-closing-btns">
        <a href={phUrl('/chat-ca7')} target="_blank" rel="noopener noreferrer" class="ph-main-btn">
          <span>{tr('Start chat')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </a>
        <a href={$l('/plans')} class="ph-promo-btn-primary">
          <span>{tr('Power it with Telebey 5G')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </a>
      </div>
    </div>
  </section>

  <!-- Store Badges Modal (exact port of store_badges.dart) -->
  {#if storeModal}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ph-store-dialog-title"
      tabindex="-1"
      class="ph-modal-bg"
      on:click={() => (storeModal = null)}
    >
      <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
      <div class="ph-modal-box" on:click|stopPropagation>
        <div class="ph-modal-top">
          <div class="ph-modal-title-row">
            <svg viewBox="0 0 100 100" class="ph-mark-sm" fill="currentColor" aria-hidden="true">
              {#each PHYLENA_DOTS as [cx, cy, r], i (i)}
                <circle {cx} {cy} {r} />
              {/each}
            </svg>
            <h2 id="ph-store-dialog-title">
              {isAr ? `Phylena على ${storeModal}` : `Phylena on ${storeModal}`}
            </h2>
          </div>
          <button
            type="button"
            class="ph-modal-close"
            aria-label="Close"
            on:click={() => (storeModal = null)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <p class="ph-modal-copy">
          {tr('The app is not in the store yet. You can already use Phylena here in your browser.')}
        </p>

        <a
          href={phUrl('/chat-ca7')}
          target="_blank"
          rel="noopener noreferrer"
          class="ph-modal-cta"
          on:click={() => (storeModal = null)}
        >
          {tr('Start chat')}
        </a>
      </div>
    </div>
  {/if}
</div>

<style>
  @font-face {
    font-family: 'Geist';
    src: url('/phylena-assets/fonts/Geist-Regular.ttf') format('truetype');
    font-weight: 400;
    font-display: swap;
  }
  @font-face {
    font-family: 'Geist';
    src: url('/phylena-assets/fonts/Geist-Medium.ttf') format('truetype');
    font-weight: 500;
    font-display: swap;
  }
  @font-face {
    font-family: 'Geist';
    src: url('/phylena-assets/fonts/Geist-SemiBold.ttf') format('truetype');
    font-weight: 600;
    font-display: swap;
  }
  @font-face {
    font-family: 'Geist';
    src: url('/phylena-assets/fonts/Geist-Bold.ttf') format('truetype');
    font-weight: 700;
    font-display: swap;
  }

  .ph-root {
    --ph-bg: #ffffff;
    --ph-fg: #131416;
    --ph-muted: #586069;
    --ph-faint: #7c818c;
    --ph-card: #f4f5f7;
    --ph-line: #eceef2;
    --ph-surface: #f4f5f7;
    --ph-surface-hover: #eceef1;
    --ph-outline: #e4e6ea;
    --ph-primary-bg: #131416;
    --ph-primary-fg: #ffffff;
    --ph-blue: #1e56ff;
    --ph-link: #1e56ff;

    background: var(--ph-bg);
    color: var(--ph-fg);
    font-family: 'Geist', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
    transition: background-color 220ms ease, color 220ms ease;
    overflow-x: clip;
  }

  .ph-root.dark {
    --ph-bg: #161616;
    --ph-fg: #f4f4f5;
    --ph-muted: #9b9ba4;
    --ph-faint: #8b8b8b;
    --ph-card: #1e1e22;
    --ph-line: #27272a;
    --ph-surface: #242424;
    --ph-surface-hover: #2c2c2c;
    --ph-outline: #303030;
    --ph-primary-bg: #ffffff;
    --ph-primary-fg: #111111;
    --ph-link: #7aa2ff;
  }

  /* SiteContainer: 82% desktop max 1220px, 24px tablet, 16px mobile */
  .ph-container {
    width: 100%;
    margin-inline: auto;
    padding-inline: 16px;
  }
  @media (min-width: 640px) {
    .ph-container {
      padding-inline: 24px;
    }
  }
  @media (min-width: 1024px) {
    .ph-container {
      width: 82%;
      max-width: 1220px;
      padding-inline: 0;
    }
  }

  .ph-mark-sm {
    width: 24px;
    height: 24px;
    color: var(--ph-blue);
    flex-shrink: 0;
  }

  /* LandingSection spacing */
  .ph-sec {
    padding-block: 36px;
  }
  @media (min-width: 1024px) {
    .ph-sec {
      padding-block: 56px;
    }
  }
  .ph-sec--notop {
    padding-top: 0;
  }
  .ph-sec-hero {
    padding-top: 40px;
  }
  @media (min-width: 1024px) {
    .ph-sec-hero {
      padding-top: 72px;
    }
  }

  /* Headline (theme.dart: Geist, w500, single colour, never italic, letter-spacing -0.035em) */
  .ph-h1 {
    margin: 0;
    font-family: 'Geist', system-ui, sans-serif;
    font-weight: 500;
    font-size: 36px;
    line-height: 1.08;
    letter-spacing: -0.035em;
    color: var(--ph-fg);
  }
  @media (min-width: 640px) {
    .ph-h1 {
      font-size: 46px;
    }
  }
  @media (min-width: 1024px) {
    .ph-h1 {
      font-size: 52px;
    }
  }

  .ph-cta-gap {
    margin-top: 24px;
  }

  /* MainButton */
  .ph-main-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 12px 20px;
    border-radius: 8px;
    background: var(--ph-primary-bg);
    color: var(--ph-primary-fg);
    font-size: 15px;
    line-height: 1.3;
    font-weight: 500;
    text-decoration: none;
    transition: opacity 150ms ease;
  }
  .ph-main-btn:hover {
    opacity: 0.88;
  }
  .ph-root[dir='rtl'] .ph-main-btn svg,
  .ph-root[dir='rtl'] .ph-arrow-link svg {
    transform: scaleX(-1);
  }

  /* Hero SoftStage + CodeDesk desk screenshot */
  .ph-hero-stage-wrap {
    margin-top: 32px;
  }
  @media (min-width: 1024px) {
    .ph-hero-stage-wrap {
      margin-top: 48px;
    }
  }

  .ph-soft-stage {
    width: 100%;
    display: flex;
    justify-content: center;
  }
  .ph-soft-stage--hero {
    padding: 24px 12px 0;
  }
  @media (min-width: 640px) {
    .ph-soft-stage--hero {
      padding: 48px 48px 0;
    }
  }
  @media (min-width: 1024px) {
    .ph-soft-stage--hero {
      padding: 72px 48px 0;
    }
  }

  .ph-soft-stage--chat {
    padding: 40px 8px;
  }
  @media (min-width: 640px) {
    .ph-soft-stage--chat {
      padding: 40px 48px;
    }
  }
  @media (min-width: 1024px) {
    .ph-soft-stage--chat {
      padding: 64px 48px;
    }
  }

  .ph-stage-max {
    width: 100%;
    max-width: 920px;
  }

  .ph-desk-aspect {
    width: 100%;
    aspect-ratio: 1600 / 1003;
  }

  /* DeviceShot */
  .ph-device {
    width: 100%;
    height: 100%;
    overflow: hidden;
    box-shadow: 0 18px 48px rgba(11, 27, 77, 0.18);
  }
  .ph-device--window {
    background: #34383a;
    padding: 1px 1px 0;
    border-radius: 12px 12px 0 0;
  }
  .ph-device--phone {
    background: #0e1014;
    padding: 6px 6px 0;
    border-radius: 32px 32px 0 0;
  }
  .ph-device-inner {
    width: 100%;
    height: 100%;
    background: #1e2223;
    border-radius: 11px 11px 0 0;
    overflow: hidden;
  }
  .ph-device-inner--phone {
    border-radius: 26px 26px 0 0;
  }
  .ph-shot-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top left;
    display: block;
  }

  /* LeadText */
  .ph-lead--mt16 {
    margin-top: 16px;
  }
  .ph-lead h2,
  .ph-lead h3 {
    margin: 0;
    font-family: 'Geist', system-ui, sans-serif;
    font-size: 16px;
    line-height: 1.4;
    font-weight: 500;
    color: var(--ph-fg);
  }
  .ph-lead p {
    margin: 0;
    font-size: 16px;
    line-height: 1.4;
    color: var(--ph-muted);
  }
  .ph-lead--lg h3,
  .ph-lead--lg p {
    font-size: 21px;
    letter-spacing: -0.2px;
  }

  /* AppWindow (_Chat) */
  .ph-app-window {
    background: var(--ph-bg);
    border: 1px solid var(--ph-outline);
    border-radius: 12px;
    box-shadow: 0 18px 48px rgba(11, 27, 77, 0.18);
    overflow: hidden;
  }
  .ph-win-bar {
    position: relative;
    height: 36px;
    padding-inline: 14px;
    border-bottom: 1px solid var(--ph-line);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ph-win-dots {
    position: absolute;
    inset-inline-start: 14px;
    display: flex;
    gap: 6px;
  }
  .ph-win-dots span {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: var(--ph-outline);
  }
  .ph-win-title {
    font-size: 12.5px;
    color: var(--ph-muted);
  }
  .ph-win-body {
    padding: 40px 8px 16px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  @media (min-width: 1024px) {
    .ph-win-body {
      min-height: 380px;
      padding: 40px;
    }
  }
  .ph-win-inner {
    width: 100%;
    max-width: 620px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .ph-chat-h2 {
    margin: 0;
    text-align: center;
    font-family: 'Geist', system-ui, sans-serif;
    font-size: 24px;
    line-height: 1.12;
    font-weight: 500;
    letter-spacing: -0.035em;
    color: var(--ph-fg);
  }
  @media (min-width: 1024px) {
    .ph-chat-h2 {
      font-size: 32px;
    }
  }
  .ph-chat-composer-wrap {
    margin-top: 28px;
    width: 100%;
    display: flex;
    justify-content: center;
  }
  @media (min-width: 1024px) {
    .ph-chat-composer-wrap {
      margin-top: 36px;
    }
  }

  /* FlatCard */
  .ph-flat-card {
    background: var(--ph-card);
    border-radius: 8px;
    padding: 20px;
    transition: background-color 150ms ease;
  }
  .ph-flat-card--link {
    text-decoration: none;
    color: inherit;
  }
  .ph-flat-card--link:hover {
    background: var(--ph-surface-hover);
  }

  /* _Sources */
  .ph-sources-caption {
    margin: 0 0 18px;
    text-align: center;
    font-size: 14px;
    line-height: 1.5;
    color: var(--ph-fg);
  }
  .ph-sources-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  @media (min-width: 768px) {
    .ph-sources-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  .ph-source-tile {
    padding: 22px 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-size: 15.5px;
    font-weight: 500;
    color: var(--ph-fg);
  }
  .ph-dot-icon {
    flex-shrink: 0;
    display: block;
  }

  /* SectionTitle */
  .ph-sec-title {
    margin-bottom: 24px;
  }
  .ph-sec-title h2 {
    margin: 0;
    font-family: 'Geist', system-ui, sans-serif;
    font-size: 26px;
    line-height: 1.12;
    font-weight: 500;
    letter-spacing: -0.035em;
    color: var(--ph-fg);
  }
  @media (min-width: 640px) {
    .ph-sec-title h2 {
      font-size: 32px;
    }
  }
  .ph-sec-title p {
    margin: 8px 0 0;
    max-width: 520px;
    font-size: 16px;
    line-height: 1.5;
    color: var(--ph-muted);
  }

  /* _Phone */
  .ph-phone-row {
    display: flex;
    gap: 10px;
    overflow-x: auto;
    padding-bottom: 4px;
    scrollbar-width: none;
  }
  .ph-phone-row::-webkit-scrollbar {
    display: none;
  }
  .ph-phone-card {
    flex: 0 0 270px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  @media (min-width: 1024px) {
    .ph-phone-row {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      overflow-x: visible;
    }
    .ph-phone-card {
      flex: unset;
    }
  }
  .ph-phone-lead {
    padding: 6px 4px 20px;
  }
  .ph-phone-stage {
    height: 380px;
    padding: 24px 20px 0;
    display: flex;
    justify-content: center;
  }

  .ph-faint-note {
    margin: 16px 0 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--ph-faint);
  }
  .ph-faint-note--sm {
    margin-top: 14px;
  }

  /* StoreBadges */
  .ph-store-row {
    margin-top: 20px;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .ph-store-btn {
    height: 52px;
    min-width: 164px;
    padding: 0 16px;
    border-radius: 12px;
    border: 1px solid #131416;
    background: #131416;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font: inherit;
    text-align: start;
    cursor: pointer;
    transition: background-color 150ms ease;
  }
  .ph-store-btn:hover {
    background: #22242a;
  }
  .ph-root.dark .ph-store-btn {
    background: #202024;
    border-color: #333338;
  }
  .ph-root.dark .ph-store-btn:hover {
    background: #2a2a30;
  }
  .ph-store-copy {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }
  .ph-store-lead {
    font-size: 10px;
    color: rgba(255, 255, 255, 0.75);
  }
  .ph-store-lead--caps {
    text-transform: uppercase;
  }
  .ph-store-name {
    margin-top: 2px;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.3px;
    color: #ffffff;
  }

  /* _CodeDesk (FeatureRow flip: true) */
  .ph-feature-row {
    padding: 12px;
    display: flex;
    flex-direction: column-reverse;
    gap: 20px;
  }
  .ph-feature-text {
    padding: 8px 4px 0;
  }
  @media (min-width: 1024px) {
    .ph-feature-row {
      padding: 16px;
      flex-direction: row;
      align-items: center;
      gap: 0;
    }
    .ph-feature-stage {
      flex: 19 1 0;
      min-width: 0;
    }
    .ph-feature-text {
      flex: 10 1 0;
      padding: 0 24px;
    }
  }
  .ph-robot-stage {
    height: 360px;
    padding: 24px 16px 0;
    display: flex;
    justify-content: center;
  }
  @media (min-width: 1024px) {
    .ph-robot-stage {
      height: 520px;
      padding: 48px 16px 0;
    }
  }
  .ph-robot-wrap {
    width: 100%;
    max-width: 480px;
    height: 100%;
  }
  .ph-device--fill {
    height: 100%;
  }

  /* _Next */
  .ph-next-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }
  @media (min-width: 1024px) {
    .ph-next-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .ph-next-card {
    padding: 12px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .ph-next-head {
    padding: 6px 6px 24px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  .ph-next-title {
    margin: 0;
    font-family: 'Geist', system-ui, sans-serif;
    font-size: 16px;
    line-height: 1.4;
    font-weight: 500;
    color: var(--ph-fg);
  }
  .ph-arrow-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 15px;
    line-height: 1.5;
    color: var(--ph-link);
  }
  .ph-icon-stage {
    height: 260px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ph-icon-plate {
    width: 148px;
    height: 148px;
    border-radius: 32px;
    background: var(--ph-bg);
    border: 1px solid var(--ph-outline);
    box-shadow: 0 18px 48px rgba(11, 27, 77, 0.18);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Telebey 5G Robotics CTA buttons */
  .ph-promo-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .ph-promo-btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 12px 20px;
    border-radius: 8px;
    background: var(--ph-blue);
    color: #ffffff;
    font-size: 15px;
    line-height: 1.3;
    font-weight: 500;
    text-decoration: none;
    transition: opacity 150ms ease, transform 150ms ease;
  }
  .ph-promo-btn-primary:hover {
    opacity: 0.92;
    transform: translateY(-1px);
  }
  .ph-root[dir='rtl'] .ph-promo-btn-primary svg {
    transform: scaleX(-1);
  }
  .ph-promo-btn-ghost {
    display: inline-flex;
    align-items: center;
    padding: 12px 18px;
    border-radius: 8px;
    border: 1px solid var(--ph-outline);
    background: var(--ph-bg);
    color: var(--ph-fg);
    font-size: 15px;
    line-height: 1.3;
    font-weight: 500;
    text-decoration: none;
    transition: background-color 150ms ease;
  }
  .ph-promo-btn-ghost:hover {
    background: var(--ph-surface);
  }

  /* _Closing */
  .ph-closing {
    padding-block: 60px;
  }
  @media (min-width: 1024px) {
    .ph-closing {
      padding-block: 120px;
    }
  }
  .ph-closing-inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 28px;
  }
  .ph-closing-btns {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
  }
  .ph-closing-h2 {
    margin: 0;
    text-align: center;
    font-family: 'Geist', system-ui, sans-serif;
    font-size: clamp(36px, 7vw, 72px);
    line-height: 1;
    font-weight: 500;
    letter-spacing: -0.035em;
    color: var(--ph-fg);
  }

  /* Store modal */
  .ph-modal-bg {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(0, 0, 0, 0.54);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .ph-modal-box {
    width: 100%;
    max-width: 420px;
    border-radius: 16px;
    border: 1px solid var(--ph-outline);
    background: var(--ph-bg);
    color: var(--ph-fg);
    padding: 24px;
    box-shadow: 0 24px 48px rgba(0, 0, 0, 0.25);
  }
  .ph-root.dark .ph-modal-box {
    background: var(--ph-card);
  }
  .ph-modal-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .ph-modal-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .ph-modal-title-row h2 {
    margin: 0;
    font-family: 'Geist', system-ui, sans-serif;
    font-size: 18px;
    font-weight: 600;
  }
  .ph-modal-close {
    border: 0;
    background: transparent;
    color: var(--ph-muted);
    width: 32px;
    height: 32px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  .ph-modal-close:hover {
    background: var(--ph-surface);
  }
  .ph-modal-copy {
    margin: 10px 0 20px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--ph-muted);
  }
  .ph-modal-cta {
    display: flex;
    width: 100%;
    height: 44px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--ph-blue);
    color: #ffffff;
    font-size: 14.5px;
    font-weight: 500;
    text-decoration: none;
  }
  .ph-modal-cta:hover {
    opacity: 0.92;
  }
</style>
