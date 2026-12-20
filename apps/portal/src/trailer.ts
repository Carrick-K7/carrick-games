export function trailerPlayer(video: HTMLVideoElement, poster: HTMLButtonElement, message: HTMLElement, url: string) {
  const loading = poster.parentElement!.querySelector<HTMLElement>('.film-loading')!;
  const label = loading.querySelector('#film-status')!;
  const size = loading.querySelector('.film-size')!;
  const progress = loading.querySelector('progress')!;
  const cancel = loading.querySelector('button')!;
  let pending: XMLHttpRequest | undefined;
  let notice: 'failed' | 'ready' | undefined;
  let attempt = 0;
  let zh = true;

  function describe(chinese: boolean) {
    zh = chinese;
    label.textContent = zh ? '正在加载预告片' : 'Loading trailer';
    cancel.textContent = zh ? '取消加载' : 'Cancel';
    if (notice === 'ready') message.textContent = zh ? '已加载完成，点击播放。' : 'Ready. Tap to play.';
    if (notice === 'failed')
      message.textContent = zh ? '视频暂时无法播放，可重试或浏览截图。' : 'Video unavailable. Retry or browse screenshots.';
  }

  function stop() {
    attempt++;
    pending?.abort();
    pending = undefined;
    video.pause();
    video.hidden = loading.hidden = true;
    poster.hidden = poster.disabled = false;
    if (notice) message.textContent = '';
    notice = undefined;
  }

  function release() {
    if (!video.src) return;
    URL.revokeObjectURL(video.src);
    video.removeAttribute('src');
    video.load();
  }

  function fallback(reason: 'failed' | 'ready') {
    const focused = document.activeElement === cancel || document.activeElement === video;
    stop();
    if (reason === 'failed') release();
    notice = reason;
    describe(zh);
    if (focused) poster.focus({ preventScroll: true });
  }

  function play() {
    const focused = document.activeElement === cancel || document.activeElement === poster;
    const current = ++attempt;
    loading.hidden = poster.hidden = true;
    poster.disabled = video.hidden = false;
    if (focused) video.focus({ preventScroll: true });
    void video.play().catch((reason) => {
      if (attempt !== current) return;
      // Some browsers require a new gesture after a long download. Keep the completed file.
      fallback(reason.name === 'NotAllowedError' ? 'ready' : 'failed');
    });
  }

  function start() {
    if (pending) return;
    message.textContent = '';
    notice = undefined;
    if (video.src) return play();

    const request = new XMLHttpRequest();
    pending = request;
    request.open('GET', url);
    request.responseType = 'blob';
    progress.removeAttribute('value');
    size.textContent = '';
    poster.disabled = true;
    loading.hidden = false;
    cancel.focus({ preventScroll: true });
    request.onprogress = ({ loaded, total, lengthComputable }) => {
      if (lengthComputable && total) {
        progress.value = Math.min(99, Math.floor(loaded * 100 / total));
        size.textContent = progress.value + '%';
      } else {
        size.textContent = (loaded / 1e6).toFixed(1) + ' MB';
      }
    };
    request.onerror = () => {
      if (pending === request) fallback('failed');
    };
    request.onload = () => {
      if (pending !== request) return;
      pending = undefined;
      const file: Blob | null = request.response;
      const length = request.getResponseHeader('Content-Length');
      // Give the player only a finished, whole response, never a playable byte range.
      if (request.status !== 200 || request.getResponseHeader('Content-Range') || !file?.size ||
          (length && !request.getResponseHeader('Content-Encoding') && file.size !== Number(length))) {
        return fallback('failed');
      }
      video.src = URL.createObjectURL(file);
      play();
    };
    request.send();
  }

  cancel.onclick = () => {
    stop();
    poster.focus({ preventScroll: true });
  };
  video.onerror = () => {
    if (video.error && !video.hidden) fallback('failed');
  };
  addEventListener('pagehide', () => {
    stop();
    release();
  });
  return { loading, start, stop, describe };
}
