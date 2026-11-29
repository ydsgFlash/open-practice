const panel = document.getElementById('install-panel');
const button = document.getElementById('mobile-install');
const status = document.getElementById('offline-state');
let pending;
button.onclick = async () => {
  if (!pending) { panel.showModal(); return; }
  const request = pending;
  pending = null;
  await request.prompt();
  await request.userChoice;
};
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  pending = event;
});
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
button.hidden = !!standalone;
window.addEventListener('appinstalled', () => { button.hidden = true; });
if ('serviceWorker' in navigator) {
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    const ready = () => { status.textContent = '本机已缓存题库，可离线练习'; };
    if (registration.active) ready();
    const worker = registration.installing;
    if (worker) worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) status.textContent = '离线下载未完成，可联网刷新重试';
    });
    navigator.serviceWorker.ready.then(ready);
  } catch { status.textContent = '当前浏览器未能开启离线模式'; }
} else status.textContent = '当前浏览器仅支持在线练习';
