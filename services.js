/* Nearby add-on: shows a few popular services as tiles plus a "More services" dropdown with the full, scrollable list.
   Works on top of the existing page: it reads the service names from the #category dropdown, so it follows the page language. */
(function () {
  'use strict';
  var host = document.getElementById('tiles'), sel = document.getElementById('category');
  if (!host || !sel) return;
  if (!document.querySelector('link[href$="services.css"]')) {
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'services.css'; document.head.appendChild(css);
  }
  var POPULAR = ['Electrical', 'Plumbing', 'Auto mechanic', 'Phone repair', 'Tutoring', 'Cleaning', 'Tailoring', 'Construction'];
  var ICONS = { 'Electrical': '⚡', 'Plumbing': '🚰', 'Auto mechanic': '🔧', 'Phone repair': '📱', 'Computer repair & IT': '💻', 'Carpentry': '🪚', 'Construction': '🏗️', 'Welding & metalwork': '🛠️', 'Painting': '🎨', 'Cleaning': '🧹', 'Tailoring': '🧵', 'Tutoring': '📚', 'Photography & video': '📷', 'Beauty & barber': '💈', 'Furniture': '🛋️', 'Appliance repair': '🔌', 'Moving & transport': '🚚', 'Gardening': '🌿', 'Catering & food': '🍲', 'Freelance & professional': '💼', 'Other': '✨' };
  var TXT = {
    en: { more: 'More services', search: 'Search services…', none: 'No service found', close: 'Close' },
    am: { more: 'ተጨማሪ አገልግሎቶች', search: 'አገልግሎት ይፈልጉ…', none: 'ምንም አልተገኘም', close: 'ዝጋ' },
    om: { more: 'Tajaajila dabalataa', search: 'Tajaajila barbaadi…', none: 'Tajaajilli hin argamne', close: 'Cufi' }
  };
  function txt(k) { var l = String(document.documentElement.lang || 'en').slice(0, 2).toLowerCase(); return (TXT[l] || TXT.en)[k]; }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function options() { return Array.prototype.filter.call(sel.options, function (o) { return o.value; }); }
  function sig() { return document.documentElement.lang + '|' + options().map(function (o) { return o.value + ':' + o.text; }).join('|'); }

  var last = '', timer = null, obs = new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(check, 50); });
  function watch() {
    obs.observe(sel, { childList: true }); obs.observe(host, { childList: true });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  function check() { if (sig() !== last || !host.querySelector('.svc')) build(); }

  function build() {
    var opts = options(); if (!opts.length) return;
    obs.disconnect(); last = sig();
    var byVal = {}; opts.forEach(function (o) { byVal[o.value] = o; });
    var pop = POPULAR.map(function (v) { return byVal[v]; }).filter(Boolean);
    if (pop.length < 4) pop = opts.slice(0, 8);
    host.className = (host.className.replace(/\bsvc-host\b/, '') + ' svc-host').trim(); host.textContent = '';

    var wrap = el('div', 'svc'), grid = el('div', 'svc-grid');
    var back = el('div', 'svc-backdrop'); back.hidden = true;
    var panel = el('div', 'svc-panel'); panel.id = 'svcPanel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', txt('more'));
    var head = el('div', 'svc-head'), input = el('input'), closeBtn = el('button', 'svc-x', '×'), list = el('div', 'svc-list'), none = el('p', 'svc-none', txt('none'));
    input.type = 'search'; input.placeholder = txt('search'); input.setAttribute('aria-label', txt('search')); input.autocomplete = 'off';
    closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', txt('close')); none.hidden = true;
    head.appendChild(input); head.appendChild(closeBtn);

    function choose(v) {
      sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); setOpen(false);
      var r = document.getElementById('resultsH'); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: 'smooth' });
    }
    function item(cls, o) {
      var b = el('button', cls); b.type = 'button';
      b.appendChild(el('span', 'svc-ic', ICONS[o.value] || '•')); b.appendChild(el('span', 'svc-lb', o.text));
      b.addEventListener('click', function () { choose(o.value); }); return b;
    }
    pop.forEach(function (o) { grid.appendChild(item('svc-tile', o)); });

    var more = el('button', 'svc-tile svc-more'); more.type = 'button'; more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'svcPanel');
    more.appendChild(el('span', 'svc-ic', '☰')); more.appendChild(el('span', 'svc-lb', txt('more'))); more.appendChild(el('span', 'svc-caret', '▾'));
    grid.appendChild(more);

    var entries = opts.map(function (o) { var b = item('svc-item', o); list.appendChild(b); return { b: b, key: (o.text + ' ' + o.value).toLowerCase() }; });
    list.appendChild(none);
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase(), n = 0;
      entries.forEach(function (e) { var show = !q || e.key.indexOf(q) > -1; e.b.hidden = !show; if (show) n++; });
      none.hidden = n > 0;
    });
    function setOpen(open) {
      panel.hidden = !open; back.hidden = !open; more.setAttribute('aria-expanded', String(open)); more.classList.toggle('open', open);
      document.body.classList.toggle('svc-lock', open);
      if (open) { input.value = ''; input.dispatchEvent(new Event('input')); list.scrollTop = 0; if (window.matchMedia && matchMedia('(hover:hover)').matches) input.focus(); }
    }
    more.addEventListener('click', function (e) { e.stopPropagation(); setOpen(panel.hidden); });
    closeBtn.addEventListener('click', function () { setOpen(false); more.focus(); });
    back.addEventListener('click', function () { setOpen(false); });
    panel.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (!panel.hidden && document.body.contains(panel)) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden && document.body.contains(panel)) { setOpen(false); more.focus(); } });

    panel.appendChild(head); panel.appendChild(list);
    wrap.appendChild(grid); wrap.appendChild(back); wrap.appendChild(panel); host.appendChild(wrap);
    watch();
  }
  build(); if (!host.querySelector('.svc')) { watch(); }
})();
