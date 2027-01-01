<script lang="ts">
  import { onMount } from 'svelte';
  import { l, lang } from '$lib/i18n';
  import LiveAuthenticatorPhone from './LiveAuthenticatorPhone.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  $: isAr = $lang === 'ar';
  $: storeHref = data.appStoreUrl || '#download';

  let rootEl: HTMLDivElement | null = null;
  let stepsEl: HTMLOListElement | null = null;
  let peekEl: HTMLDivElement | null = null;
  let activeStep = 0;
  let activePeek = 0;
  let activeLightbox: { src: string; title: string; caption: string } | null = null;

  function syncCarouselIndex(el: HTMLElement | null, count: number, setter: (i: number) => void) {
    if (!el || count <= 1) return;
    const firstChild = el.firstElementChild as HTMLElement | null;
    const stepWidth = firstChild ? firstChild.offsetWidth + 14 : el.clientWidth * 0.82;
    if (stepWidth <= 0) return;
    const idx = Math.round(Math.abs(el.scrollLeft) / stepWidth);
    setter(Math.max(0, Math.min(count - 1, idx)));
  }

  function scrollCarouselTo(el: HTMLElement | null, index: number, setter: (i: number) => void) {
    if (!el) return;
    const child = el.children[index] as HTMLElement | undefined;
    if (!child) return;
    child.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
    setter(index);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && activeLightbox) {
      activeLightbox = null;
    }
  }

  onMount(() => {
    if (!rootEl) return;
    const nodes = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!nodes.length) return;
    if (typeof IntersectionObserver === 'undefined') {
      nodes.forEach((el) => el.setAttribute('data-reveal', 'visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-reveal', 'visible');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    nodes.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });

  $: steps = isAr
    ? [
        { n: '1', title: 'امسح الرمز', text: 'وجّه هاتف آيفون نحو رمز Dot Code الدائري على الشاشة، أو اضغط تسجيل الدخول عبر AUTHENTIC.' },
        { n: '2', title: 'تحقّق بوضوح', text: 'طابق الرمز القصير والجهاز ومبلغ الدفع قبل تنفيذ أي إجراء.' },
        { n: '3', title: 'وافق بـ Face ID', text: 'تأكيد فوري ببصمة الوجه، بلا كلمات مرور وبلا رسائل SMS.' }
      ]
    : [
        { n: '1', title: 'Scan', text: 'Point your iPhone at the round Dot Code on screen, or tap Log in with AUTHENTIC.' },
        { n: '2', title: 'Check', text: 'Match the short code, device, and payment amount before anything moves.' },
        { n: '3', title: 'Approve', text: 'Confirm with Face ID. No passwords to remember, no SMS codes to wait for.' }
      ];

  $: features = isAr
    ? [
        {
          src: '/authic/authentic/screen-03-approve.png',
          kicker: 'موافقات Face ID',
          title: 'وافق على الدخول والمدفوعات بثقة تامة.',
          text: 'شاهد بدقة من يطلب الدخول ومن أي جهاز وبأي مبلغ قبل التأكيد. كل موافقة موقّعة تشفيرياً داخل شريحة Secure Enclave في هاتفك.',
          points: ['مطابقة الرمز القصير على الشاشتين', 'عرض واضح للمبلغ والمستلم قبل الدفع', 'حماية تلقائية على الأجهزة الجديدة'],
          reverse: false
        },
        {
          src: '/authic/authentic/screen-06-identity.png',
          kicker: 'توثيق الهوية',
          title: 'أثبت هويتك، واحتفظ بخصوصية وثائقك.',
          text: 'امسح جواز السفر أو الهوية الإماراتية أو الأوروبية خلال دقيقتين. تُقرأ البيانات محلياً على هاتفك فقط، ولا تُحفظ أو تُرفع صور الوثائق أبداً.',
          points: ['جواز السفر والهوية الإماراتية والأوروبية', 'قراءة محلية بالكامل على جهازك', 'لا يُعتمد التوثيق إلا بعد اجتياز كل الفحوصات'],
          reverse: true
        },
        {
          src: '/authic/authentic/screen-05-devices.png',
          kicker: 'الأجهزة الموثوقة',
          title: 'كل جهاز تحت سيطرتك الكاملة.',
          text: 'شاهد جميع أجهزة آيفون وآيباد المرتبطة بحسابك في نظرة واحدة هادئة. فقدت جهازاً؟ ألغِ وصوله بلمسة واحدة ليتوقف فوراً.',
          points: ['إلغاء فوري لصلاحية أي جهاز مفقود', 'رموز التحقق تبقى على هاتفك فقط دون مزامنة سحابية', 'مسح تلقائي للرموز المنسوخة بعد 60 ثانية'],
          reverse: false
        }
      ]
    : [
        {
          src: '/authic/authentic/screen-03-approve.png',
          kicker: 'Face ID approvals',
          title: 'Approve logins and payments with confidence.',
          text: 'See exactly who is asking, from which device, and for what amount before you confirm. Every approval is signed inside your iPhone’s Secure Enclave.',
          points: [
            'Match the short code on both screens',
            'Clear amount and recipient before every payment',
            'Built in safety guard on newly paired devices'
          ],
          reverse: false
        },
        {
          src: '/authic/authentic/screen-06-identity.png',
          kicker: 'Private identity',
          title: 'Verify who you are. Keep your documents private.',
          text: 'Scan your passport, UAE Emirates ID, or European ID card in about two minutes. Everything is read on your iPhone, and photos of your ID are never stored or uploaded.',
          points: [
            'Passport, UAE Emirates ID and European ID',
            'Read locally on your iPhone, never uploaded',
            'Nothing marked verified until every check passes'
          ],
          reverse: true
        },
        {
          src: '/authic/authentic/screen-05-devices.png',
          kicker: 'Trusted devices',
          title: 'Every device, under your control.',
          text: 'See every iPhone and iPad connected to your account in one calm overview. Misplaced a phone? Revoke its access in one tap so it stops working immediately.',
          points: [
            'One tap access revocation for lost devices',
            'Two step codes stay in your device Keychain only',
            'Copied codes clear from clipboard after 60 seconds'
          ],
          reverse: false
        }
      ];

  $: gallery = isAr
    ? [
        {
          src: '/authic/authentic/screen-01-home.png',
          title: 'أمانك في لمحة',
          caption: 'الإجراءات السريعة وحالة التوثيق والحسابات المتصلة والنشاط الأخير في شاشة واحدة.'
        },
        {
          src: '/authic/authentic/screen-02-codes.png',
          title: 'رموز التحقق الثنائي',
          caption: 'رموز فورية من 6 إلى 8 أرقام لجميع حساباتك محفوظة على جهازك فقط.'
        },
        {
          src: '/authic/authentic/screen-04-scan.png',
          title: 'ماسح واحد لكل شيء',
          caption: 'يتعرّف تلقائياً على رموز إضافة الحسابات ورموز تسجيل الدخول.'
        }
      ]
    : [
        {
          src: '/authic/authentic/screen-01-home.png',
          title: 'Your security, at a glance',
          caption: 'Quick actions, verification status, connected accounts and recent activity in one calm view.'
        },
        {
          src: '/authic/authentic/screen-02-codes.png',
          title: 'Two step codes',
          caption: 'Live 6 to 8 digit codes for GitHub, Google, Slack and more kept on your iPhone.'
        },
        {
          src: '/authic/authentic/screen-04-scan.png',
          title: 'One scanner for everything',
          caption: 'Automatically recognizes both account setup codes and sign in approvals.'
        }
      ];
</script>

<svelte:window on:keydown={handleKeydown} />

<svelte:head>
  <title>AUTHENTIC — Telebey</title>
  <meta
    name="description"
    content={isAr
      ? 'نظرة واحدة، وأنت بالداخل. AUTHENTIC هو تطبيق المصادقة الهادئ لآيفون لموافقات Face ID ورموز التحقق الثنائي وتوثيق الهوية بخصوصية تامة.'
      : 'One look. You’re in. AUTHENTIC is the calm iOS authenticator for Face ID approvals, device only two step codes, and private ID verification.'}
  />
  <link rel="preload" href="/authic/fonts/PlusJakartaSans-SemiBold.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<div class="authic-root" bind:this={rootEl} dir={isAr ? 'rtl' : 'ltr'}>
  <div class="frame">
    <!-- Calm Split Hero -->
    <section class="hero">
      <div class="hero-text">
        <div class="brand-lockup" dir="ltr">
          <img src="/authic/authentic/app-icon.svg" alt="" class="brand-icon" width="30" height="30" />
          <img src="/authic/authentic/wordmark.svg" alt="AUTHENTIC" class="wordmark" width="180" height="22" />
        </div>

        <h1>{isAr ? 'نظرة واحدة، وأنت بالداخل.' : 'One look. You’re in.'}</h1>
        <p class="lead">
          {isAr
            ? 'وافق على تسجيل الدخول والمدفوعات ببصمة الوجه Face ID، واحتفظ برموز التحقق بأمان على جهاز آيفون فقط، ووثّق هويتك خلال دقيقتين.'
            : 'Approve logins and payments with Face ID, keep your two step codes safely on your iPhone, and verify your identity in minutes.'}
        </p>

        <div class="store-badges" aria-label="Download AUTHENTIC" id="download">
          <a href={storeHref} class="store-badge" dir="ltr" aria-label="Download on the App Store">
            <svg class="store-icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
            </svg>
            <span class="store-text">
              <small>Download on the</small>
              <strong>App Store</strong>
            </span>
          </a>

          <a href={storeHref} class="store-badge" dir="ltr" aria-label="Get it on Google Play">
            <svg class="store-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path fill="#4285F4" d="M3.6 2.4c-.3.3-.5.8-.5 1.4v16.4c0 .6.2 1.1.5 1.4l.1.1 9.2-9.2v-.2L3.7 2.3l-.1.1Z" />
              <path fill="#34A853" d="m16 15.6-3.1-3.1v-.2L16 9.2l.1.1 3.6 2.1c1 .6 1 1.5 0 2.1l-3.6 2.1-.1 0Z" />
              <path fill="#FBBC05" d="m16.1 15.5-3.2-3.2-9.3 9.3c.3.4.9.4 1.6 0l10.9-6.1Z" />
              <path fill="#EA4335" d="M16.1 9.3 5.2 3.2c-.7-.4-1.3-.3-1.6 0l9.3 9.3 3.2-3.2Z" />
            </svg>
            <span class="store-text">
              <small>GET IT ON</small>
              <strong>Google Play</strong>
            </span>
          </a>
        </div>
      </div>

      <div class="hero-art" aria-hidden="true">
        <div class="grid-lines">
          <span class="gl gl-1"></span>
          <span class="gl gl-2"></span>
          <span class="gl gl-3"></span>
          <span class="gl gl-4"></span>
          <span class="gl gl-5"></span>
          <span class="gl gl-6"></span>
        </div>
        <div class="phone">
          <LiveAuthenticatorPhone />
        </div>
      </div>
    </section>

    <!-- Simple 3-Step Story -->
    <section id="how" class="steps-band" aria-labelledby="how-heading" data-reveal="hidden">
      <div class="steps-head">
        <p class="kicker">{isAr ? 'كيف يعمل' : 'How it works'}</p>
        <h2 id="how-heading">
          {isAr ? 'دخول وموافقة بلا كلمات مرور.' : 'Sign in without passwords.'}
        </h2>
      </div>

      <ol
        bind:this={stepsEl}
        class="steps-grid"
        on:scroll={() => syncCarouselIndex(stepsEl, steps.length, (i) => (activeStep = i))}
      >
        {#each steps as step, idx (step.n)}
          <li style="--stagger: {idx * 90}ms">
            <span class="step-num">{step.n}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>
        {/each}
      </ol>

      <div class="mobile-scroll-controls" aria-label={isAr ? 'التنقل بين الخطوات' : 'Step navigation'}>
        <button
          type="button"
          class="scroll-arrow"
          disabled={activeStep === 0}
          on:click={() => scrollCarouselTo(stepsEl, Math.max(0, activeStep - 1), (i) => (activeStep = i))}
          aria-label={isAr ? 'الخطوة السابقة' : 'Previous step'}
        >
          {isAr ? '→' : '←'}
        </button>
        <div class="scroll-dots" role="tablist">
          {#each steps as step, i (step.n)}
            <button
              type="button"
              role="tab"
              aria-selected={activeStep === i}
              aria-label="{isAr ? 'الخطوة' : 'Step'} {step.n}"
              class="scroll-dot"
              class:active={activeStep === i}
              on:click={() => scrollCarouselTo(stepsEl, i, (idx) => (activeStep = idx))}
            ></button>
          {/each}
        </div>
        <button
          type="button"
          class="scroll-arrow"
          disabled={activeStep === steps.length - 1}
          on:click={() => scrollCarouselTo(stepsEl, Math.min(steps.length - 1, activeStep + 1), (i) => (activeStep = i))}
          aria-label={isAr ? 'الخطوة التالية' : 'Next step'}
        >
          {isAr ? '←' : '→'}
        </button>
      </div>
    </section>

    <!-- AUTHENTIC Dot Code v3 Showcase -->
    <section class="feature" data-reveal="hidden">
      <div class="dotcode-art">
        <img
          src="/authic/authentic/dot-code.gif"
          alt="The AUTHENTIC Dot Code: rings of blue pixels, two bullseyes, two squares, and the AUTHENTIC mark"
          width="320"
          height="320"
          loading="lazy"
        />
      </div>
      <div class="text">
        <p class="kicker">AUTHENTIC Dot Code</p>
        <h2>
          {isAr ? 'رمز دائري لا يقرأه إلا AUTHENTIC.' : 'A round sign in code only AUTHENTIC can read.'}
        </h2>
        <p class="body">
          {isAr
            ? 'تستبدل صفحات تسجيل الدخول عبر AUTHENTIC رمز QR التقليدي برمز Dot Code الدائري: حلقات من النقاط الزرقاء مع تصحيح أخطاء أقوى وقراءة فورية من أي زاوية.'
            : 'Log in with AUTHENTIC pages show the AUTHENTIC Dot Code instead of a square QR code: concentric blue rings with stronger error correction that scan straight, rotated, or tilted.'}
        </p>
        <ul class="checks">
          <li>
            {isAr
              ? 'يقرأه تطبيق AUTHENTIC فقط، بلا روابط عشوائية في الكاميرا'
              : 'Read only by the AUTHENTIC app, never generic camera redirects'}
          </li>
          <li>
            {isAr
              ? 'تصحيح أخطاء قوي للقراءة من أي زاوية أو ميل'
              : 'Strong Reed Solomon error correction at any angle'}
          </li>
          <li>
            {isAr
              ? 'يحمل نفس تحدي تسجيل الدخول لمرة واحدة لمدة دقيقتين'
              : 'Carries the same 2 minute one time sign in challenge'}
          </li>
        </ul>
      </div>
    </section>

    <!-- 3 Calm Alternating Feature Showcases -->
    {#each features as feat (feat.src)}
      <section class="feature" class:reverse={feat.reverse} data-reveal="hidden">
        <button
          type="button"
          class="art"
          on:click={() => (activeLightbox = { src: feat.src, title: feat.title, caption: feat.text })}
          aria-label="Inspect {feat.title}"
        >
          <div class="feat-phone">
            <img class="app-screen" src={feat.src} alt="" width="786" height="1600" loading="lazy" decoding="async" />
          </div>
        </button>

        <div class="text">
          <p class="kicker">{feat.kicker}</p>
          <h2>{feat.title}</h2>
          <p class="body">{feat.text}</p>
          <ul class="checks">
            {#each feat.points as point (point)}
              <li>{point}</li>
            {/each}
          </ul>
        </div>
      </section>
    {/each}

    <!-- Compact 3-Screen Overview Row -->
    <section class="peek-section" aria-labelledby="peek-heading" data-reveal="hidden">
      <div class="peek-head">
        <h2 id="peek-heading">
          {isAr ? 'هادئ، واضح، ومصمم لآيفون.' : 'Calm, clear, and built for iPhone.'}
        </h2>
        <p>
          {isAr ? 'كل أدوات الأمان اليومية في تطبيق واحد بسيط.' : 'All your everyday security tools in one quiet app.'}
        </p>
      </div>

      <div
        bind:this={peekEl}
        class="peek-grid"
        on:scroll={() => syncCarouselIndex(peekEl, gallery.length, (i) => (activePeek = i))}
      >
        {#each gallery as item, idx (item.src)}
          <article class="peek-card" style="--stagger: {idx * 100}ms">
            <button
              type="button"
              class="peek-shot"
              on:click={() => (activeLightbox = { src: item.src, title: item.title, caption: item.caption })}
              aria-label="Enlarge {item.title}"
            >
              <div class="peek-phone">
                <img class="app-screen" src={item.src} alt={item.title} width="786" height="1600" loading="lazy" decoding="async" />
              </div>
            </button>
            <h3>{item.title}</h3>
            <p>{item.caption}</p>
          </article>
        {/each}
      </div>

      <div class="mobile-scroll-controls" aria-label={isAr ? 'التنقل بين الشاشات' : 'Screen navigation'}>
        <button
          type="button"
          class="scroll-arrow"
          disabled={activePeek === 0}
          on:click={() => scrollCarouselTo(peekEl, Math.max(0, activePeek - 1), (i) => (activePeek = i))}
          aria-label={isAr ? 'الشاشة السابقة' : 'Previous screen'}
        >
          {isAr ? '→' : '←'}
        </button>
        <div class="scroll-dots" role="tablist">
          {#each gallery as item, i (item.src)}
            <button
              type="button"
              role="tab"
              aria-selected={activePeek === i}
              aria-label={item.title}
              class="scroll-dot"
              class:active={activePeek === i}
              on:click={() => scrollCarouselTo(peekEl, i, (idx) => (activePeek = idx))}
            ></button>
          {/each}
        </div>
        <button
          type="button"
          class="scroll-arrow"
          disabled={activePeek === gallery.length - 1}
          on:click={() => scrollCarouselTo(peekEl, Math.min(gallery.length - 1, activePeek + 1), (i) => (activePeek = i))}
          aria-label={isAr ? 'الشاشة التالية' : 'Next screen'}
        >
          {isAr ? '←' : '→'}
        </button>
      </div>
    </section>

    <!-- Minimalist Closing CTA -->
    <section class="cta" data-reveal="hidden">
      <h2>
        {isAr ? 'أمان هادئ لكل حساباتك.' : 'Calm security for every account.'}
      </h2>
      <p>
        {isAr
          ? 'مصمم لتسجيل الدخول عبر AUTHENTIC ولكل حساب يهمّك، ومصمم لآيفون.'
          : 'Built for AUTHENTIC sign in and every account you care about, designed for iPhone.'}
      </p>
      <div class="actions">
        <a href={storeHref} class="store-badge" dir="ltr" aria-label="Download on the App Store">
          <svg class="store-icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
          </svg>
          <span class="store-text">
            <small>Download on the</small>
            <strong>App Store</strong>
          </span>
        </a>
        <a href={$l('/login')} class="btn btn--secondary btn--big">
          {isAr ? 'تسجيل الدخول بـ AUTHENTIC' : 'Sign in with AUTHENTIC'}
        </a>
        <a href={$l('/help')} class="btn btn--secondary btn--big">
          {isAr ? 'مركز المساعدة' : 'Visit Help'}
        </a>
      </div>
    </section>
  </div>

  <!-- Lightbox -->
  {#if activeLightbox}
    <div class="lightbox" role="dialog" aria-modal="true" aria-label={activeLightbox.title}>
      <button
        type="button"
        class="lightbox-backdrop"
        aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'}
        on:click={() => (activeLightbox = null)}
      ></button>
      <div class="lightbox-inner" role="document">
        <button
          type="button"
          class="lightbox-close"
          on:click={() => (activeLightbox = null)}
          aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'}
        >
          ✕
        </button>
        <img src={activeLightbox.src} alt={activeLightbox.title} />
        <div class="lightbox-caption">
          <strong>{activeLightbox.title}</strong>
          <p>{activeLightbox.caption}</p>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  @font-face {
    font-family: 'Plus Jakarta Sans';
    src: url('/authic/fonts/PlusJakartaSans-SemiBold.woff2') format('woff2');
    font-weight: 600;
    font-display: swap;
  }

  @font-face {
    font-family: 'Plus Jakarta Sans';
    src: url('/authic/fonts/PlusJakartaSans-ExtraBold.woff2') format('woff2');
    font-weight: 800;
    font-display: swap;
  }

  .authic-root {
    --ad-navy: #121417;
    --ad-ink: var(--ad-navy);
    --ad-text: #1d2026;
    --ad-muted: #6b7079;
    --ad-fill: #f4f4f6;
    --ad-fill-hover: #ebebef;
    --ad-band: #ffffff;
    --ad-bg: #ffffff;
    --ad-surface: #ffffff;
    --ad-border: #e6e7ea;
    --ad-border-strong: #c9ccd2;
    --ad-line: #ebecef;
    --ad-card-line: #eeeef1;
    --ad-palm: #4d74a4;
    --ad-heading-font: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
    --font-sans: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;

    --radius-sm: 6px;
    --radius-md: 10px;
    --radius-lg: 14px;
    --radius-xl: 18px;

    --container-max: 1120px;
    --gutter: 2rem;

    background: #ffffff;
    color: var(--ad-text);
    font-family: var(--font-sans);
    font-size: 1rem;
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
  }

  .authic-root h1,
  .authic-root h2,
  .authic-root h3 {
    font-family: var(--ad-heading-font);
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--ad-ink);
    line-height: 1.2;
  }

  .authic-root img,
  .authic-root svg {
    -webkit-user-drag: none;
    pointer-events: none;
  }

  .kicker {
    margin: 0 0 0.375rem;
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ad-muted);
  }

  /* ---------- Buttons ---------- */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    min-height: 2.875rem;
    padding: 0.75rem 1.375rem;
    border: none;
    border-radius: 12px;
    background: var(--ad-ink);
    color: #ffffff;
    font-family: var(--ad-heading-font);
    font-size: 1rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition:
      transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
      background-color 180ms ease,
      box-shadow 220ms ease;
  }

  .btn:hover:not(:disabled) {
    background: #2a2e35;
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(18, 20, 23, 0.14);
  }

  .btn:active:not(:disabled) {
    transform: translateY(0) scale(0.98);
  }

  .btn--secondary {
    background: var(--ad-fill);
    color: var(--ad-ink);
  }

  .btn--secondary:hover:not(:disabled) {
    background: var(--ad-fill-hover);
  }

  .btn--big {
    min-height: 3.25rem;
    padding: 0.875rem 1.75rem;
    font-size: 1.0625rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.75rem;
  }

  .mobile-scroll-controls {
    display: none;
  }

  /* ---------- Page Frame & Authentic Page ---------- */
  .frame {
    max-width: calc(var(--container-max) + 2px);
    margin: 0 auto;
    border-inline: 1px solid var(--ad-line);
    background: #ffffff;
  }

  .checks {
    display: grid;
    gap: 0.625rem;
    margin: 1.75rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.9375rem;
  }

  .checks li {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    color: var(--ad-ink);
  }

  .checks li::before {
    content: '';
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 50%;
    background: var(--ad-ink) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E") center / 0.75rem no-repeat;
  }

  .app-screen {
    display: block;
    width: 100%;
    height: auto;
    filter: drop-shadow(0 0 0.5px rgba(16, 24, 40, 0.45));
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    gap: 2.5rem;
    min-height: 33rem;
    padding: 0 var(--gutter);
    background: var(--ad-band);
    border-bottom: 1px solid var(--ad-line);
    overflow: hidden;
  }

  .hero-text {
    padding-block: 3.5rem;
  }

  .brand-lockup {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    margin-bottom: 1.75rem;
  }

  .brand-icon {
    width: 30px;
    height: 30px;
    display: block;
    flex-shrink: 0;
  }

  .wordmark {
    height: 1.35rem;
    width: auto;
    display: block;
  }

  .hero h1 {
    margin: 0;
    font-size: clamp(2.5rem, 4.8vw, 3.6rem);
    line-height: 1.03;
    letter-spacing: -0.035em;
    animation: authicRiseIn 680ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .lead {
    margin: 1.25rem 0 0;
    max-width: 28rem;
    font-size: 1.0625rem;
    line-height: 1.55;
    color: var(--ad-muted);
    animation: authicRiseIn 680ms cubic-bezier(0.22, 1, 0.36, 1) 110ms both;
  }

  /* ---------- StoreBadges ---------- */
  .store-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 2rem;
    animation: authicRiseIn 680ms cubic-bezier(0.22, 1, 0.36, 1) 210ms both;
  }

  .store-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.55rem 1.1rem;
    min-height: 3.25rem;
    border-radius: 10px;
    background: #0b0d10;
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.14);
    text-decoration: none;
    transition:
      transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
      background-color 180ms ease,
      box-shadow 220ms ease;
  }

  .store-badge:hover {
    background: #1b1f25;
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(18, 20, 23, 0.14);
  }

  .store-badge:active {
    transform: translateY(0) scale(0.98);
  }

  .store-icon {
    flex: none;
    display: block;
  }

  .store-text {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
    text-align: left;
  }

  .store-text small {
    font-size: 0.62rem;
    font-weight: 500;
    letter-spacing: 0.02em;
    opacity: 0.85;
  }

  .store-text strong {
    font-family: var(--ad-heading-font);
    font-size: 1.05rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    margin-top: 0.1rem;
  }

  .hero-art {
    position: relative;
    align-self: stretch;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding-top: 3.5rem;
  }

  .grid-lines {
    position: absolute;
    inset: 2.5rem -2rem 0;
  }

  .gl {
    position: absolute;
    border: 1px dashed #d9dade;
    border-radius: 2px;
  }

  .gl-1 { left: 0; top: 0; width: 34%; height: 34%; animation: authicGridBreathe 7.2s ease-in-out 0s infinite; }
  .gl-2 { left: 14%; top: 18%; width: 30%; height: 40%; border-radius: 50%; animation: authicGridBreathe 8.4s ease-in-out 0.8s infinite; }
  .gl-3 { right: 0; top: 6%; width: 28%; height: 30%; animation: authicGridBreathe 6.8s ease-in-out 1.4s infinite; }
  .gl-4 { left: 4%; top: 52%; width: 40%; height: 30%; animation: authicGridBreathe 9.0s ease-in-out 0.4s infinite; }
  .gl-5 { right: 6%; top: 44%; width: 26%; height: 40%; animation: authicGridBreathe 7.6s ease-in-out 1.9s infinite; }
  .gl-6 { right: 18%; top: 22%; width: 22%; height: 22%; border-radius: 50%; animation: authicGridBreathe 8.2s ease-in-out 1.1s infinite; }

  .phone {
    position: relative;
    width: 18.5rem;
    height: 30rem;
    padding: 0 0.5rem;
    overflow: hidden;
    margin-bottom: -1px;
    animation:
      authicPhoneEnter 850ms cubic-bezier(0.22, 1, 0.36, 1) 140ms both,
      authicFloat 6s ease-in-out 1.1s infinite;
  }

  /* ---------- 3-Step Story ---------- */
  .steps-band {
    padding: 4.5rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
    scroll-margin-top: 5rem;
  }

  .steps-head {
    margin-bottom: 2.5rem;
  }

  .steps-head h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    letter-spacing: -0.03em;
    line-height: 1.08;
  }

  .steps-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step-num {
    display: inline-grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    background: var(--ad-ink);
    color: #ffffff;
    font-family: var(--ad-heading-font);
    font-size: 0.875rem;
    font-weight: 700;
    margin-bottom: 1rem;
    transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), background-color 260ms ease;
  }

  .steps-grid > li:hover .step-num {
    transform: scale(1.1);
    background: #1f9e62;
  }

  .steps-grid h3 {
    margin: 0 0 0.5rem;
    font-size: 1.1875rem;
    letter-spacing: -0.015em;
  }

  .steps-grid p {
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.6;
    color: var(--ad-muted);
    max-width: 22rem;
  }

  /* ---------- Alternating Feature Showcases ---------- */
  .feature {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4.5rem;
    align-items: center;
    padding: 4.75rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .feature.reverse .art {
    order: 2;
  }

  .art {
    display: flex;
    justify-content: center;
    align-items: flex-start;
    width: 100%;
    height: 28rem;
    padding: 2.5rem 2rem 0;
    border-radius: var(--radius-xl);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
    cursor: zoom-in;
    transition: border-color 160ms ease;
  }

  .art:hover {
    border-color: var(--ad-border-strong);
  }

  .feat-phone {
    width: 17rem;
    max-width: 100%;
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .art:hover .feat-phone {
    transform: translateY(-8px) scale(1.025);
  }

  .dotcode-art {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 2.5rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    box-shadow: none;
    transition: border-color 180ms ease;
  }

  .dotcode-art:hover {
    border-color: var(--ad-border-strong);
  }

  .dotcode-art img {
    width: min(17.5rem, 100%);
    height: auto;
    display: block;
    border-radius: 1rem;
  }

  .text h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .body {
    margin: 1.125rem 0 0;
    max-width: 30rem;
    font-size: 1.0625rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  /* ---------- Compact 3-Screen Row ---------- */
  .peek-section {
    padding: 4.75rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .peek-head {
    max-width: 34rem;
    margin-bottom: 2.5rem;
  }

  .peek-head h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .peek-head p {
    margin: 0.65rem 0 0;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .peek-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2rem 1.5rem;
  }

  .peek-shot {
    width: 100%;
    height: 23rem;
    padding: 1.75rem 1.75rem 0;
    border-radius: var(--radius-lg);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    cursor: zoom-in;
    transition: border-color 160ms ease, transform 160ms ease;
  }

  .peek-shot:hover {
    border-color: var(--ad-border-strong);
    transform: translateY(-2px);
  }

  .peek-phone {
    width: 100%;
    max-width: 15.5rem;
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .peek-shot:hover .peek-phone {
    transform: translateY(-8px) scale(1.025);
  }

  .peek-card h3 {
    margin: 1.125rem 0 0.35rem;
    font-size: 1.0625rem;
  }

  .peek-card p {
    margin: 0;
    font-size: 0.9375rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  /* ---------- Closing CTA ---------- */
  .cta {
    padding: 5rem var(--gutter);
    text-align: center;
  }

  .cta h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    letter-spacing: -0.03em;
  }

  .cta p {
    margin: 0.75rem auto 0;
    max-width: 30rem;
    color: var(--ad-muted);
    font-size: 1.0625rem;
  }

  .cta .actions {
    justify-content: center;
    align-items: center;
    margin-top: 2rem;
  }

  /* ---------- Lightbox ---------- */
  .lightbox {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    animation: authicFadeIn 200ms ease both;
  }

  .lightbox-backdrop {
    position: absolute;
    inset: 0;
    border: 0;
    padding: 0;
    background: rgba(12, 16, 24, 0.8);
    cursor: pointer;
  }

  .lightbox-inner {
    position: relative;
    z-index: 1;
    max-width: 24rem;
    width: 100%;
    background: #ffffff;
    border-radius: 22px;
    overflow: hidden;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
    animation: authicPopIn 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .lightbox-inner img {
    display: block;
    width: 100%;
    max-height: 74vh;
    object-fit: contain;
    background: #f5f7fa;
  }

  .lightbox-close {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 50%;
    background: rgba(18, 20, 23, 0.8);
    color: #ffffff;
    font-size: 0.9rem;
    cursor: pointer;
    display: grid;
    place-items: center;
  }

  .lightbox-caption {
    padding: 1rem 1.25rem;
  }

  .lightbox-caption strong {
    display: block;
    font-size: 0.95rem;
    color: var(--ad-ink);
  }

  .lightbox-caption p {
    margin: 0.25rem 0 0;
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  /* ---------- Scroll-triggered reveals ---------- */
  .authic-root :global([data-reveal='hidden']) {
    opacity: 0;
    transform: translateY(28px);
    transition:
      opacity 700ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 700ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .authic-root :global([data-reveal='visible']) {
    opacity: 1;
    transform: translateY(0);
    transition:
      opacity 700ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 700ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .authic-root :global([data-reveal='hidden'] .steps-grid > li),
  .authic-root :global([data-reveal='hidden'] .peek-card) {
    opacity: 0;
    transform: translateY(22px);
  }

  .authic-root :global([data-reveal='visible'] .steps-grid > li),
  .authic-root :global([data-reveal='visible'] .peek-card) {
    opacity: 1;
    transform: translateY(0);
    transition:
      opacity 620ms cubic-bezier(0.22, 1, 0.36, 1) var(--stagger, 0ms),
      transform 620ms cubic-bezier(0.22, 1, 0.36, 1) var(--stagger, 0ms);
  }

  /* ---------- Animations ---------- */
  @keyframes authicRiseIn {
    from {
      opacity: 0;
      transform: translateY(22px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes authicPhoneEnter {
    from {
      opacity: 0;
      transform: translateY(42px) scale(0.97);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes authicFloat {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-8px);
    }
  }

  @keyframes authicGridBreathe {
    0%,
    100% {
      opacity: 0.55;
      transform: translate3d(0, 0, 0);
    }
    50% {
      opacity: 1;
      transform: translate3d(0, -6px, 0);
    }
  }

  @keyframes authicPopIn {
    from {
      opacity: 0;
      transform: scale(0.86) translateY(8px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  @keyframes authicFadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  /* ---------- Responsive ---------- */
  @media (max-width: 900px) {
    .hero,
    .feature {
      grid-template-columns: 1fr;
      gap: 2.25rem;
    }

    .hero {
      min-height: 0;
      padding-top: 2rem;
    }

    .hero-text {
      padding-block: 1rem 0;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .brand-lockup {
      justify-content: center;
    }

    .lead {
      margin-inline: auto;
    }

    .store-badges {
      justify-content: center;
    }

    .hero-art {
      padding-top: 2rem;
    }

    .phone {
      width: 16rem;
      height: 25rem;
    }

    .feature.reverse .art {
      order: 0;
    }

    .art {
      height: 23rem;
      padding-top: 2rem;
    }

    .feat-phone {
      width: 14.5rem;
    }

    .steps-grid,
    .peek-grid {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      gap: 0.875rem;
      padding-bottom: 0.25rem;
    }

    .steps-grid::-webkit-scrollbar,
    .peek-grid::-webkit-scrollbar {
      display: none;
    }

    .steps-grid > li {
      flex: 0 0 82%;
      scroll-snap-align: start;
      padding: 1.35rem;
      border-radius: var(--radius-lg);
      background: var(--ad-fill);
      border: 1px solid var(--ad-card-line);
    }

    .peek-card {
      flex: 0 0 82%;
      scroll-snap-align: start;
    }

    .mobile-scroll-controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      margin-top: 1.125rem;
    }

    .scroll-arrow {
      width: 2rem;
      height: 2rem;
      border-radius: 50%;
      border: 1px solid var(--ad-border);
      background: #ffffff;
      color: var(--ad-ink);
      font-size: 0.9rem;
      cursor: pointer;
      display: grid;
      place-items: center;
    }

    .scroll-arrow:disabled {
      opacity: 0.35;
      cursor: default;
    }

    .scroll-dots {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .scroll-dot {
      width: 0.45rem;
      height: 0.45rem;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: var(--ad-border-strong);
      cursor: pointer;
      transition: width 160ms ease, background 160ms ease;
    }

    .scroll-dot.active {
      width: 1.25rem;
      background: var(--ad-ink);
    }
  }

  @media (max-width: 640px) {
    .authic-root {
      --gutter: 1.25rem;
    }

    .frame {
      border-inline: 0;
    }

    .steps-band,
    .feature,
    .peek-section,
    .cta {
      padding: 3.25rem var(--gutter);
    }

    .actions .btn {
      width: 100%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .authic-root *,
    .authic-root *::before,
    .authic-root *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }

    .authic-root :global([data-reveal='hidden']) {
      opacity: 1;
      transform: none;
    }

    .authic-root :global([data-reveal='hidden'] .steps-grid > li),
    .authic-root :global([data-reveal='hidden'] .peek-card) {
      opacity: 1;
      transform: none;
    }
  }
</style>
