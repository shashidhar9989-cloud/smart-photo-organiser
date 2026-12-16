const picker = document.getElementById('photo-picker');
const gallery = document.getElementById('gallery');
const count = document.getElementById('photo-count');
const status = document.getElementById('status');
let objectUrls = [];

function clearPreview() {
  objectUrls.forEach(URL.revokeObjectURL);
  objectUrls = [];
  gallery.innerHTML = '<div class="empty"><div class="empty-icon">▧</div><strong>Your gallery is ready</strong><span>Choose a few photos to preview them here.</span></div>';
  count.textContent = '0';
}
picker.addEventListener('change', () => {
  clearPreview();
  const files = [...(picker.files || [])].filter(file => file.type.startsWith('image/'));
  count.textContent = String(files.length);
  status.textContent = `${files.length} image(s) selected. They are previewed locally and are not uploaded.`;
  gallery.innerHTML = '';
  files.forEach(file => {
    const url = URL.createObjectURL(file);
    objectUrls.push(url);
    const img = document.createElement('img');
    img.className = 'thumb';
    img.alt = file.name;
    img.src = url;
    gallery.appendChild(img);
  });
  if (!files.length) clearPreview();
});
document.getElementById('clear-photos').addEventListener('click', () => {
  clearPreview();
  picker.value = '';
  status.textContent = 'Preview cleared. No photos were uploaded.';
});
document.getElementById('install-help').addEventListener('click', () => {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  status.textContent = isIOS
    ? 'On iPhone: open this site in Safari, tap Share, then Add to Home Screen.'
    : 'On Mac: use the browser menu or address-bar install option if available. In Safari, use File > Add to Dock on supported macOS versions.';
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
}
