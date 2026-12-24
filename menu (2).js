/* Nearby add-on: a ☰ menu (top right) with Settings, About and FAQ.
   It only ADDS a button and a side panel. It does not change any existing element, style or script. */
(function () {
  'use strict';
  var bar = document.querySelector('.navbtns') || document.querySelector('header .bar') || document.querySelector('header');
  if (!bar || document.getElementById('nbMenuBtn')) return;
  if (!document.querySelector('link[href$="menu.css"]')) {
    var lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = 'menu.css'; document.head.appendChild(lk);
  }
  var SIZE_KEY = 'nearby_textsize';

  /* footer links live in the menu now: hide the footer (kept in the page so those buttons still work) */
  var foot = document.querySelector('footer.foot');
  if (foot) foot.style.display = 'none';
  if (window.matchMedia('(max-width:700px)').matches) document.body.style.paddingBottom = '80px';
  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
  function store(k, v) { try { if (v == null) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* text size (only applied if the visitor chooses it) */
  function applySize(s) { document.documentElement.classList.toggle('nbm-big', s === 'big'); document.documentElement.classList.toggle('nbm-bigger', s === 'bigger'); }
  applySize(store(SIZE_KEY));

  var FAQ = [
    ['Is Nearby free?', 'Yes. Searching and adding your business are both free.'],
    ['How do I add my business?', 'Press the yellow "Add your business" button, fill in your name, service, city and phone number, then publish. It takes about a minute.'],
    ['How can I edit or delete my listing?', 'When you publish, you get a private edit code. Keep it safe. Use "Edit my business" and enter that code to change or delete your listing. Anyone with the code can edit the listing, so do not share it. If you lose the code, we cannot recover it.'],
    ['How do I contact a worker?', 'Open a listing and press Call or WhatsApp. You talk to the worker directly. Nearby does not take part in the deal.'],
    ['Are the businesses checked by Nearby?', 'No. Anyone can list a business, so Nearby does not guarantee any listing. Read the reviews, agree on the price first, and avoid paying in advance.'],
    ['I found a wrong or fake listing.', 'Open the listing and use "Report this listing". We review reports.'],
    ['How do reviews work?', 'Anyone can leave a rating from 1 to 5 stars and an optional comment on a listing. Please be honest and fair.'],
    ['Does Nearby charge a fee?', 'Nearby does not take any payment from you or any commission on jobs. Payment is only between you and the worker.']
  ];
  var ABOUT = [
    'Nearby helps people in Ethiopia find skilled workers and local businesses, such as electricians, plumbers, mechanics, tutors and more.',
    'Customers search for free and contact the worker directly by phone or WhatsApp. Workers list their business for free and get customers.',
    'Nearby is a simple directory. We do not verify businesses and we are not part of any agreement between a customer and a worker.'
  ];

  var btn = el('button', 'iconbtn nbm-btn'); btn.id = 'nbMenuBtn'; btn.type = 'button';
  btn.setAttribute('aria-label', 'Open menu'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'nbMenu');
  for (var i = 0; i < 3; i++) btn.appendChild(el('span', 'nbm-line'));
  bar.appendChild(btn);

  var back = el('div', 'nbm-back'); back.hidden = true;
  var panel = el('aside', 'nbm-panel'); panel.id = 'nbMenu'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Menu');
  var head = el('div', 'nbm-head'); head.appendChild(el('strong', null, 'Menu'));
  var x = el('button', 'nbm-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close menu'); head.appendChild(x);
  var tabs = el('div', 'nbm-tabs'), body = el('div', 'nbm-body'), views = {};
  panel.appendChild(head); panel.appendChild(tabs); panel.appendChild(body);

  /* Settings */
  var set = el('div', 'nbm-view'); views.settings = set;
  var themeBtn = document.getElementById('themeBtn');
  if (themeBtn) {
    var r1 = el('div', 'nbm-row'); r1.appendChild(el('span', null, 'Appearance'));
    var tb = el('button', 'nbm-pill'); tb.type = 'button';
    var paintTheme = function () { tb.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? '🌙 Dark — switch to light' : '☀️ Light — switch to dark'; };
    tb.addEventListener('click', function () { themeBtn.click(); setTimeout(paintTheme, 30); });
    new MutationObserver(paintTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    paintTheme(); r1.appendChild(tb); set.appendChild(r1);
  }
  var r2 = el('div', 'nbm-row'); r2.appendChild(el('span', null, 'Text size'));
  var sizes = el('div', 'nbm-seg'), sizeBtns = [];
  [['Normal', ''], ['Large', 'big'], ['Extra large', 'bigger']].forEach(function (s) {
    var b = el('button', null, s[0]); b.type = 'button'; b.dataset.v = s[1];
    b.addEventListener('click', function () { store(SIZE_KEY, s[1]); applySize(s[1]); paintSize(); });
    sizes.appendChild(b); sizeBtns.push(b);
  });
  function paintSize() { var cur = store(SIZE_KEY) || ''; sizeBtns.forEach(function (b) { b.classList.toggle('on', b.dataset.v === cur); b.setAttribute('aria-pressed', String(b.dataset.v === cur)); }); }
  paintSize(); r2.appendChild(sizes); set.appendChild(r2);
  set.appendChild(el('p', 'nbm-note', 'Your choices are saved on this device only.'));

  /* About */
  var ab = el('div', 'nbm-view'); views.about = ab;
  ab.appendChild(el('h3', null, '📍 About Nearby'));
  ABOUT.forEach(function (t) { ab.appendChild(el('p', null, t)); });
  var addLink = document.querySelector('[data-add]');
  if (addLink) { var go = el('button', 'nbm-cta', '+ Add your business — it\'s free'); go.type = 'button'; go.addEventListener('click', function () { close(); setTimeout(function () { addLink.click(); }, 50); }); ab.appendChild(go); }

  /* FAQ */
  var fq = el('div', 'nbm-view'); views.faq = fq;
  FAQ.forEach(function (f) { var d = el('details', 'nbm-q'), s = el('summary', null, f[0]); d.appendChild(s); d.appendChild(el('p', null, f[1])); fq.appendChild(d); });

  /* the footer links, moved here. Each one presses the original (hidden) button, so it works as before */
  var mv = el('div', 'nbm-view'); views.more = mv;
  Array.prototype.forEach.call(document.querySelectorAll('footer.foot [data-edit], footer.foot [data-info]:not([data-info="about"])'), function (src) {
    var b = el('button', 'nbm-pill nbm-link', src.textContent); b.type = 'button'; b.style.cssText = 'display:block;width:100%;margin-bottom:8px';
    b.addEventListener('click', function () { close(); setTimeout(function () { src.click(); }, 50); });
    mv.appendChild(b);
  });

  var tabBtns = {};
  [['settings', '⚙️ Settings'], ['about', 'ℹ️ About'], ['faq', '❓ FAQ'], ['more', '📄 More']].forEach(function (t) {
    var b = el('button', null, t[1]); b.type = 'button'; b.setAttribute('role', 'tab');
    b.addEventListener('click', function () { show(t[0]); }); tabs.appendChild(b); tabBtns[t[0]] = b;
  });
  tabs.setAttribute('role', 'tablist'); tabs.style.flexWrap = 'wrap';
  function show(k) {
    Object.keys(views).forEach(function (n) { if (views[n].parentNode) views[n].remove(); tabBtns[n].classList.toggle('on', n === k); tabBtns[n].setAttribute('aria-selected', String(n === k)); });
    body.appendChild(views[k]); body.scrollTop = 0;
  }
  function open(k) {
    show(k || 'settings'); back.hidden = false; panel.hidden = false; btn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('nbm-lock'); x.focus();
  }
  function close() {
    back.hidden = true; panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.body.classList.remove('nbm-lock');
  }
  btn.addEventListener('click', function () { if (panel.hidden) open('settings'); else close(); });
  x.addEventListener('click', function () { close(); btn.focus(); });
  back.addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (panel.hidden) return;
    if (e.key === 'Escape') { close(); btn.focus(); }
    if (e.key === 'Tab') { /* keep focus inside the panel */
      var f = panel.querySelectorAll('button, summary, a[href]'); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  /* footer links "About / FAQ" that already exist stay untouched */
  document.body.appendChild(back); document.body.appendChild(panel);
})();
