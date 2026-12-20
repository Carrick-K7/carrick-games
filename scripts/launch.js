// Inlined before the first stylesheet of each landing document. No request to
// the portal is needed to start, finish or recover a game.
(() => {
  const { app, title } = document.currentScript.dataset;
  const key = 'cg:portal:launch';
  let layer;
  let timer;

  function clear() {
    clearTimeout(timer);
    layer?.remove();
    layer = undefined;
    removeEventListener('keydown', guard, true);
  }
  function guard(event) {
    if (event.key === 'F11' || event.metaKey || event.ctrlKey || event.altKey) return;
    event.stopImmediatePropagation();
    if (event.key === 'Escape' && app === 'portal') {
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* No pending intent. */
      }
      clear();
    }
    if (event.key === 'Tab' && layer) {
      event.preventDefault();
      layer.shadowRoot.querySelector('a')?.focus();
    }
    if (event.key === 'Enter' && !layer?.shadowRoot.activeElement) event.preventDefault();
  }

  function show(name, en) {
    clear();
    layer = document.createElement('div');
    layer.id = 'cg-launch';
    const root = layer.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{all:initial;position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;
        text-align:center;background:#39c5bb;color:#062e30;font:500 15px/1.5 system-ui,sans-serif;touch-action:none}
      svg{display:block;margin:0 auto 20px;width:54px;fill:currentColor}
      strong{display:block;font:bold clamp(27px,5vw,40px)/1.4 system-ui,sans-serif;letter-spacing:-.045em}
      i{display:block;margin:28px auto 0;height:2px;width:126px;background:#062e3030;overflow:hidden}
      i::after{content:'';display:block;height:100%;width:40%;background:currentColor;animation:move 1.35s ease-in-out infinite}
      @keyframes move{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
      @media(prefers-reduced-motion:reduce){i::after{animation:none;width:100%}}
      a{position:absolute;bottom:6%;left:50%;transform:translateX(-50%);padding:12px;color:inherit;white-space:nowrap}
    </style>
    <div role="status" aria-live="polite">
      <svg viewBox="0 0 22 12" aria-hidden="true"><path fill-rule="evenodd" d="M2 0h18q2 0 2 2v8q0 2-2 2H2q-2 0-2-2V2q0-2 2-2M5 2v3H2v2h3v3h2V7h3V5H7V2ZM14.5 6a1.5 1.5 0 1 0 .01 0M18.5 3a1.5 1.5 0 1 0 .01 0"/></svg>
      ${en ? 'Opening' : '正在前往'}<strong></strong><i></i>
    </div>`;
    root.querySelector('strong').textContent = name;
    document.documentElement.append(layer);
    addEventListener('keydown', guard, true);
    // A slow connection must not silently reveal an unusable game or trap the player.
    timer = setTimeout(() => {
      const link = document.createElement('a');
      link.href = '/';
      link.textContent = en ? 'Back to Carrick Games' : '返回 Carrick Games';
      root.append(link);
    }, 12000);
  }

  if (app === 'portal') {
    addEventListener('pageshow', (event) => {
      if (event.persisted) clear();
    });
    addEventListener('click', (event) => {
      const a = event.target.closest?.('a[data-launch]');
      if (
        !a ||
        event.defaultPrevented ||
        event.button ||
        event.altKey ||
        event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        a.target ||
        a.origin !== location.origin
      )
        return;
      const en = document.documentElement.lang === 'en';
      try {
        sessionStorage.setItem(key, JSON.stringify({ path: a.pathname, time: Date.now(), en }));
      } catch {
        /* Same-origin referrer still works when storage is disabled. */
      }
      show(a.dataset.launch, en);
    });
    return;
  }

  const from = document.referrer && new URL(document.referrer);
  const fromPortal =
    from &&
    from.origin === location.origin &&
    /^\/(?:releases\/[^/]+\/[a-f0-9]{40}\/)?(?:index\.html)?$/.test(from.pathname);
  let pending, en;
  try {
    const intent = JSON.parse(sessionStorage.getItem(key));
    if (intent?.path === '/' + app + '/') {
      sessionStorage.removeItem(key);
      if (Date.now() - intent.time < 60000) pending = intent;
    }
    en = (localStorage.getItem('cg:portal:lang') ?? localStorage.getItem('cg-lang')) === 'en';
  } catch {
    /* Direct visits need no storage. */
  }
  if (!pending && !fromPortal) return;

  show(title, pending?.en ?? en);
  // load alone misses asynchronous boot. Wait for the app's own usable
  // starting screen and one painted frame, in either event order.
  const once = (name) => new Promise((resolve) => addEventListener(name, resolve, { once: true }));
  Promise.all([once('load'), once('carrick:ready')]).then(() =>
    requestAnimationFrame(() => requestAnimationFrame(clear)),
  );
  addEventListener('carrick:failed', clear, { once: true });
})();
