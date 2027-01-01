/** Data about a page for search engines, safe to put inside HTML. */
export const jsonLd = (data: Record<string, unknown>) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}${'<'}/script>`;
