'use strict';
/* Nearby — shared directory backed by Supabase (public, read/insert only; see SQL setup). */
const SUPABASE_URL = 'https://tqfcvfdhpqfzlwvlrirv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_20ZNxQOhGsA4_nq_PlsxEg_b9YmI1NK'; // publishable key: safe in the browser
const CONTACT_PHONE = '';     // optional: your public contact number, e.g. '+2519XXXXXXXX'
const CONTACT_FACEBOOK = '';  // optional: your Facebook page address, e.g. 'https://facebook.com/yourpage'
const CATEGORIES = [['Electrical','⚡'],['Plumbing','🚰'],['Auto mechanic','🔧'],['Phone repair','📱'],['Computer repair & IT','💻'],['Carpentry','🪚'],['Construction','🏗️'],['Welding & metalwork','🛠️'],['Painting','🎨'],['Cleaning','🧹'],['Tailoring','🧵'],['Tutoring','📚'],['Photography & video','📷'],['Beauty & barber','💈'],['Furniture','🛋️'],['Appliance repair','🔌'],['Moving & transport','🚚'],['Gardening','🌿'],['Catering & food','🍲'],['Freelance & professional','💼'],['Other','✨']];
const CITIES = ['Addis Ababa','Adama','Bishoftu','Hawassa','Jimma','Bahir Dar','Dire Dawa','Mekelle','Harar','Woliso','Shashamane','Gondar','Dessie','Debre Birhan','Ambo','Nekemte','Arba Minch','Hosaena','Jijiga','Asella'];
const PAGE = 12, REVIEWED = 'nearby_reviewed_v2', POSTS = 'nearby_posts_v1';
let COLS = 'id,name,category,city,area,phone,whatsapp,description,skills,price,created_at,avg_rating,review_count,photo';
const SORTS = { new: 'created_at.desc', rating: 'avg_rating.desc,review_count.desc', reviews: 'review_count.desc', name: 'name.asc' };
const INFO = {
  about: ['About Nearby', ['Nearby is a free directory that helps people in Ethiopia find skilled local professionals and contact them directly by phone or WhatsApp.', 'Anyone can list their service for free. Customers can leave honest reviews. Nearby does not take payments and is not a party to any agreement between a customer and a professional.']],
  safety: ['Safety tips', ['Read the reviews and ask to see previous work.', 'Agree on the price and the work before it starts.', 'Avoid paying in advance. Pay when the work is done to your satisfaction.', 'Meet in a public place or have someone with you when possible.', 'See something wrong? Open the listing and tap “Report this listing”.']],
  terms: ['Terms of use', ['Nearby is provided free and “as is”. Listings and reviews are written by users, not by Nearby, and Nearby does not verify or guarantee them.', 'You agree to post only true information about services you really offer, and honest reviews of work you really received. Fake, abusive, illegal or misleading content may be removed without notice.', 'Nearby is not responsible for the quality, safety, price or outcome of any service, or for any loss arising from dealing with a listed person. Always take care.']],
  privacy: ['Privacy', ['When you add a business, the details you enter (name, category, city, area, phone, WhatsApp, skills, description, price) become public on this website. Do not enter anything you want to keep private.', 'Reviews and reports are anonymous. Nearby has no user accounts and does not sell your data. This site remembers a few small things in your browser (for example which businesses you reviewed) to prevent repeat reviews.', 'To remove a listing, contact the site owner.']],
};

const $ = (s) => document.querySelector(s);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: ignore */ } };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 3200); }
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v); }
  kids.flat().forEach((c) => { if (c === false || c == null) return; n.append(c.nodeType ? c : document.createTextNode(c)); });
  return n;
}

/* ---------- database access ---------- */
async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(SUPABASE_URL + '/rest/v1/' + path, { ...opts, headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  } catch { throw new Error('Could not reach the server. Please check your internet connection.'); }
  if (!res.ok) {
    let m = '';
    try { const j = await res.json(); m = j.code === 'P0001' ? j.message : j.code === '23505' ? 'This business is already listed.' : j.code === '23514' ? 'Some details are not valid. Please check the form.' : ''; } catch { /* ignore */ }
    throw Object.assign(new Error(m || 'Something went wrong. Please try again in a moment.'), { status: res.status });
  }
  const range = res.headers.get('content-range'), total = range && /\/(\d+)$/.exec(range);
  return { data: res.status === 204 || opts.headers?.Prefer === 'return=minimal' ? null : await res.json(), count: total ? +total[1] : null };
}

