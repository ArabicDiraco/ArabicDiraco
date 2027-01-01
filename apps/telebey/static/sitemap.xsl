<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes" />
  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>XML Sitemap | Telebey</title>
        <style>
          * { box-sizing: border-box; }
          body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.5; }
          .top { background: #1f242e; color: #fff; padding: 1.75rem 1.25rem; }
          .wrap { max-width: 1080px; margin: 0 auto; }
          .top-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; }
          .brand { font-size: 1.4rem; font-weight: 800; color: #38a3ff; text-decoration: none; letter-spacing: -0.02em; }
          .top h1 { margin: 0.4rem 0 0.25rem; font-size: 1.75rem; font-weight: 800; }
          .top p { margin: 0; color: #cbd5e1; font-size: 0.92rem; }
          .actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
          .btn { display: inline-block; padding: 0.55rem 1rem; border-radius: 999px; font-weight: 700; font-size: 0.85rem; text-decoration: none; background: #1479ff; color: #fff; }
          .btn-soft { background: rgba(255,255,255,0.12); color: #fff; }
          .main { padding: 1.5rem 1.25rem 3.5rem; }
          .stats { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.25rem; }
          .stat { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 0.85rem 1.15rem; min-width: 180px; }
          .stat small { display: block; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 700; }
          .stat strong { font-size: 1.4rem; color: #0f172a; }
          .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; }
          table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
          th { text-align: left; padding: 0.8rem 1rem; background: #f1f5f9; color: #475569; font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #e2e8f0; }
          td { padding: 0.65rem 1rem; border-bottom: 1px solid #f1f5f9; word-break: break-all; }
          tr:hover td { background: #f8fafc; }
          td a { color: #0f172a; text-decoration: none; font-weight: 500; }
          td a:hover { color: #1479ff; text-decoration: underline; }
          .num { color: #94a3b8; width: 56px; font-variant-numeric: tabular-nums; }
          .tag { display: inline-block; padding: 0.14rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #e0f2fe; color: #0369a1; }
          .tag-ar { background: #fef3c7; color: #92400e; }
          .tag-p { background: #dcfce7; color: #166534; }
        </style>
      </head>
      <body>
        <header class="top">
          <div class="wrap top-row">
            <div>
              <a class="brand" href="https://telebey.com/en">Telebey</a>
              <h1>Telebey XML Sitemap</h1>
              <p>Search-engine XML index of all published Telebey pages, categories, brands, products, and roaming countries.</p>
            </div>
            <div class="actions">
              <a class="btn" href="https://telebey.com/en/sitemap">Open Visual HTML Sitemap</a>
              <a class="btn btn-soft" href="https://telebey.com/en/shop">Open Shop</a>
            </div>
          </div>
        </header>
        <main class="main">
          <div class="wrap">
            <div class="stats">
              <div class="stat">
                <small>Total Indexed URLs</small>
                <strong><xsl:value-of select="count(sm:urlset/sm:url)" /></strong>
              </div>
              <div class="stat">
                <small>Categories &amp; Brands</small>
                <strong><xsl:value-of select="count(sm:urlset/sm:url[contains(sm:loc, '/categories') or contains(sm:loc, '/brands')])" /></strong>
              </div>
              <div class="stat">
                <small>Published Products</small>
                <strong><xsl:value-of select="count(sm:urlset/sm:url[contains(sm:loc, '/products/')])" /></strong>
              </div>
              <div class="stat">
                <small>Countries</small>
                <strong><xsl:value-of select="count(sm:urlset/sm:url[contains(sm:loc, '/countries/')])" /></strong>
              </div>
            </div>
            <div class="card">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Section</th>
                    <th>URL</th>
                  </tr>
                </thead>
                <tbody>
                  <xsl:for-each select="sm:urlset/sm:url">
                    <tr>
                      <td class="num"><xsl:value-of select="position()" /></td>
                      <td>
                        <xsl:choose>
                          <xsl:when test="contains(sm:loc, '/products/')"><span class="tag tag-p">Product</span></xsl:when>
                          <xsl:when test="contains(sm:loc, '/ar')"><span class="tag tag-ar">AR</span></xsl:when>
                          <xsl:otherwise><span class="tag">EN</span></xsl:otherwise>
                        </xsl:choose>
                      </td>
                      <td>
                        <a href="{sm:loc}"><xsl:value-of select="sm:loc" /></a>
                      </td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
