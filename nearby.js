'use strict';
/* Nearby — simple version. Businesses are stored in a shared Supabase database. */
const SUPABASE_URL = 'https://tqfcvfdhpqfzlwvlrirv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_20ZNxQOhGsA4_nq_PlsxEg_b9YmI1NK'; // public (publishable) key — safe in the browser

const CATEGORIES = ['Electrical','Plumbing','Auto mechanic','Phone repair','Computer repair & IT','Carpentry','Construction','Welding & metalwork','Painting','Cleaning','Tailoring','Tutoring','Photography & video','Beauty & barber','Furniture','Appliance repair','Moving & transport','Gardening','Catering & food','Freelance & professional','Other'];
const CITIES = ['Addis Ababa','Adama','Bishoftu','Hawassa','Jimma','Bahir Dar','Dire Dawa','Mekelle','Harar','Woliso','Shashamane','Gondar','Dessie','Debre Birhan','Ambo','Nekemte','Arba Minch','Hosaena','Jijiga','Asella'];
const REVIEWED = 'nearby_reviewed_v2'; // only remembers, in this browser, which businesses you reviewed
const PAGE = 9;

const $ = (s) => document.querySelector(s);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast('Could not save (browser storage is full or blocked).'); return false; } };
let businesses = [];
let loadError = '';

async function api(path, opts = {}) {
  const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    ...opts,
    headers: { apikey: SUPABASE_KEY, ...(SUPABASE_KEY.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + SUPABASE_KEY }), 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error((await res.text()) || res.status);
  return res.status === 201 && opts.headers?.Prefer === 'return=minimal' ? null : res.json();
}
const fromRow = (r) => ({ id: r.id, name: r.name, category: r.category, city: r.city, area: r.area || '', phone: r.phone, whatsapp: r.whatsapp || null,
  description: r.description || '', skills: r.skills || [], price: r.price || '', created: new Date(r.created_at).getTime(),
  reviews: (r.reviews || []).map((x) => ({ rating: x.rating, comment: x.comment || '', date: new Date(x.created_at).getTime() })) });
async function loadBusinesses() {
  try {
    const rows = await api('businesses?select=*,reviews(rating,comment,created_at)&order=created_at.desc&limit=1000');
    businesses = rows.map(fromRow); loadError = '';
  } catch (e) { loadError = String(e.message).slice(0, 200); }
  refreshCities(); render();
}
let shown = PAGE;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2800); }
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v); }
  kids.flat().forEach((c) => n.append(c?.nodeType ? c : document.createTextNode(c === false || c == null ? '' : c)));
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

