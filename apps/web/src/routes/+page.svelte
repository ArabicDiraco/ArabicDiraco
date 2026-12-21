<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import NewsFront from '$components/news/NewsFront.svelte';

  export let data;
</script>

<SeoHead
  title="Global Media Platform"
  description="The home for global news, investigative journalism, immersive podcasts, high-fidelity audio, live radio, and digital books."
  schema={{
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    'name': 'Arabic Diraco',
    'url': 'https://diraco.com',
    'potentialAction': {
      '@type': 'SearchAction',
      'target': 'https://diraco.com/search?q={search_term_string}',
      'query-input': 'required name=search_term_string'
    }
  }}
/>

<NewsFront
  title={data.selectedTag ? `#${data.selectedTag}` : 'News'}
  basePath="/"
  leadWithCover={true}
  articles={data.articles}
  featured={data.featured}
  breaking={data.breaking}
  totalCount={data.totalCount}
  currentPage={data.currentPage}
  pageSize={data.pageSize}
  query={data.query}
/>
