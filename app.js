'use strict';
/* Nearby — simple version. Data is stored in this browser (localStorage). */

const CATEGORIES = ['Electrical','Plumbing','Auto mechanic','Phone repair','Computer repair & IT','Carpentry','Construction','Welding & metalwork','Painting','Cleaning','Tailoring','Tutoring','Photography & video','Beauty & barber','Furniture','Appliance repair','Moving & transport','Gardening','Catering & food','Freelance & professional','Other'];
const CITIES = ['Addis Ababa','Adama','Bishoftu','Hawassa','Jimma','Bahir Dar','Dire Dawa','Mekelle','Harar','Woliso','Shashamane','Gondar','Dessie','Debre Birhan','Ambo','Nekemte','Arba Minch','Hosaena','Jijiga','Asella'];
const KEY = 'nearby_businesses_v1', MINE = 'nearby_mine_v1', REVIEWED = 'nearby_reviewed_v1';
const PAGE = 9;

const $ = (s) => document.querySelector(s);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast('Could not save (browser storage is full or blocked).'); return false; } };
let businesses = read(KEY, []);
let shown = PAGE;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2800); }
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v); }
  kids.flat().forEach((c) => n.append(c?.nodeType ? c : document.createTextNode(c ?? '')));
  return n;
}

/* ---------- phone numbers (Ethiopian + international) ---------- */
function normalizePhone(raw) {
  let v = String(raw || '').replace(/[\s\-().]/g, '');
  if (!v) return null;
  if (v.startsWith('00')) v = '+' + v.slice(2);
  if (!v.startsWith('+')) {
    if (/^251\d{9}$/.test(v)) v = '+' + v;
    else if (/^0[79]\d{8}$/.test(v)) v = '+251' + v.slice(1);
    else if (/^[79]\d{8}$/.test(v)) v = '+251' + v;
    else return null;
  }
  return /^\+[1-9]\d{7,14}$/.test(v) ? v : null;
}
function prettyPhone(p) { const m = /^\+251(\d{2})(\d{3})(\d{4})$/.exec(p); return m ? `+251 ${m[1]} ${m[2]} ${m[3]}` : p; }

/* ---------- ratings come from real reviews only ---------- */
function stats(b) { const r = b.reviews || []; return { n: r.length, avg: r.length ? r.reduce((s, x) => s + x.rating, 0) / r.length : 0 }; }
function starsEl(b) {
  const { n, avg } = stats(b);
  if (!n) return el('span', { class: 'meta' }, 'No reviews yet');
  const full = Math.round(avg);
  return el('span', { class: 'stars', 'aria-label': `${avg.toFixed(1)} out of 5` }, '★'.repeat(full) + '☆'.repeat(5 - full), ' ', el('small', {}, `${avg.toFixed(1)} (${n})`));
}

