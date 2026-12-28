<script lang="ts">
  import { env } from '$env/dynamic/public';
  import SeoHead from '$components/common/SeoHead.svelte';

  // Keep this page true: change it together with the code when we store or share something new.
  const updated = '28 December 2026';
  const email = (env.PUBLIC_PRIVACY_EMAIL || '').trim();

  export let data;
</script>

<SeoHead
  title="Privacy — Arabic Diraco"
  description="What the Arabic Diraco website and iPhone app keep about you, why, who else is involved, and what you can ask us to do."
/>

<div class="au-page">
  <article class="privacy">
    <h1 class="au-hero-big">Privacy</h1>
    <p class="muted">Last updated {updated}</p>

    <p>
      This page is about the Arabic Diraco website and iPhone app, run by Arabic Diraco Inc and Arabic Diraco L.L.C S.O.C
      (“we”). It says what we keep about you, why, and what you can do about it.
    </p>

    <h2>In short</h2>
    <ul>
      <li>You can use the website without an account. What you save then stays in your own browser.</li>
      <li>
        We don't show ads from other companies, use advertising trackers or sell your data. Radio, podcasts and TV can have ads of
        their own makers in them.
      </li>
      <li>Our cookies are only for logging in and staying logged in.</li>
      <li>You can use the iPhone app without logging in. Stories you save then stay on your phone.</li>
    </ul>

    <h2>When you visit the website</h2>
    <p>
      Our servers and hosting company receive your IP address and browser type, as with any website. We use them to send you
      the page, keep the site safe and stop abuse. We may count page views and plays to see what is read and heard. Those
      records can include a scrambled form of your IP address, your browser type and, if you are logged in, your account.
    </p>

    <h2>What stays in your browser</h2>
    <p>
      Without an account, your browser keeps what you save here: stories, shows, books, homes, the stocks and coins you follow and
      your practice account. If you fill in a name, choose a picture or make a card, those stay in your browser too: a photo is made
      small on your own device and isn't sent to us. It also keeps which books you are reading and which episodes and audiobooks you started, with how far
      you are, and your volume, playback speed and reading settings, with or without an account. We don't get that list. When you open your
      watchlist or your saved homes, your browser asks us for today's price of those stocks and coins, or for the details of those
      homes, without saying who you are. You can see and delete it in <a href="/settings">Settings</a>.
    </p>

    <h2>When you write to us</h2>
    <p>
      The forms on <a href="/support">Help</a> and on HomeNet ask for your name, your email address and your message. The HomeNet
      forms also ask for your phone number and what you are looking for, or about the home you want to sell or rent out. We use it
      to answer you, for a home together with the agent for that home. We keep it until we no longer need it to help you, or until
      you ask us to delete it; the number you get helps us find it.
    </p>

    <h2>When you have an account</h2>
    <ul>
      <li><strong>Account:</strong> your name, email address, photo and a record of your login, including your browser type.</li>
      <li><strong>Public profile:</strong> the username, name, photo, bio, location, website and interests you fill in. Anyone can see these.</li>
      <li><strong>What you do here:</strong> likes, saves, shares, comments, books and media you open, your watchlist and your settings.</li>
      <li>
        <strong>Messages:</strong> the text of your chats and when you sent and read them. They are stored on our servers and are
        not end-to-end encrypted, so don't send passwords or bank details.
      </li>
      <li>
        <strong>Banking and investing:</strong> if you use these pages, the linked account's name, number and balance, and the
        orders you enter.
      </li>
      <li><strong>HomeNet:</strong> homes and searches you save.</li>
    </ul>
    <p>We use this to run the parts of Diraco you use. You can turn personal recommendations off in <a href="/settings">Settings</a>.</p>

    <h2>The iPhone app</h2>
    <p>
      The app gets news, radio, podcasts and prices from our website, so our servers receive your IP address. Without
      logging in, saved stories stay on your phone. When you log in, the stories saved on your phone are added to your account,
      and the app shows your name, photo, email address, saved stories and watchlist. The login is kept in your phone's keychain
      and ends after 30 days or when you log out. The app doesn't ask for your location,
      contacts, photos, camera or microphone. Pages such as Messages and HomeNet open our website, where the rest of this page applies.
      Sound, pictures and logos come from the same companies as on the website, listed below.
    </p>
    <p>
      If you have an account at Diraco Pay, a version of the app with banking shows your accounts, cards, payment links and activity
      after you log in. Our website gets them from Diraco Pay each time you look and doesn't keep them.
    </p>
    <p>
      If you make a crypto wallet in the app, its recovery words and the list of what you did with it stay on your phone. We never
      receive them. The app asks public blockchain servers for your balance and sends your transactions there, so the companies that
      run them receive your wallet address and IP address. Everything on a blockchain is public and can't be deleted.
    </p>

    <h2>Cookies</h2>
    <p>Without an account you get no cookies from us.</p>
    <ul>
      <li><strong>Login cookies:</strong> keep you logged in for up to 30 days. Logging out removes them.</li>
      <li><strong>Short login cookies:</strong> used while you log in, for 15 minutes or less.</li>
    </ul>

    <h2>Other companies involved</h2>
    <p>These companies receive data because of how the site works. Each has its own privacy policy.</p>
    <ul>
      <li>
        <strong>Netlify and Turso</strong> host the website, its database and the messages you send us.
        {#if data.hostKnowsCountry}Netlify also tells us which country you are in, because some countries can't use the site.{/if}
      </li>
      {#if !data.hostKnowsCountry}
        <li><strong>ipwho.is</strong> may receive your IP address to tell us which country you are in, because some countries can't use the site.</li>
      {/if}
      <li><strong>AUTHENTIC</strong> handles login when you use it.</li>
      <li>
        <strong>Radio stations, podcast makers and the Internet Archive</strong> send the sound straight to you when you press play,
        so they receive your IP address. The covers come through us.
      </li>
      <li>
        <strong>YouTube</strong> shows the TV channels and their videos. It gets nothing from you until you press play. Then it
        receives your IP address and can keep something in your browser.
      </li>
      <li>
        <strong>News publishers</strong> send the pictures with their stories, so they receive your IP address. The same happens when
        you open a story on their website.
      </li>
      <li>
        <strong>Luma</strong> sends the pictures of meetings and handles registration for them. What you type in its form goes to Luma.
      </li>
      <li>
        <strong>logo.dev and CoinGecko</strong> send the logos of companies and coins on the market pages, so they receive your IP
        address.
      </li>
    </ul>
    <p>
      These companies may handle data in other countries. We also share data when the law requires it.
    </p>

    <h2>How long we keep it</h2>
    <p>
      We keep account data, messages and HomeNet requests until they are deleted or you ask us to delete them, unless the law says we
      must keep something longer. In the iPhone app you can delete your account yourself: tap your picture, then “Delete account”. That
      deletes your profile, saved stories, watchlist, likes, settings, saved homes, linked bank account and orders, and your
      conversations, also for the person you wrote with. Your AUTHENTIC or DIRACO login, a practice investing account and
      HomeNet requests are kept separately: ask us to delete those. You can remove likes, saves and saved homes yourself at any time.
    </p>

    <h2>What you can ask</h2>
    <p>
      You can ask to see your data, get a copy, correct it or have it deleted. You can also object to how we use it. We may ask
      you to show that the account is yours. If you are not happy with our answer, you can complain to the data protection
      authority where you live.
    </p>

    <h2>Contact</h2>
    <p>
      {#if email}
        Write to <a href="mailto:{email}">{email}</a>.
      {:else}
        Write to us with the form on <a href="/support?about=privacy#write">Help</a>.
      {/if}
      If we change this page, we change the date at the top.
    </p>
  </article>
</div>

<style>
  .privacy {
    max-width: 42rem;
    margin-inline: auto;
    color: var(--ad-text);
    line-height: 1.65;
  }

  .privacy h2 {
    margin: 2.25rem 0 0.5rem;
    font-family: var(--ad-heading-font);
    font-size: 1.25rem;
    letter-spacing: -0.015em;
    color: var(--ad-ink);
  }

  .privacy p {
    margin: 0 0 0.75rem;
  }

  .privacy .muted {
    margin: 0.5rem 0 1.5rem;
    color: var(--ad-muted);
  }

  .privacy ul {
    margin: 0 0 0.75rem;
    padding-left: 1.25rem;
    list-style: disc;
  }

  .privacy li {
    margin-bottom: 0.4rem;
  }

  .privacy a {
    color: var(--ad-palm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
