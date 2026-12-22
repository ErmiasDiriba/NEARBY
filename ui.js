/* Nearby — small UI extras (does not touch app logic in nearby.js) */
(() => {
  const $ = (s) => document.querySelector(s);
  // bottom call-to-action opens the same dialog as the header button
  $('#ctaAdd')?.addEventListener('click', () => $('#openAdd')?.click());
  // header shadow once the page scrolls
  const top = $('.top');
  const onScroll = () => top && top.classList.toggle('scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
})();

/* light / dark toggle */
(() => {
  const root = document.documentElement, btn = document.querySelector('#themeBtn');
  if (!btn) return;
  const label = () => btn.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  label();
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('nearby-theme', next); } catch (e) {}
    label();
  });
})();