/* ---------- search ---------- */
function filtered() {
  const q = $('#q').value.trim().toLowerCase(), cat = $('#category').value, city = $('#city').value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  let list = businesses.filter((b) => {
    if (cat && b.category !== cat) return false;
    if (city && !b.city.toLowerCase().includes(city) && !(b.area || '').toLowerCase().includes(city)) return false;
    const hay = [b.name, b.category, b.city, b.area, b.description, (b.skills || []).join(' ')].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const s = $('#sort').value;
  list.sort((a, b) =>
    s === 'rating' ? stats(b).avg - stats(a).avg || stats(b).n - stats(a).n :
    s === 'reviews' ? stats(b).n - stats(a).n :
    s === 'name' ? a.name.localeCompare(b.name) : b.created - a.created);
  return list;
}

function card(b) {
  const wa = b.whatsapp || b.phone;
  return el('article', { class: 'card' },
    el('h3', {}, el('button', { onclick: () => openDetail(b.id) }, b.name)),
    el('div', {}, el('span', { class: 'tag' }, b.category), b.sample && el('span', { class: 'tag sample' }, 'Sample')),
    el('div', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')),
    starsEl(b),
    el('p', { class: 'desc' }, b.description.length > 130 ? b.description.slice(0, 130) + '…' : b.description),
    b.price && el('div', { class: 'meta' }, '💰 ' + b.price),
    el('div', { class: 'actions' },
      el('a', { class: 'btn', href: 'tel:' + b.phone }, '📞 Call'),
      el('a', { class: 'btn wa', href: 'https://wa.me/' + wa.replace('+', ''), target: '_blank', rel: 'noopener' }, 'WhatsApp'),
      el('button', { class: 'btn light', onclick: () => openDetail(b.id) }, 'Details')));
}

function render() {
  const list = filtered();
  $('#results').replaceChildren(...list.slice(0, shown).map(card));
  const hasFilter = $('#q').value || $('#category').value || $('#city').value;
  $('#count').textContent = list.length ? `${list.length} business${list.length === 1 ? '' : 'es'} found` : '';
  $('#empty').hidden = list.length > 0;
  $('#emptyText').textContent = businesses.length === 0 ? 'No businesses have been added yet. Be the first — add yours, or load sample data from the bottom of the page.' : 'Try a different word or clear the filters.';
  $('#clear').hidden = !hasFilter;
  $('#more').hidden = list.length <= shown;
}

/* ---------- details + reviews ---------- */
function openDetail(id) {
  const b = businesses.find((x) => x.id === id); if (!b) return;
  const d = $('#detail'), mine = read(MINE, []).includes(id), reviewed = read(REVIEWED, []).includes(id);
  let rating = 0;
  const err = el('p', { class: 'error', role: 'alert' });
  const comment = el('textarea', { rows: 2, maxlength: 400, placeholder: 'Write about your experience (optional)' });
  const rateRow = el('div', { class: 'rate', role: 'radiogroup', 'aria-label': 'Your rating' });
  for (let i = 1; i <= 5; i++) rateRow.append(el('button', { type: 'button', 'aria-label': i + ' stars', onclick: () => { rating = i; [...rateRow.children].forEach((c, j) => c.classList.toggle('on', j < i)); } }, '★'));
  const reviewForm = reviewed
    ? el('p', { class: 'meta' }, 'You already reviewed this business from this browser. Thank you!')
    : el('div', {}, el('h3', {}, 'Leave a review'), rateRow, comment, err,
        el('button', { class: 'btn', onclick: () => {
          if (!rating) { err.textContent = 'Please choose 1 to 5 stars.'; return; }
          b.reviews = b.reviews || [];
          b.reviews.unshift({ rating, comment: comment.value.trim().slice(0, 400), date: Date.now() });
          write(KEY, businesses); write(REVIEWED, [...read(REVIEWED, []), id]);
          toast('Thanks for your review!'); render(); openDetail(id);
        } }, 'Submit review'));
  d.replaceChildren(
    el('div', { class: 'dhead' }, el('h2', {}, b.name), el('button', { class: 'x', 'aria-label': 'Close', onclick: () => d.close() }, '×')),
    el('div', {}, el('span', { class: 'tag' }, b.category), b.sample && el('span', { class: 'tag sample' }, 'Sample')),
    el('p', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')),
    starsEl(b),
    el('p', {}, b.description),
    b.skills?.length && el('p', {}, ...b.skills.map((s) => el('span', { class: 'tag' }, s))),
    b.price && el('p', {}, '💰 ' + b.price),
    el('p', { class: 'meta' }, '📞 ' + prettyPhone(b.phone) + ' · Listed ' + new Date(b.created).toLocaleDateString()),
    el('div', { class: 'actions' },
      el('a', { class: 'btn', href: 'tel:' + b.phone }, '📞 Call'),
      el('a', { class: 'btn wa', href: 'https://wa.me/' + (b.whatsapp || b.phone).replace('+', ''), target: '_blank', rel: 'noopener' }, 'WhatsApp'),
      mine && el('button', { class: 'btn danger', onclick: () => { if (confirm('Delete this listing? This cannot be undone.')) { businesses = businesses.filter((x) => x.id !== id); write(KEY, businesses); d.close(); render(); toast('Listing deleted.'); } } }, 'Delete my listing')),
    el('h3', {}, 'Reviews'),
    ...(b.reviews?.length ? b.reviews.map((r) => el('div', { class: 'review' }, el('div', { class: 'stars' }, '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)), r.comment && el('p', {}, r.comment), el('p', { class: 'meta' }, new Date(r.date).toLocaleDateString()))) : [el('p', { class: 'meta' }, 'No reviews yet.')]),
    reviewForm);
  if (!d.open) d.showModal();
}

/* ---------- add business ---------- */
function addBusiness(e) {
  e.preventDefault();
  const f = new FormData(e.target), v = (k) => String(f.get(k) || '').trim(), err = $('#addError');
  const phone = normalizePhone(v('phone')), wa = v('whatsapp') ? normalizePhone(v('whatsapp')) : null;
  const fail = (m) => { err.textContent = m; };
  if (v('name').length < 2) return fail('Please enter the business name.');
  if (!v('category')) return fail('Please choose a category.');
  if (v('city').length < 2) return fail('Please enter the city.');
  if (!phone) return fail('Please enter a valid phone number, e.g. 0911 23 45 67.');
  if (v('whatsapp') && !wa) return fail('The WhatsApp number is not valid.');
  if (v('description').length < 15) return fail('Please describe your service (at least 15 characters).');
  if (businesses.some((b) => b.phone === phone && b.name.toLowerCase() === v('name').toLowerCase())) return fail('This business is already listed.');
  const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  businesses.unshift({ id, name: v('name'), category: v('category'), city: v('city'), area: v('area'), phone, whatsapp: wa, description: v('description'),
    skills: v('skills').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10), price: v('price'), created: Date.now(), reviews: [] });
  if (!write(KEY, businesses)) return;
  write(MINE, [...read(MINE, []), id]);
  e.target.reset(); err.textContent = ''; $('#addDialog').close(); toast('Your business is listed!'); refreshCities(); render();
}

/* ---------- sample data / export / import ---------- */
function loadSample() {
  if (businesses.some((b) => b.sample)) return toast('Sample businesses are already loaded.');
  const S = [
    ['Sample Electrician', 'Electrical', 'Adama', 'Geda', '+251911000001', 'house wiring, lighting', 'Sample listing: household wiring and repairs.', 'from 300 ETB'],
    ['Sample Plumber', 'Plumbing', 'Addis Ababa', 'Bole', '+251911000002', 'leak repair, water tanks', 'Sample listing: fixes leaks and installs water tanks.', 'negotiable'],
    ['Sample Phone Repair', 'Phone repair', 'Hawassa', 'Tabor', '+251911000003', 'screens, batteries', 'Sample listing: phone screen and battery replacement.', 'free estimate'],
    ['Sample Math Tutor', 'Tutoring', 'Bahir Dar', 'Sefene Selam', '+251911000004', 'mathematics, physics', 'Sample listing: private lessons for high-school students.', '200 ETB per hour'],
    ['Sample Carpenter', 'Carpentry', 'Jimma', 'Hermata', '+251911000005', 'doors, cabinets', 'Sample listing: doors, windows and cabinets.', ''],
    ['Sample Tailor', 'Tailoring', 'Dire Dawa', 'Sabian', '+251911000006', 'alterations, dresses', 'Sample listing: custom clothing and alterations.', ''],
  ].map(([name, category, city, area, phone, skills, description, price], i) => ({ id: 'sample' + i, sample: true, name, category, city, area, phone, whatsapp: null, skills: skills.split(', '), description, price, created: Date.now() - i * 1000, reviews: [] }));
  businesses = [...S, ...businesses]; write(KEY, businesses); refreshCities(); render(); toast('Sample businesses added (phone numbers are fake).');
}
function removeSample() { businesses = businesses.filter((b) => !b.sample); write(KEY, businesses); render(); toast('Sample businesses removed.'); }
function exportData() {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(businesses, null, 2)], { type: 'application/json' })), download: 'nearby-data.json' });
  document.body.append(a); a.click(); a.remove();
}
function importData(e) {
  const file = e.target.files[0]; if (!file) return;
  file.text().then((t) => {
    const data = JSON.parse(t); if (!Array.isArray(data)) throw 0;
    const ids = new Set(businesses.map((b) => b.id)), ok = data.filter((b) => b && b.id && b.name && normalizePhone(b.phone) && !ids.has(b.id));
    businesses = [...ok, ...businesses]; write(KEY, businesses); refreshCities(); render(); toast(`${ok.length} business(es) imported.`);
  }).catch(() => toast('That file is not a valid Nearby data file.')).finally(() => { e.target.value = ''; });
}

/* ---------- setup ---------- */
function refreshCities() {
  const all = [...new Set([...CITIES, ...businesses.map((b) => b.city)])].sort();
  $('#cities').replaceChildren(...all.map((c) => el('option', { value: c })));
}
function init() {
  $('#category').append(...CATEGORIES.map((c) => el('option', { value: c }, c)));
  const sel = $('#addForm [name=category]'); sel.append(el('option', { value: '' }, 'Choose…'), ...CATEGORIES.map((c) => el('option', { value: c }, c)));
  refreshCities();
  let t; const again = () => { clearTimeout(t); t = setTimeout(() => { shown = PAGE; render(); }, 200); };
  ['#q', '#city'].forEach((s) => $(s).addEventListener('input', again));
  ['#category', '#sort'].forEach((s) => $(s).addEventListener('change', () => { shown = PAGE; render(); }));
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); shown = PAGE; render(); });
  $('#clear').addEventListener('click', () => { $('#q').value = ''; $('#category').value = ''; $('#city').value = ''; render(); });
  $('#more').addEventListener('click', () => { shown += PAGE; render(); });
  ['#openAdd', '#addFromEmpty'].forEach((s) => $(s).addEventListener('click', () => $('#addDialog').showModal()));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  $('#addForm').addEventListener('submit', addBusiness);
  $('#loadSample').addEventListener('click', loadSample);
  $('#removeSample').addEventListener('click', removeSample);
  $('#exportData').addEventListener('click', exportData);
  $('#importData').addEventListener('change', importData);
  if (location.protocol === 'file:') $('#storageNote').textContent += ' (You opened the file directly; use the same browser and keep opening the same file to see your data.)';
  render();
}
init();
