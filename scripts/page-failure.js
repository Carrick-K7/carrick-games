// This small inline fallback must survive even a missing entry module or stylesheet.
(() => {
  function recover(event) {
    const element = event.target;
    if (
      element !== window &&
      !(element instanceof HTMLScriptElement) &&
      !(element instanceof HTMLLinkElement && element.rel === 'stylesheet')
    )
      return;
    const show = () => {
      if (document.getElementById('app-recovery')) return;
      const dialog = document.createElement('dialog');
      dialog.id = 'app-recovery';
      dialog.style.cssText =
        'margin:auto;padding:28px;max-width:85vw;border:0;border-radius:16px;background:#15211f;color:white;font:16px system-ui;text-align:center';
      const text = document.createElement('p');
      const zh = document.documentElement.lang.startsWith('zh');
      text.textContent = document.title + (zh ? ' 无法正常运行' : ' could not run');
      const retry = document.createElement('button');
      retry.textContent = zh ? '重新加载' : 'Reload';
      retry.style.cssText =
        'margin-top:18px;padding:12px 28px;border:0;border-radius:8px;background:#99f6e4;color:#102622;font:inherit;cursor:pointer';
      retry.onclick = () => location.reload();
      dialog.append(text, retry);
      document.body.append(dialog);
      dialog.showModal();
      dispatchEvent(new Event('carrick:failed'));
    };
    if (document.body) show();
    else addEventListener('DOMContentLoaded', show, { once: true });
  }
  addEventListener('error', recover, true);
  addEventListener('unhandledrejection', recover);
})();