/* ---------- phone numbers ---------- */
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
const prettyPhone = (p) => { const m = /^\+251(\d{2})(\d{3})(\d{4})$/.exec(p); return m ? `+251 ${m[1]} ${m[2]} ${m[3]}` : p; };
const safePhone = (p) => (/^\+[1-9]\d{7,14}$/.test(p) ? p : null); // never build a link from unexpected text

/* ---------- state ---------- */
let items = [], total = null, more = false, loading = false, loadErr = '', seq = 0;
const clean = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim();
const hasFilter = () => !!($('#q').value.trim() || $('#category').value || $('#city').value.trim());

function buildQuery(offset) {
  const p = new URLSearchParams();
  p.set('select', COLS);
  const cat = $('#category').value; if (cat) p.set('category', 'eq.' + cat);
  const city = clean($('#city').value); if (city) p.set('or', `(city.ilike.*${city}*,area.ilike.*${city}*)`);
  clean($('#q').value).split(' ').filter(Boolean).slice(0, 6).forEach((w) => p.append('search_text', `ilike.*${w}*`));
  p.set('order', SORTS[$('#sort').value] || SORTS.new);
  p.set('limit', PAGE); p.set('offset', offset);
  return p.toString();
}
async function load(reset) {
  const my = ++seq;
  if (reset) { items = []; total = null; more = false; }
  loading = true; loadErr = ''; render();
  try {
    const { data, count } = await api('directory?' + buildQuery(reset ? 0 : items.length), { headers: reset ? { Prefer: 'count=exact' } : {} });
    if (my !== seq) return;
    items = reset ? data : [...items, ...data];
    if (count != null) total = count;
    more = total != null ? items.length < total : data.length === PAGE;
  } catch (e) {
    if (my !== seq) return;
    if (e.status === 400 && COLS.includes(',photo')) { COLS = COLS.replace(',photo', ''); loading = false; return load(reset); } // photos not set up in the database yet
    loadErr = e.message;
  }
  loading = false; render();
}

/* ---------- display ---------- */
const hue = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const PHOTO_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
const photoUrl = (p) => (PHOTO_RE.test(p || '') ? `${SUPABASE_URL}/storage/v1/object/public/avatars/${p}` : null);
function avatar(name, photo) {
  const a = el('div', { class: 'avatar', 'aria-hidden': 'true' }, name.trim().charAt(0).toUpperCase());
  a.style.setProperty('--h', hue(name));
  const u = photoUrl(photo);
  if (u) { const img = el('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' }); img.addEventListener('error', () => img.remove()); a.append(img); }
  return a;
}
function starsEl(b) {
  const n = b.review_count, avg = Number(b.avg_rating);
  if (!n) return el('span', { class: 'meta' }, 'No reviews yet');
  const full = Math.round(avg);
  return el('span', { class: 'stars', 'aria-label': `${avg.toFixed(1)} out of 5` }, '★'.repeat(full) + '☆'.repeat(5 - full), ' ', el('small', {}, `${avg.toFixed(1)} (${n})`));
}
const waLink = (b) => { const w = safePhone(b.whatsapp) || safePhone(b.phone); return w ? 'https://wa.me/' + w.slice(1) : null; };
function actions(b) {
  const tel = safePhone(b.phone), wa = waLink(b);
  return el('div', { class: 'actions' }, tel && el('a', { class: 'btn', href: 'tel:' + tel }, '📞 Call'), wa && el('a', { class: 'btn wa', href: wa, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'));
}
/* ---------- sharing one listing ---------- */
const shareUrl = (b) => location.origin + location.pathname + '#b=' + b.id;
const shareText = (b) => `${b.name} — ${b.category} in ${[b.area, b.city].filter(Boolean).join(', ')} (Nearby)`;
async function nativeShare(b) {
  const url = shareUrl(b);
  try {
    if (navigator.share) { await navigator.share({ title: b.name, text: shareText(b), url }); return; }
    await navigator.clipboard.writeText(url); toast('Link copied. Paste it anywhere to share!');
  } catch { /* cancelled */ }
}
function shareRow(b) {
  const url = shareUrl(b), text = shareText(b), ext = { target: '_blank', rel: 'noopener noreferrer' };
  return el('div', { class: 'shares' }, el('span', { class: 'meta' }, 'Share this listing:'),
    el('a', { class: 'btn light sm', href: 'https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), ...ext }, 'WhatsApp'),
    el('a', { class: 'btn light sm', href: 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text), ...ext }, 'Telegram'),
    el('button', { type: 'button', class: 'btn light sm', onclick: async () => { try { await navigator.clipboard.writeText(url); toast('Link copied!'); } catch { toast(url); } } }, 'Copy link'));
}
async function openFromHash() {
  const m = /^#b=([0-9a-f-]{36})$/i.exec(location.hash);
  if (!m) return;
  try {
    const { data } = await api('directory?select=' + COLS + '&id=eq.' + m[1]);
    if (data[0]) openDetail(data[0]); else toast('That listing is no longer available.');
  } catch { /* ignore */ }
}

function card(b) {
  const d = b.description || '';
  return el('article', { class: 'card', onclick: (e) => { if (!e.target.closest('a')) openDetail(b); } },
    el('div', { class: 'chead' }, avatar(b.name, b.photo),
      el('div', {}, el('h3', {}, el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); openDetail(b); } }, b.name)), el('div', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', '))),
      el('button', { type: 'button', class: 'cshare', 'aria-label': 'Share ' + b.name, title: 'Share', onclick: (e) => { e.stopPropagation(); nativeShare(b); } }, '↗')),
    el('div', {}, el('span', { class: 'tag' }, b.category)), starsEl(b),
    el('p', { class: 'desc' }, d.length > 130 ? d.slice(0, 130) + '…' : d),
    b.price && el('div', { class: 'meta' }, '💰 ' + b.price), actions(b));
}
const skeleton = () => el('div', { class: 'card sk', 'aria-hidden': 'true' }, el('div', { class: 'skl w60' }), el('div', { class: 'skl w40' }), el('div', { class: 'skl' }), el('div', { class: 'skl w80' }));

