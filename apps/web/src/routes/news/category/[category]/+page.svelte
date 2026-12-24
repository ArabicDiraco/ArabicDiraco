<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import NewsFront from '$components/news/NewsFront.svelte';
  import { ARABIC, newsCategories } from '$lib/news/articleView';

  export let data;

  $: known = newsCategories.find((c) => c.slug === data.category);
  $: categoryName = known?.name ?? data.category.charAt(0).toUpperCase() + data.category.slice(1).replace(/-/g, ' ');
</script>

<SeoHead
  title={data.category === ARABIC ? 'أخبار بالعربية: news in Arabic' : known?.slug === 'opinion' ? 'Analysis of the news' : `${categoryName} news`}
  description={data.category === ARABIC
    ? 'آخر الأخبار بالعربية من بي بي سي والجزيرة نت وأخبار الأمم المتحدة.'
    : `The latest ${categoryName.toLowerCase()} stories from newspapers and channels, with a link to the whole story.`}
/>

<NewsFront
  title={data.category === ARABIC ? 'أخبار بالعربية' : categoryName}
  category={data.category}
  articles={data.articles}
  featured={data.featured}
  totalCount={data.totalCount}
  currentPage={data.currentPage}
  pageSize={data.pageSize}
  query={data.query}
/>
