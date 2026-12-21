/*! "Log in with AUTHENTIC" button + QR for websites (e.g. auth.diraco.com). No dependencies.
 *
 * Talks ONLY to your own backend (which holds the client secret and uses @authic/login-server):
 *   POST startUrl  {channel}  -> {id, qrSvg, displayCode, appLink, expiresAt}
 *   GET  statusUrl            -> {status, channel?, redirect?}   (pending|claimed|approved|rejected|expired)
 * Your backend must tie the request to this browser (HttpOnly cookie) and verify the approval
 * (verifyApproval) before it creates a session. This widget never decides anything by itself.
 *
 *   <div id="authentic"></div>
 *   <script src="/authentic-login.js"></script>
 *   <script>AuthenticLogin.mount('#authentic', { startUrl: '/authentic/start', statusUrl: '/authentic/status',
 *     onApproved: r => location.href = r.redirect || '/' })</script>
 */
(function (global) {
  'use strict';

  var CSS = '' +
    '.authentic{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,"Segoe UI",Arial,sans-serif;color:#171717;max-width:340px;display:flex;flex-direction:column;align-items:center;text-align:center}' +
    '.authentic *{box-sizing:border-box}' +
    '.authentic-btn{width:100%;height:48px;border:0;border-radius:12px;background:#112E40;color:#fff;font-size:16px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:10px;cursor:pointer}' +
    '.authentic-btn:hover{background:#0d2433}.authentic-btn:focus-visible{outline:3px solid #00C985;outline-offset:2px}.authentic-btn[disabled]{opacity:.6;cursor:default}' +
    '.authentic-btn.outline{background:#F3F4F6;color:#171717;border:0;margin-top:10px}.authentic-btn.outline:hover{background:#E9EBEF}' +
    '.authentic-mark{width:24px;height:24px;border-radius:6px;display:block;flex:none;box-shadow:0 0 0 1px rgba(255,255,255,.16)}' +
    '.authentic-card{width:100%;border:0;padding:4px 0 0;text-align:center;background:#fff;display:flex;flex-direction:column;align-items:center}' +
    '.authentic-ring{width:268px;height:268px;border-radius:50%;padding:12px;margin:6px auto 18px;border:2px dashed transparent;transition:border-color .3s}' +
    '.authentic-card.is-claimed .authentic-ring{border:2px dashed #00C985}' +
    '.authentic-qr{width:240px;height:240px;display:block;image-rendering:auto}' +
    '.authentic-code{display:inline-block;font-size:26px;font-weight:700;letter-spacing:3px;color:#112E40;font-variant-numeric:tabular-nums;margin:8px 0 6px;padding:8px 18px;border-radius:12px;background:#F3F4F6;border:2px solid transparent;transition:border-color .3s,background .3s}' +
    '.authentic-card.is-claimed .authentic-code{background:#fff;border-color:#00C985}' +
    '.authentic-s{font-size:13px;color:#858B95;line-height:1.45;margin:0}.authentic-ok{color:#00794F}.authentic-err{color:#D92D4A}' +
    '.authentic-claimed{margin-top:6px;font-weight:600}' +
    '.authentic-cancel{margin-top:14px;padding:8px 16px;border:0;border-radius:10px;background:none;font:inherit;font-size:15px;font-weight:600;color:#1E4FA0;cursor:pointer}' +
    '.authentic-cancel:hover{background:#F3F4F6}.authentic-cancel:focus-visible{outline:3px solid #00C985;outline-offset:2px}' +
    '.authentic-title{font-size:16px;font-weight:600;margin:0 0 4px}' +
    '.authentic-app{width:100%;margin-top:18px}.authentic-app .authentic-s{margin:0 0 8px}';

  function injectCss() {
    var existing = document.getElementById('authentic-login-css');
    if (existing) existing.textContent = CSS;
    else {
      var s = document.createElement('style');
      s.id = 'authentic-login-css';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /** Returns the link only if it opens the AUTHENTIC app (authentic:) or an https page. */
  function safeAppLink(link) {
    try {
      var u = new URL(String(link));
      return u.protocol === 'authentic:' || u.protocol === 'https:' ? u.href : null;
    } catch (e) { return null; }
  }

  function isPhone() {
    return /iPhone|iPod|Android.+Mobile/.test(navigator.userAgent);
  }

  function mount(target, options) {
    var root = typeof target === 'string' ? document.querySelector(target) : target;
    if (!root) throw new Error('AuthenticLogin: element not found');
    var o = Object.assign({ label: 'Log in with AUTHENTIC', pollMs: 1500, channel: 'qr', appButton: isPhone() }, options || {});
    injectCss();
    root.classList.add('authentic');
    var timer = null, tick = null, stopped = false, run = 0;

    function clear() { run++; clearTimeout(timer); clearInterval(tick); root.textContent = ''; }

    function button(label, cls, onClick) {
      var b = el('button', 'authentic-btn' + (cls ? ' ' + cls : ''));
      b.type = 'button';
      if (!cls) {
        var m = el('img', 'authentic-mark');
        m.src = '/authentic/app-icon.svg?v=4';
        m.alt = '';
        m.width = 24;
        m.height = 24;
        m.setAttribute('aria-hidden', 'true');
        b.appendChild(m);
      }
      b.appendChild(document.createTextNode(label));
      b.addEventListener('click', onClick);
      return b;
    }

    function idle() {
      clear();
      root.appendChild(button(o.label, '', function () { start(); }));
    }

    function message(title, text, cls, retry) {
      clear();
      var c = el('div', 'authentic-card');
      c.appendChild(el('p', 'authentic-title ' + (cls || ''), title));
      if (text) c.appendChild(el('p', 'authentic-s', text));
      root.appendChild(c);
      if (retry) root.appendChild(button('Try again', 'outline', function () { start(); }));
    }

    // A web page can't tell whether the AUTHENTIC app is installed, so phones get the code AND a button:
    // the button starts a new "app" request, which AUTHENTIC returns to this site after Face ID.
    function start(channel) {
      var ch = channel === 'app' ? 'app' : o.channel;
      clear();
      var b = button('Starting…', '', function () {});
      b.disabled = true;
      root.appendChild(b);
      fetch(o.startUrl, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ channel: ch }) })
        .then(function (r) { if (!r.ok) throw new Error('start ' + r.status); return r.json(); })
        .then(function (req) { show(req, ch); })
        .catch(function () { message('Couldn’t start', 'Check your connection and try again.', 'authentic-err', true); });
    }

    function show(req, ch) {
      clear();
      var c = el('div', 'authentic-card');
      if (ch === 'qr') {
        c.appendChild(el('p', 'authentic-title', 'Scan with the AUTHENTIC app'));
        var ring = el('div', 'authentic-ring');
        var img = el('img', 'authentic-qr');
        // As an <img>, the SVG can't run script. Prefer the round Dot Code v3 SVG when present.
        var codeSvg = req.dotCodeSvg || req.qrSvg;
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(codeSvg)));
        img.alt = 'AUTHENTIC Dot Code to log in';
        ring.appendChild(img);
        c.appendChild(ring);
      } else {
        c.appendChild(el('p', 'authentic-title', 'Approve in the AUTHENTIC app'));
      }
      c.appendChild(el('p', 'authentic-s', 'Check that the app shows this code:'));
      c.appendChild(el('div', 'authentic-code', req.displayCode));
      var left = el('p', 'authentic-s');
      c.appendChild(left);
      root.appendChild(c);
      if (ch === 'qr' && o.appButton) {
        var app = el('div', 'authentic-app');
        app.appendChild(el('p', 'authentic-s', 'AUTHENTIC on this phone?'));
        app.appendChild(button('Open the AUTHENTIC app', '', function () { start('app'); }));
        root.appendChild(app);
      }
      if (ch === 'app') {
        // Only follow an AUTHENTIC app link (or https fallback), never javascript:/data: from a bad response.
        var appLink = safeAppLink(req.appLink);
        if (!appLink) return message('Couldn’t start', 'Unexpected sign-in link. Please try again.', 'authentic-err', true);
        root.appendChild(button('Open AUTHENTIC', 'outline', function () { location.href = appLink; }));
        location.href = appLink;
      }
      var end = Date.parse(req.expiresAt);
      function countdown() {
        var s = Math.max(0, Math.round((end - Date.now()) / 1000));
        left.textContent = 'Expires in ' + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      }
      countdown();
      tick = setInterval(countdown, 1000);
      var cancel = el('button', 'authentic-cancel', 'Cancel');
      cancel.type = 'button';
      cancel.addEventListener('click', idle);
      root.appendChild(cancel);
      poll();
    }

    function poll() {
      if (stopped) return;
      var mine = run;
      fetch(o.statusUrl, { credentials: 'same-origin', headers: { accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error('status ' + r.status); return r.json(); })
        .then(function (s) {
          if (mine !== run) return; // cancelled or restarted meanwhile
          if (s.status === 'approved') {
            message('You’re logged in', s.channel === 'app' ? 'Approved in the AUTHENTIC app.' : 'Approved by scanning with AUTHENTIC.', 'authentic-ok');
            if (o.onApproved) o.onApproved(s);
          } else if (s.status === 'rejected') {
            message('Login rejected', 'The request was rejected in the AUTHENTIC app.', 'authentic-err', true);
            if (o.onRejected) o.onRejected(s);
          } else if (s.status === 'expired') {
            message('Code expired', 'Start again to get a new code.', '', true);
          } else {
            if (s.status === 'claimed' && !root.querySelector('.authentic-claimed')) {
              var p = el('p', 'authentic-s authentic-claimed authentic-ok', 'Scanned. Check the code on your phone, then approve.');
              var card = root.querySelector('.authentic-card');
              card.classList.add('is-claimed');
              card.appendChild(p);
            }
            timer = setTimeout(poll, o.pollMs);
          }
        })
        .catch(function () { if (mine === run) timer = setTimeout(poll, o.pollMs * 2); });
    }

    // resume: true on your return page (mobile web, after AUTHENTIC sends the user back).
    if (o.resume) {
      clear();
      var c = el('div', 'authentic-card');
      c.appendChild(el('p', 'authentic-title', 'Checking your approval\u2026'));
      root.appendChild(c);
      poll();
    } else {
      idle();
    }
    return { start: start, destroy: function () { stopped = true; clear(); } };
  }

  global.AuthenticLogin = { mount: mount, version: '3.1.0' };
})(typeof window !== 'undefined' ? window : this);