const hue = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
function card(b) {
  const wa = b.whatsapp || b.phone;
  return el('article', { class: 'card' },
    el('div', { class: 'chead' },
      el('div', { class: 'avatar', style: '--h:' + hue(b.name), 'aria-hidden': 'true' }, b.name.trim().charAt(0).toUpperCase()),
      el('div', {}, el('h3', {}, el('button', { onclick: () => openDetail(b.id) }, b.name)),
        el('div', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')))),
    el('div', {}, el('span', { class: 'tag' }, b.category), b.sample && el('span', { class: 'tag sample' }, 'Sample')),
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
  $('#emptyText').textContent = loadError ? 'Could not load businesses. Reason: ' + loadError : businesses.length === 0 ? 'No businesses have been added yet. Be the first — add yours!' : 'Try a different word or clear the filters.';
  $('#clear').hidden = !hasFilter;
  $('#more').hidden = list.length <= shown;
}

/* ---------- details + reviews ---------- */
function openDetail(id) {
  const b = businesses.find((x) => x.id === id); if (!b) return;
  const d = $('#detail'), reviewed = read(REVIEWED, []).includes(id);
  let rating = 0;
  const err = el('p', { class: 'error', role: 'alert' });
  const comment = el('textarea', { rows: 2, maxlength: 300, placeholder: 'Write about your experience (optional)' });
  const rateRow = el('div', { class: 'rate', role: 'radiogroup', 'aria-label': 'Your rating' });
  for (let i = 1; i <= 5; i++) rateRow.append(el('button', { type: 'button', 'aria-label': i + ' stars', onclick: () => { rating = i; [...rateRow.children].forEach((c, j) => c.classList.toggle('on', j < i)); } }, '★'));
  const reviewForm = reviewed
    ? el('p', { class: 'meta' }, 'You already reviewed this business. Thank you!')
    : el('div', {}, el('h3', {}, 'Leave a review'), rateRow, comment, err,
        el('button', { class: 'btn', onclick: async (ev) => {
          if (!rating) { err.textContent = 'Please choose 1 to 5 stars.'; return; }
          const btn = ev.currentTarget; btn.disabled = true; err.textContent = '';
          try {
            await api('reviews', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ business_id: id, rating, comment: comment.value.trim().slice(0, 300) }) });
            write(REVIEWED, [...read(REVIEWED, []), id]);
            b.reviews.unshift({ rating, comment: comment.value.trim().slice(0, 300), date: Date.now() });
            toast('Thanks for your review!'); render(); openDetail(id);
          } catch (ex) { err.textContent = 'Could not save your review. Reason: ' + String(ex.message).slice(0, 220); btn.disabled = false; }
        } }, 'Submit review'));
  d.replaceChildren(...[
    el('div', { class: 'dhead' }, el('h2', {}, b.name), el('button', { class: 'x', 'aria-label': 'Close', onclick: () => d.close() }, '×')),
    el('div', {}, el('span', { class: 'tag' }, b.category), b.sample && el('span', { class: 'tag sample' }, 'Sample')),
    el('p', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')),
    starsEl(b),
    el('p', {}, b.description),
    b.skills?.length > 0 && el('p', {}, ...b.skills.map((s) => el('span', { class: 'tag' }, s))),
    b.price && el('p', {}, '💰 ' + b.price),
    el('p', { class: 'meta' }, '📞 ' + prettyPhone(b.phone) + ' · Listed ' + new Date(b.created).toLocaleDateString()),
    el('div', { class: 'actions' },
      el('a', { class: 'btn', href: 'tel:' + b.phone }, '📞 Call'),
      el('a', { class: 'btn wa', href: 'https://wa.me/' + (b.whatsapp || b.phone).replace('+', ''), target: '_blank', rel: 'noopener' }, 'WhatsApp')),
    el('h3', {}, 'Reviews'),
    ...(b.reviews?.length ? b.reviews.map((r) => el('div', { class: 'review' }, el('div', { class: 'stars' }, '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)), r.comment && el('p', {}, r.comment), el('p', { class: 'meta' }, new Date(r.date).toLocaleDateString()))) : [el('p', { class: 'meta' }, 'No reviews yet.')]),
    reviewForm].filter(Boolean));
  if (!d.open) d.showModal();
}

/* ---------- add business ---------- */
async function addBusiness(e) {
  e.preventDefault();
  const form = e.target, f = new FormData(form), v = (k) => String(f.get(k) || '').trim(), err = $('#addError');
  const phone = normalizePhone(v('phone')), wa = v('whatsapp') ? normalizePhone(v('whatsapp')) : null;
  const fail = (m) => { err.textContent = m; };
  if (v('name').length < 2) return fail('Please enter the business name.');
  if (!v('category')) return fail('Please choose a category.');
  if (v('city').length < 2) return fail('Please enter the city.');
  if (!phone) return fail('Please enter a valid phone number, e.g. 0911 23 45 67.');
  if (v('whatsapp') && !wa) return fail('The WhatsApp number is not valid.');
  if (v('description').length < 15) return fail('Please describe your service (at least 15 characters).');
  if (businesses.some((b) => b.phone === phone && b.name.toLowerCase() === v('name').toLowerCase())) return fail('This business is already listed.');
  const btn = form.querySelector('[type=submit]'); if (btn) btn.disabled = true; err.textContent = '';
  try {
    await api('businesses', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
      name: v('name').slice(0, 80), category: v('category'), city: v('city').slice(0, 40), area: v('area').slice(0, 60), phone, whatsapp: wa,
      description: v('description').slice(0, 500), skills: v('skills').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 10), price: v('price').slice(0, 60) }) });
    form.reset(); $('#addDialog').close(); toast('Your business is listed!'); await loadBusinesses();
  } catch (ex) { fail('Could not save your business. Reason: ' + String(ex.message).slice(0, 220)); }
  finally { if (btn) btn.disabled = false; }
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
  $('#chips').append(...['Electrical','Plumbing','Auto mechanic','Phone repair','Tutoring','Cleaning','Tailoring'].map((c) => el('button', { type: 'button', onclick: (ev) => {
    const on = $('#category').value === c; $('#category').value = on ? '' : c;
    document.querySelectorAll('#chips button').forEach((x) => x.classList.remove('on')); if (!on) ev.currentTarget.classList.add('on');
    shown = PAGE; render(); } }, c)));
  let t; const again = () => { clearTimeout(t); t = setTimeout(() => { shown = PAGE; render(); }, 200); };
  ['#q', '#city'].forEach((s) => $(s).addEventListener('input', again));
  ['#category', '#sort'].forEach((s) => $(s).addEventListener('change', () => { shown = PAGE; render(); }));
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); shown = PAGE; render(); });
  $('#clear').addEventListener('click', () => { $('#q').value = ''; $('#category').value = ''; $('#city').value = ''; render(); });
  $('#more').addEventListener('click', () => { shown += PAGE; render(); });
  ['#openAdd', '#addFromEmpty'].forEach((s) => $(s).addEventListener('click', () => $('#addDialog').showModal()));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  $('#addForm').addEventListener('submit', addBusiness);
  render();
  loadBusinesses();
}
init();
