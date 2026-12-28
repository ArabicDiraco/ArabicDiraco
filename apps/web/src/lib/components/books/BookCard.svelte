<script lang="ts">
  import BookCover from './BookCover.svelte';
  import { bookAuthor, type SiteBook } from '$lib/books';

  export let book: SiteBook;
  /** The size of the title's heading, for a page where the books stand under a heading of their own. */
  export let level: 2 | 3 = 2;
</script>

<article class="book">
  <a href="/books/{book.slug || book.id}">
    <BookCover title={book.title} author={bookAuthor(book)} image={book.coverImageUrl} />
    <svelte:element this={`h${level}`} class="name">{book.title}</svelte:element>
  </a>
  <p>{bookAuthor(book)}</p>
</article>

<style>
  .book {
    min-width: 0;
  }

  a {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  .name {
    margin: 0.75rem 0 0;
    font-size: 0.9375rem;
    font-weight: 600;
    line-height: 1.3;
    letter-spacing: -0.01em;
    color: var(--ad-ink);
  }

  a:hover .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  p {
    margin: 0.125rem 0 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--ad-muted);
  }
</style>
