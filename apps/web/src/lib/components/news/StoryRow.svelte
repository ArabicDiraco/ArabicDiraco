<script lang="ts">
  import type { Article } from '@arabicdiraco/sdk';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import { articleHref, articleImage, kicker, linkAttrs, shortDate, type Lang } from '$lib/news/articleView';

  /** A story in a list: picture, headline, who brings it and when. */
  export let article: Article;
  /** The language of the page around it. */
  export let lang: Lang = 'en';
</script>

<li class="au-row">
  <div class="au-row-art"><CoverArt title={article.title} image={articleImage(article)} showTitle={false} size={180} /></div>
  <div class="au-row-main">
    <h3 class="au-row-title wrap" dir="auto"><a href={articleHref(article)} {...linkAttrs(article)}>{article.title}</a></h3>
    <p class="au-meta"><span>{kicker(article)}</span><span class="sep"></span><span>{shortDate(article.publishedAtUtc, lang)}</span></p>
  </div>
</li>
