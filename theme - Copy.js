/* Runs before the page paints so there is no light/dark flash */
(() => {
  let t = null;
  try { t = localStorage.getItem('nearby-theme'); } catch (e) {}
  if (t !== 'dark' && t !== 'light') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === 'dark' ? '#06312e' : '#0b4f4a';
})();
