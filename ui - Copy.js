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
