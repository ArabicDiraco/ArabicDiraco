<script lang="ts">
  const legalDocs = [
    { title: 'Privacy Policy', description: 'How we collect, use, and protect your personal data and telecom records.', href: '/privacy' },
    { title: 'Terms of Use', description: 'The rules and conditions governing your use of Telebey services and platform.', href: '/terms' },
    { title: 'Cookies Policy', description: 'How Telebey uses essential, analytics, and preference cookies.', href: '/cookies' },
    { title: 'Open Source Licenses', description: 'Third-party software licenses and open-source attributions used in the platform.', href: '/license' }
  ];

  const policies = [
    { title: 'Acceptable Use Policy', body: "Users may not use Telebey's network or platform for illegal activities, spam, fraud, or abuse. Violations may result in immediate account suspension and referral to law enforcement." },
    { title: 'Fair Use Policy', body: 'Data plans are subject to fair-use guidelines. Excessive use that degrades network quality for other users may result in temporary speed reduction during peak hours.' },
    { title: 'Cookie Policy', body: 'We use essential cookies for session management and optional analytics cookies to improve our services. You can manage cookie preferences in your account settings.' },
    { title: 'DMCA Policy', body: 'Telebey respects intellectual property rights. To submit a copyright infringement notice, contact dmca@telebey.com with the required information under the DMCA.' },
    { title: 'Refund & Cancellation Policy', body: 'Unused plan data is non-refundable once activated. Cancellations take effect at the end of the billing period. Hardware returns are accepted within 30 days of purchase in original condition.' },
    { title: 'Regulatory Compliance', body: 'Telebey complies with FCC regulations, GSMA standards, CPNI rules, CALEA requirements, and applicable telecom regulations.' }
  ];
</script>

<svelte:head><title>Legal Center | Telebey</title></svelte:head>

<section class="lg-hero">
  <div class="tb-container lg-in">
    <span class="kicker">Company</span>
    <h1>Legal Center</h1>
    <p>Everything you need to understand your rights, our obligations, and how we operate as a licensed MVNO carrier under applicable telecommunications law.</p>
  </div>
</section>

<div class="tb-container lg-in lg-body">
  <h2>Core Documents</h2>
  <div class="doc-grid">
    {#each legalDocs as doc}
      <a href={doc.href} class="ad-card doc-card">
        <h3>{doc.title}</h3>
        <p>{doc.description}</p>
        <span class="more">Read more →</span>
      </a>
    {/each}
  </div>

  <h2>Policy Quick Reference</h2>
  <div class="pol-list">
    {#each policies as p}
      <article class="ad-card pol-card">
        <h3>{p.title}</h3>
        <p>{p.body}</p>
      </article>
    {/each}
  </div>
</div>

<style>
  .lg-hero { background: var(--ad-ink); color: #ffffff; padding: 3.5rem 0; }
  .lg-in { max-width: 920px; }
  .kicker { display: block; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(255, 255, 255, 0.7); margin-bottom: 0.6rem; }
  .lg-hero h1 { color: #ffffff; font-size: clamp(2rem, 4vw, 2.7rem); margin-bottom: 0.75rem; }
  .lg-hero p { margin: 0; max-width: 40rem; color: rgba(255,255,255,0.82); line-height: 1.6; }
  .lg-body { padding-block: 3rem 5rem; }
  h2 { font-size: 1.45rem; margin: 2.25rem 0 1.25rem; }
  h2:first-child { margin-top: 0; }
  .doc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem; }
  .doc-card { padding: 1.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
  .doc-card p, .pol-card p { margin: 0; color: var(--ad-muted); font-size: 0.92rem; line-height: 1.6; }
  .more { margin-top: 0.5rem; font-size: 0.88rem; font-weight: 600; color: #1877f2; }
  .pol-list { display: grid; gap: 1rem; }
  .pol-card { padding: 1.4rem 1.6rem; }
  .pol-card h3 { font-size: 1.08rem; margin-bottom: 0.45rem; }
  @media (max-width: 720px) { .doc-grid { grid-template-columns: 1fr; } }
</style>
