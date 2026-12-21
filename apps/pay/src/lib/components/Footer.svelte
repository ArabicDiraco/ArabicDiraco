<footer class="footer">
  <div class="container footer-inner">
    <p>© {new Date().getFullYear()} Arabic DIRACO</p>
    <nav aria-label="Footer">
      <a href="/authentic">Authentic</a>
      <a href="/payments">My payments</a>
      <a href="/blog">Blog</a>
      <a href="/help">Help</a>
      <a href="/app">Get the App</a>
      <a href="https://diraco.com">diraco.com</a>
    </nav>
  </div>
  <div class="container legal">
    <p>
      <strong>Disclaimer.</strong> Diraco Pay is DIRACO's app for paying DIRACO invoices and, in its sandbox, for
      trying Diraco accounts, cards and crypto wallets. It is not a licensed bank and holds no real money or crypto:
      balances, cards, crypto and payments in the banking sandbox are simulated, and the self-custodial wallet runs on test networks only. A Diraco Pay receipt confirms a payment to DIRACO; it is not a tax invoice.
      Always check the invoice number, amount and currency before you confirm.
    </p>
    <p>
      DIRACO will never ask for your password, card details or a payment code by email, phone or chat. Are you unsure
      whether a payment request is from DIRACO? Do not pay, and check it in the Diraco Pay app or on
      <a href="https://diraco.com">diraco.com</a>.
    </p>
    <p>
      The information on this site is general and is not financial, legal or tax advice. DIRACO is not liable for
      payments made with wrong details entered by the payer.
    </p>
  </div>
</footer>

<style>
  .footer {
    margin-top: auto;
    background: var(--ad-band);
    border-top: 1px solid var(--ad-line);
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .footer-inner {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.75rem;
    padding-block: 1.5rem;
  }

  .footer p {
    margin: 0;
  }

  .legal {
    display: grid;
    gap: 0.625rem;
    padding-block: 1.25rem 1.75rem;
    border-top: 1px dashed var(--ad-line);
    font-size: 0.75rem;
    line-height: 1.6;
  }

  .legal p {
    max-width: 62rem;
  }

  .legal strong {
    color: var(--ad-ink);
    font-weight: 600;
  }

  .legal a {
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
  }

  nav a {
    white-space: nowrap;
  }

  a {
    color: var(--ad-muted);
    text-decoration: none;
  }

  a:hover {
    color: var(--ad-ink);
  }
</style>