function render() {
  const f = hasFilter();
  $('#browse').hidden = f; $('#clearTop').hidden = !f;
  $('#resultsH').textContent = f ? 'Results' : 'Latest businesses';
  $('#results').replaceChildren(...items.map(card), ...(loading ? Array.from({ length: items.length ? 3 : 6 }, skeleton) : []));
  $('#count').textContent = !loading && total != null && !loadErr ? `${total} business${total === 1 ? '' : 'es'}` : '';
  const empty = !loading && items.length === 0;
  $('#empty').hidden = !empty;
  if (empty) {
    $('#emptyTitle').textContent = loadErr ? 'Something went wrong' : f ? 'No businesses found' : 'No businesses yet';
    $('#emptyText').textContent = loadErr || (f ? 'Try a different word, or clear the filters. If you offer this service, add your business for free.' : 'Be the first to add your business!');
    $('#clear').textContent = loadErr ? 'Try again' : 'Clear filters';
    $('#clear').hidden = !loadErr && !f;
  }
  $('#more').hidden = !more || loading;
}

/* ---------- details, reviews, report ---------- */
async function openDetail(b) {
  const d = $('#detail'); let rating = 0;
  const revBox = el('div', {}, el('p', { class: 'meta' }, 'Loading reviews…'));
  const err = el('p', { class: 'error', role: 'alert' });
  const comment = el('textarea', { rows: 2, maxlength: 300, placeholder: 'Write about your experience (optional)' });
  const rateRow = el('div', { class: 'rate', role: 'radiogroup', 'aria-label': 'Your rating' });
  for (let i = 1; i <= 5; i++) rateRow.append(el('button', { type: 'button', 'aria-label': i + ' stars', onclick: () => { rating = i; [...rateRow.children].forEach((c, j) => c.classList.toggle('on', j < i)); } }, '★'));
  const reviewed = read(REVIEWED, []).includes(b.id);
  const reviewForm = reviewed ? el('p', { class: 'meta' }, 'You already reviewed this business. Thank you!') : el('div', {}, el('h3', {}, 'Leave a review'), rateRow, comment, err,
    el('button', { type: 'button', class: 'btn', onclick: async (ev) => {
      if (!rating) { err.textContent = 'Please choose 1 to 5 stars.'; return; }
      const btn = ev.currentTarget; btn.disabled = true; err.textContent = '';
      try {
        await api('reviews', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ business_id: b.id, rating, comment: comment.value.trim().slice(0, 300) }) });
        write(REVIEWED, [...read(REVIEWED, []), b.id]);
        const n = b.review_count; b.avg_rating = (Number(b.avg_rating) * n + rating) / (n + 1); b.review_count = n + 1;
        toast('Thanks for your review!'); render(); openDetail(b);
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    } }, 'Submit review'));
  const reason = el('select', { 'aria-label': 'Reason' }, ...[['scam', 'Scam or fake'], ['wrong_number', 'Wrong phone number'], ['inappropriate', 'Inappropriate content'], ['other', 'Other']].map(([v, t]) => el('option', { value: v }, t)));
  const report = el('details', { class: 'report' }, el('summary', {}, 'Report this listing'), reason,
    el('button', { type: 'button', class: 'btn light', onclick: async (ev) => {
      ev.currentTarget.disabled = true;
      try { await api('reports', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ business_id: b.id, reason: reason.value }) }); toast('Thank you. We will review this listing.'); report.open = false; }
      catch (ex) { toast(ex.message); ev.currentTarget.disabled = false; }
    } }, 'Send report'));
  d.replaceChildren(
    el('div', { class: 'dhead' }, el('div', { class: 'chead' }, avatar(b.name, b.photo), el('h2', {}, b.name)), el('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => d.close() }, '×')),
    el('div', {}, el('span', { class: 'tag' }, b.category)),
    el('p', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')), starsEl(b),
    el('p', {}, b.description),
    b.skills?.length > 0 && el('p', {}, ...b.skills.map((s) => el('span', { class: 'tag' }, s))),
    b.price && el('p', {}, '💰 ' + b.price),
    el('p', { class: 'meta' }, '📞 ' + prettyPhone(b.phone) + ' · Listed ' + new Date(b.created_at).toLocaleDateString()),
    actions(b), shareRow(b),
    el('p', { class: 'safe' }, '🛡 Stay safe: check reviews, agree on the price first and avoid paying in advance.'),
    el('h3', {}, 'Reviews'), revBox, reviewForm, report);
  if (!d.open) d.showModal();
  try {
    const { data } = await api(`reviews?business_id=eq.${encodeURIComponent(b.id)}&select=rating,comment,created_at&order=created_at.desc&limit=30`);
    revBox.replaceChildren(...(data.length ? data.map((r) => el('div', { class: 'review' }, el('div', { class: 'stars' }, '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)), r.comment && el('p', {}, r.comment), el('p', { class: 'meta' }, new Date(r.created_at).toLocaleDateString()))) : [el('p', { class: 'meta' }, 'No reviews yet.')]));
  } catch { revBox.replaceChildren(el('p', { class: 'meta' }, 'Could not load reviews.')); }
}

/* ---------- profile photo (shrunk in the browser before upload) ---------- */
let photoBlob = null;
async function shrinkPhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Please choose a JPG, PNG or WebP photo.');
  if (file.size > 15e6) throw new Error('That photo is too large. Please choose one under 15 MB.');
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('Could not read this photo. Please try another one.'); }
  const S = 360, side = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, S, S);
  if (bmp.close) bmp.close();
  const toBlob = (q) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
  let blob = await toBlob(0.82); if (blob && blob.size > 140000) blob = await toBlob(0.6);
  if (!blob || blob.size > 150000) throw new Error('Could not shrink this photo. Please try another one.');
  return { blob, preview: c.toDataURL('image/jpeg', 0.7) };
}
async function uploadPhoto(blob) {
  const name = crypto.randomUUID() + '.jpg';
  let res;
  try { res = await fetch(SUPABASE_URL + '/storage/v1/object/avatars/' + name, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'image/jpeg' }, body: blob }); }
  catch { throw new Error('Could not upload the photo. Please check your internet connection.'); }
  if (!res.ok) {
    let why = ''; try { const j = await res.json(); why = String(j.message || j.error || '').slice(0, 120); } catch { /* ignore */ }
    throw new Error(`The photo could not be uploaded (code ${res.status}${why ? ': ' + why : ''}). You can remove it and list without a photo.`);
  }
  return name;
}
function resetPhoto() { photoBlob = null; $('#photo').value = ''; $('#photoPrev').replaceChildren('📷'); $('#photoClear').hidden = true; }

/* ---------- add business ---------- */
async function addBusiness(e) {
  e.preventDefault();
  const form = e.target, f = new FormData(form), v = (k) => String(f.get(k) || '').trim(), err = $('#addError');
  const fail = (m) => { err.textContent = m; };
  if (v('website')) { form.reset(); $('#addDialog').close(); return; } // honeypot: bots fill hidden fields
  const phone = normalizePhone(v('phone')), wa = v('whatsapp') ? normalizePhone(v('whatsapp')) : null;
  if (v('name').length < 2) return fail('Please enter the business name.');
  if (!v('category')) return fail('Please choose a category.');
  if (v('city').length < 2) return fail('Please enter the city.');
  if (!phone) return fail('Please enter a valid phone number, e.g. 0911 23 45 67.');
  if (v('whatsapp') && !wa) return fail('The WhatsApp number is not valid.');
  if (v('description').length < 15) return fail('Please describe your service (at least 15 characters).');
  const now = Date.now(), recent = read(POSTS, []).filter((t) => now - t < 864e5);
  if (recent.length >= 5) return fail('You have added several businesses today. Please try again tomorrow.');
  if (recent.some((t) => now - t < 20000)) return fail('Please wait a few seconds before adding another business.');
  const btn = form.querySelector('[type=submit]'); btn.disabled = true; err.textContent = '';
  try {
    const photo = photoBlob ? await uploadPhoto(photoBlob) : null;
    await api('businesses', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
      name: v('name').slice(0, 80), category: v('category'), city: v('city').slice(0, 40), area: v('area').slice(0, 60), phone, whatsapp: wa,
      description: v('description').slice(0, 500), skills: v('skills').split(',').map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 10), price: v('price').slice(0, 60), ...(photo ? { photo } : {}) }) });
    write(POSTS, [...recent, now]); form.reset(); $('#addDialog').close(); toast('Your business is listed!');
    $('#q').value = ''; $('#category').value = ''; $('#city').value = ''; $('#sort').value = 'new'; load(true); window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (ex) { fail(ex.message); } finally { btn.disabled = false; }
}

