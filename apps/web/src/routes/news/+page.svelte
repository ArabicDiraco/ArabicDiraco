<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import NewsFront from '$components/news/NewsFront.svelte';

  export let data;
</script>

<SeoHead
  title="News — Arabic Diraco"
  description="The latest news in English and Arabic from newspapers and channels around the world, with a link to the whole story."
/>

<NewsFront
  title={data.selectedTag ? `#${data.selectedTag}` : 'News'}
  articles={data.articles}
  featured={data.featured}
  breaking={data.breaking}
  totalCount={data.totalCount}
  currentPage={data.currentPage}
  pageSize={data.pageSize}
  query={data.query}
/>
