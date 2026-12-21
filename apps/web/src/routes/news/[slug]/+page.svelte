<script lang="ts">
  import ArticleReader from '$components/news/ArticleReader.svelte';

  export let data;
</script>

<ArticleReader
  article={data.article}
  comments={data.comments}
  relatedArticles={data.relatedArticles}
  social={data.social}
/>