/* ---------- setup ---------- */
function showInfo(key) {
  const [title, paras] = INFO[key], d = $('#info');
  d.replaceChildren(el('div', { class: 'dhead' }, el('h2', {}, title), el('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => d.close() }, '×')), ...paras.map((p) => el('p', {}, p)));
  d.showModal();
}
async function share() {
  const url = location.href.split('#')[0];
  try { if (navigator.share) { await navigator.share({ title: 'Nearby — find local businesses', text: 'Find skilled professionals near you — free.', url }); return; } await navigator.clipboard.writeText(url); toast('Link copied. Paste it anywhere to share!'); } catch { /* cancelled */ }
}
function init() {
  const names = CATEGORIES.map((c) => c[0]);
  $('#category').append(...names.map((c) => el('option', { value: c }, c)));
  $('#addForm [name=category]').append(el('option', { value: '' }, 'Choose…'), ...names.map((c) => el('option', { value: c }, c)));
  $('#cities').replaceChildren(...CITIES.map((c) => el('option', { value: c })));
  $('#tiles').append(...CATEGORIES.slice(0, 20).map(([c, i]) => el('button', { type: 'button', class: 'tile', onclick: () => { $('#category').value = c; load(true); $('#resultsH').scrollIntoView({ behavior: 'smooth' }); } }, el('span', { 'aria-hidden': 'true' }, i), c)));
  let t; const again = () => { clearTimeout(t); t = setTimeout(() => load(true), 300); };
  ['#q', '#city'].forEach((s) => $(s).addEventListener('input', again));
  ['#category', '#sort'].forEach((s) => $(s).addEventListener('change', () => load(true)));
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(t); load(true); document.activeElement?.blur(); });
  const clearAll = () => { if (!loadErr) { $('#q').value = ''; $('#category').value = ''; $('#city').value = ''; } load(true); };
  $('#clear').addEventListener('click', clearAll); $('#clearTop').addEventListener('click', clearAll);
  $('#more').addEventListener('click', () => load(false));
  ['#openAdd', '#addFromEmpty'].forEach((s) => $(s).addEventListener('click', () => $('#addDialog').showModal()));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('[data-info]').forEach((b) => b.addEventListener('click', () => showInfo(b.dataset.info)));
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('#addForm').addEventListener('submit', addBusiness);
  $('#addForm').addEventListener('reset', () => setTimeout(resetPhoto));
  $('#photoClear').addEventListener('click', resetPhoto);
  $('#photo').addEventListener('change', async (e) => {
    const f = e.target.files[0], err = $('#addError'); if (!f) return resetPhoto();
    try {
      const { blob, preview } = await shrinkPhoto(f); photoBlob = blob; err.textContent = '';
      $('#photoPrev').replaceChildren(el('img', { src: preview, alt: 'Your photo preview' })); $('#photoClear').hidden = false;
    } catch (ex) { resetPhoto(); err.textContent = ex.message; }
  });
  $('#shareBtn').addEventListener('click', share);
  const cl = $('#contactLine');
  if (CONTACT_PHONE && safePhone(CONTACT_PHONE)) cl.append('Contact: ', el('a', { href: 'tel:' + CONTACT_PHONE }, prettyPhone(CONTACT_PHONE)), ' ');
  if (/^https:\/\/(www\.)?(facebook\.com|fb\.com)\//.test(CONTACT_FACEBOOK)) cl.append(el('a', { href: CONTACT_FACEBOOK, target: '_blank', rel: 'noopener noreferrer' }, 'Facebook'));
  load(true);
  openFromHash(); window.addEventListener('hashchange', openFromHash);
}
init();
