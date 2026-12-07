<footer class="site-footer">
  <div class="container footer-inner">
    <p>© {new Date().getFullYear()} Arabic Diraco. All rights reserved.</p>
    <ul>
      <li><a href="/news">News</a></li>
      <li><a href="/podcasts">Podcasts</a></li>
      <li><a href="/radio">Radio</a></li>
      <li><a href="/discover">Discover</a></li>
    </ul>
  </div>
</footer>

<style>
  .site-footer {
    background: #ffffff;
    color: var(--text-body);
    border-top: 1px solid var(--line);
    margin-top: auto;
  }

  .footer-inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-top: 1.5rem;
    padding-bottom: 1.5rem;
    font-size: 12px;
    color: var(--text-muted);
  }

  @media (min-width: 640px) {
    .footer-inner {
      flex-direction: row;
    }
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1.5rem;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  a:hover {
    color: var(--navy);
  }
</style>
