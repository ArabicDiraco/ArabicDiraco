<script lang="ts">
  import { page } from '$app/stores';

  export let user: { id: string; displayName: string; username: string; email: string };
  export let phone = '';

  const year = new Date().getFullYear();

  $: path = $page.url.pathname.toLowerCase();

  function isActive(href: string, currentPath: string): boolean {
    const a = href.toLowerCase();
    return currentPath === a || currentPath.startsWith(`${a}/`);
  }
</script>

<section class="acct-sec">
  <div class="tb-container">
    <!-- Video Header Banner (ISP_Web MyAccount.tsx) -->
    <div class="acct-banner">
      <video autoplay loop muted playsinline class="acct-video" src="/5986_Video_Generation.mp4"></video>
      <div class="acct-scrim"></div>
      <div class="acct-who">
        <div class="avatar-wrap">
          <div class="avatar-circle">
            <img src="/icons/user.png" alt={user.displayName} width="76" height="76" />
          </div>
          <span class="online-dot" title="Online"></span>
        </div>

        <div class="who-info">
          <div class="who-title-row">
            <h1>{user.displayName}</h1>
            <span class="role-badge">Member</span>
          </div>
          <p class="who-email">{user.email}</p>
          <div class="who-meta">
            {#if phone}
              <span>{phone}</span>
            {/if}
            <span>@{user.username}</span>
            <span>Member since {year}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="acct-layout">
      <!-- Persistent Account Sidebar -->
      <aside class="acct-sidebar">
        <nav class="side-card" aria-label="Account navigation">
          <a href="/account" class="side-link" class:active={isActive('/account', path)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect width="7" height="9" x="3" y="3" rx="1" />
              <rect width="7" height="5" x="14" y="3" rx="1" />
              <rect width="7" height="9" x="14" y="12" rx="1" />
              <rect width="7" height="5" x="3" y="16" rx="1" />
            </svg>
            <span>Dashboard</span>
          </a>
          <a href="/activate" class="side-link" class:active={isActive('/activate', path)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
              <path d="M12 18h.01" />
            </svg>
            <span>Activate eSIM</span>
          </a>
          <a href="/billing" class="side-link" class:active={isActive('/billing', path)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect width="20" height="14" x="2" y="5" rx="2" />
              <line x1="2" x2="22" y1="10" y2="10" />
            </svg>
            <span>Billing &amp; Payments</span>
          </a>
          <a href="/profile" class="side-link" class:active={isActive('/profile', path)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Profile Settings</span>
          </a>
          <a href="/manage-data" class="side-link" class:active={isActive('/manage-data', path)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M12 20h.01" />
              <path d="M2 8.82a15 15 0 0 1 20 0" />
              <path d="M5 12.859a10 10 0 0 1 14 0" />
              <path d="M8.5 16.429a5 5 0 0 1 7 0" />
            </svg>
            <span>Manage Data</span>
          </a>
          <a href="/order-history" class="side-link" class:active={isActive('/order-history', path)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M12 7v5l4 2" />
            </svg>
            <span>Order History</span>
          </a>

          <a href="/homenet" class="side-link side-link--net">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect width="20" height="8" x="2" y="2" rx="2" ry="2" />
              <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />
              <line x1="6" x2="6.01" y1="6" y2="6" />
              <line x1="6" x2="6.01" y1="18" y2="18" />
            </svg>
            <span>Telebey Nett Settings</span>
          </a>

          <form method="POST" action="/authentic/logout" class="logout-form">
            <button type="submit" class="side-link side-link--logout">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" x2="9" y1="12" y2="12" />
              </svg>
              <span>Log Out</span>
            </button>
          </form>
        </nav>
      </aside>

      <div class="acct-content">
        <slot />
      </div>
    </div>
  </div>
</section>

<style>
  .acct-sec {
    padding: 2.5rem 0 5rem;
    background: #f8fafc;
  }

  .acct-banner {
    position: relative;
    overflow: hidden;
    padding: 2rem;
    margin-bottom: 2rem;
    border-radius: 24px;
    border: 1px solid #e2e5e9;
    background: #ffffff;
    box-shadow: 0 2px 8px rgba(16, 18, 24, 0.04);
  }

  .acct-video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.2;
    pointer-events: none;
  }

  .acct-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, rgba(255, 255, 255, 0.92), rgba(255, 255, 255, 0.55) 55%, rgba(255, 255, 255, 0.15));
    pointer-events: none;
  }

  .acct-who {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }

  .avatar-wrap {
    position: relative;
    flex-shrink: 0;
  }

  .avatar-circle {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    border: 4px solid #ffffff;
    box-shadow: 0 8px 24px rgba(16, 18, 24, 0.14);
    overflow: hidden;
    background: #e5f7ff;
  }

  .avatar-circle img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .online-dot {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #22c55e;
    border: 3px solid #ffffff;
  }

  .who-title-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .who-title-row h1 {
    font-size: clamp(1.5rem, 3vw, 2rem);
    margin: 0;
  }

  .role-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: #e5f7ff;
    color: #008bcc;
    border: 1px solid rgba(0, 174, 255, 0.25);
    font-size: 0.75rem;
    font-weight: 700;
  }

  .who-email {
    margin: 0.25rem 0 0;
    font-size: 0.9rem;
    color: #64748b;
  }

  .who-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.9rem;
    margin-top: 0.5rem;
    font-size: 0.76rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #64748b;
  }

  .acct-layout {
    display: grid;
    grid-template-columns: 260px minmax(0, 1fr);
    gap: 2rem;
    align-items: start;
  }

  .side-card {
    background: #ffffff;
    border: 1px solid #e2e5e9;
    border-radius: 16px;
    padding: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03);
  }

  .side-link {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    padding: 0.72rem 0.9rem;
    border: 0;
    border-radius: 10px;
    background: transparent;
    font-family: inherit;
    font-size: 0.92rem;
    font-weight: 500;
    color: #475569;
    text-decoration: none;
    text-align: left;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .side-link:hover {
    background: #f1f5f9;
    color: #1f242e;
  }

  .side-link.active {
    background: #e5f7ff;
    color: #008bcc;
    font-weight: 700;
  }

  .side-link--net {
    margin-top: 0.4rem;
    padding-top: 0.9rem;
    border-top: 1px solid #e2e5e9;
    border-radius: 0 0 10px 10px;
    color: #4f46e5;
    font-weight: 700;
  }

  .side-link--net:hover {
    background: #eef2ff;
    color: #4338ca;
  }

  .logout-form {
    margin-top: 0.35rem;
    padding-top: 0.45rem;
    border-top: 1px solid #e2e5e9;
  }

  .side-link--logout:hover {
    background: #fef2f2;
    color: #dc2626;
  }

  .acct-content {
    display: grid;
    gap: 1.5rem;
    min-width: 0;
  }

  @media (max-width: 860px) {
    .acct-layout {
      grid-template-columns: 1fr;
    }

    .acct-who {
      flex-direction: column;
      text-align: center;
    }

    .who-title-row,
    .who-meta {
      justify-content: center;
    }
  }
</style>
