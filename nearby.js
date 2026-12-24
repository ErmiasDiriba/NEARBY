'use strict';
/* Nearby — shared directory backed by Supabase (public, read/insert only; see SQL setup). */
const SUPABASE_URL = 'https://tqfcvfdhpqfzlwvlrirv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_20ZNxQOhGsA4_nq_PlsxEg_b9YmI1NK'; // publishable key: safe in the browser
const CONTACT_PHONE = '';     // optional: your public contact number, e.g. '+2519XXXXXXXX'
const CONTACT_FACEBOOK = '';  // optional: your Facebook page address, e.g. 'https://facebook.com/yourpage'
const CATEGORIES = [['Electrical','⚡'],['Plumbing','🚰'],['Auto mechanic','🔧'],['Phone repair','📱'],['Computer repair & IT','💻'],['Carpentry','🪚'],['Construction','🏗️'],['Welding & metalwork','🛠️'],['Painting','🎨'],['Cleaning','🧹'],['Tailoring','🧵'],['Tutoring','📚'],['Photography & video','📷'],['Beauty & barber','💈'],['Furniture','🛋️'],['Appliance repair','🔌'],['Moving & transport','🚚'],['Gardening','🌿'],['Catering & food','🍲'],['Freelance & professional','💼'],['Other','✨']];
const CITIES = ['Addis Ababa','Adama','Bishoftu','Hawassa','Jimma','Bahir Dar','Dire Dawa','Mekelle','Harar','Woliso','Shashamane','Gondar','Dessie','Debre Birhan','Ambo','Nekemte','Arba Minch','Hosaena','Jijiga','Asella'];
const COLS = 'id,name,category,city,area,phone,whatsapp,description,skills,price,created_at,avg_rating,review_count';
const KEYS = 'nearby_keys_v1', ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAGE = 12, REVIEWED = 'nearby_reviewed_v2', POSTS = 'nearby_posts_v1';
const SORTS = { new: 'created_at.desc', rating: 'avg_rating.desc,review_count.desc', reviews: 'review_count.desc', name: 'name.asc' };
const INFO = {
  about: ['About Nearby', ['Nearby is a free directory that helps people in Ethiopia find skilled local professionals and contact them directly by phone or WhatsApp.', 'Anyone can list their service for free. Customers can leave honest reviews. Nearby does not take payments and is not a party to any agreement between a customer and a professional.']],
  safety: ['Safety tips', ['Read the reviews and ask to see previous work.', 'Agree on the price and the work before it starts.', 'Avoid paying in advance. Pay when the work is done to your satisfaction.', 'Meet in a public place or have someone with you when possible.', 'See something wrong? Open the listing and tap “Report this listing”.']],
  terms: ['Terms of use', ['Nearby is provided free and “as is”. Listings and reviews are written by users, not by Nearby, and Nearby does not verify or guarantee them.', 'You agree to post only true information about services you really offer, and honest reviews of work you really received. Fake, abusive, illegal or misleading content may be removed without notice.', 'Nearby is not responsible for the quality, safety, price or outcome of any service, or for any loss arising from dealing with a listed person. Always take care.']],
  privacy: ['Privacy', ['When you add a business, the details you enter (name, category, city, area, phone, WhatsApp, skills, description, price) become public on this website. Do not enter anything you want to keep private.', 'Reviews and reports are anonymous. Nearby has no user accounts and does not sell your data. This site remembers a few small things in your browser (for example which businesses you reviewed) to prevent repeat reviews.', 'When you add a business you receive a private edit code. Only that code lets you change or delete your listing, so keep it safe. We cannot recover a lost code.']],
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
  } catch { throw new Error(t('Could not reach the server. Please check your internet connection.')); }
  if (!res.ok) {
    let m = '';
    try { const j = await res.json(); m = j.code === 'P0001' ? j.message : j.code === '23505' ? t('This business is already listed.') : j.code === '23514' ? t('Some details are not valid. Please check the form.') : ''; } catch { /* ignore */ }
    throw new Error(t(m) || t('Something went wrong. Please try again in a moment.'));
  }
  const range = res.headers.get('content-range'), total = range && /\/(\d+)$/.exec(range);
  const txt = await res.text();
  return { data: txt ? JSON.parse(txt) : null, count: total ? +total[1] : null };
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

/* ---------- private edit codes (only a hash is stored on the server) ---------- */
const makeKey = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => ALPH[x & 31]).join('');
const normKey = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const fmtKey = (k) => k.match(/.{1,5}/g).join('-');
async function sha256hex(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
const savedKeys = () => read(KEYS, {});
let editing = null;

/* ---------- state ---------- */
let items = [], total = null, more = false, loading = false, loadErr = '', seq = 0;
const clean = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim();
const hasFilter = () => !!($('#category').value || $('#city').value.trim());

function buildQuery(offset) {
  const p = new URLSearchParams();
  p.set('select', COLS);
  const cat = $('#category').value; if (cat) p.set('category', 'eq.' + cat);
  const city = clean($('#city').value); if (city) p.set('or', `(city.ilike.*${city}*,area.ilike.*${city}*)`);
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
    loadPhotos(data);
  } catch (e) { if (my !== seq) return; loadErr = e.message; }
  loading = false; render();
}

/* ---------- display ---------- */
const hue = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
/* profile photos: file names live in the separate listing_photos table and are added to the letter avatars when loaded */
const PHOTO_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
const photoMap = {}; let photosOff = false;
function showPhoto(a) {
  const f = photoMap[a.dataset.bid];
  if (!f || !PHOTO_RE.test(f) || a.querySelector('img')) return;
  const img = el('img', { src: `${SUPABASE_URL}/storage/v1/object/public/avatars/${f}`, alt: '', loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.remove());
  a.append(img);
}
async function loadPhotos(rows) {
  if (photosOff) return;
  const ids = rows.map((b) => b.id).filter((id) => !(id in photoMap));
  if (!ids.length) return;
  ids.forEach((id) => { photoMap[id] = null; });
  try {
    const { data } = await api('listing_photos?select=business_id,photo&business_id=in.(' + ids.map(encodeURIComponent).join(',') + ')');
    data.forEach((r) => { photoMap[r.business_id] = r.photo; });
    document.querySelectorAll('.avatar[data-bid]').forEach(showPhoto);
  } catch { photosOff = true; ids.forEach((id) => { delete photoMap[id]; }); } // photos not set up yet: keep the letter avatars
}
function avatar(name, id) { const a = el('div', { class: 'avatar', 'aria-hidden': 'true', 'data-bid': id }, name.trim().charAt(0).toUpperCase()); a.style.setProperty('--h', hue(name)); showPhoto(a); return a; }
function starsEl(b) {
  const n = b.review_count, avg = Number(b.avg_rating);
  if (!n) return el('span', { class: 'meta' }, t('No reviews yet'));
  const full = Math.round(avg);
  return el('span', { class: t('stars'), 'aria-label': `${avg.toFixed(1)} ${t('out of 5')}` }, '★'.repeat(full) + '☆'.repeat(5 - full), ' ', el('small', {}, `${avg.toFixed(1)} (${n})`));
}
const waLink = (b) => { const w = safePhone(b.whatsapp) || safePhone(b.phone); return w ? 'https://wa.me/' + w.slice(1) : null; };
function actions(b) {
  const tel = safePhone(b.phone), wa = waLink(b);
  return el('div', { class: 'actions' }, tel && el('a', { class: 'btn', href: 'tel:' + tel }, t('📞 Call')), wa && el('a', { class: 'btn wa', href: wa, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'));
}
function card(b) {
  const d = b.description || '';
  return el('article', { class: 'card', onclick: (e) => { if (!e.target.closest('a')) openDetail(b); } },
    el('div', { class: 'chead' }, avatar(b.name, b.id),
      el('div', {}, el('h3', {}, el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); openDetail(b); } }, b.name)), el('div', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')))),
    el('div', {}, el('span', { class: 'tag' }, t(b.category))), starsEl(b),
    el('p', { class: 'desc' }, d.length > 130 ? d.slice(0, 130) + '…' : d),
    b.price && el('div', { class: 'meta' }, '💰 ' + b.price), actions(b));
}
const skeleton = () => el('div', { class: 'card sk', 'aria-hidden': 'true' }, el('div', { class: 'skl w60' }), el('div', { class: 'skl w40' }), el('div', { class: 'skl' }), el('div', { class: 'skl w80' }));

function render() {
  const f = hasFilter();
  $('#browse').hidden = f; $('#clearTop').hidden = !f;
  $('#resultsH').textContent = f ? t('Results') : t('Latest businesses');
  $('#results').replaceChildren(...items.map(card), ...(loading ? Array.from({ length: items.length ? 3 : 6 }, skeleton) : []));
  $('#count').textContent = !loading && total != null && !loadErr ? `${total} ${t(total === 1 ? 'business' : 'businesses')}` : '';
  const empty = !loading && items.length === 0;
  $('#empty').hidden = !empty;
  if (empty) {
    $('#emptyTitle').textContent = loadErr ? t('Something went wrong') : f ? t('No businesses found') : t('No businesses yet');
    $('#emptyText').textContent = loadErr || (f ? t('Try another service or city, or clear the filters. If you offer this service, add your business for free.') : t('Be the first to add your business!'));
    $('#clear').textContent = loadErr ? t('Try again') : t('Clear filters');
    $('#clear').hidden = !loadErr && !f;
  }
  $('#more').hidden = !more || loading;
}

/* ---------- details, reviews, report ---------- */
async function openDetail(b) {
  const d = $('#detail'); let rating = 0;
  const revBox = el('div', {}, el('p', { class: 'meta' }, t('Loading reviews…')));
  const err = el('p', { class: 'error', role: 'alert' });
  const comment = el('textarea', { rows: 2, maxlength: 300, placeholder: t('Write about your experience (optional)') });
  const rateRow = el('div', { class: 'rate', role: 'radiogroup', 'aria-label': t('Your rating') });
  for (let i = 1; i <= 5; i++) rateRow.append(el('button', { type: 'button', 'aria-label': i + ' ' + t('stars'), onclick: () => { rating = i; [...rateRow.children].forEach((c, j) => c.classList.toggle('on', j < i)); } }, '★'));
  const reviewed = read(REVIEWED, []).includes(b.id);
  const reviewForm = reviewed ? el('p', { class: 'meta' }, t('You already reviewed this business. Thank you!')) : el('div', {}, el('h3', {}, t('Leave a review')), rateRow, comment, err,
    el('button', { type: 'button', class: 'btn', onclick: async (ev) => {
      if (!rating) { err.textContent = t('Please choose 1 to 5 stars.'); return; }
      const btn = ev.currentTarget; btn.disabled = true; err.textContent = '';
      try {
        await api('reviews', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ business_id: b.id, rating, comment: comment.value.trim().slice(0, 300) }) });
        write(REVIEWED, [...read(REVIEWED, []), b.id]);
        const n = b.review_count; b.avg_rating = (Number(b.avg_rating) * n + rating) / (n + 1); b.review_count = n + 1;
        toast(t('Thanks for your review!')); render(); openDetail(b);
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    } }, t('Submit review')));
  const reason = el('select', { 'aria-label': t('Reason') }, ...[['scam', t('Scam or fake')], ['wrong_number', t('Wrong phone number')], ['inappropriate', t('Inappropriate content')], ['other', t('Other')]].map(([v, t]) => el('option', { value: v }, t)));
  const report = el('details', { class: 'report' }, el('summary', {}, t('Report this listing')), reason,
    el('button', { type: 'button', class: 'btn light', onclick: async (ev) => {
      ev.currentTarget.disabled = true;
      try { await api('reports', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ business_id: b.id, reason: reason.value }) }); toast(t('Thank you. We will review this listing.')); report.open = false; }
      catch (ex) { toast(ex.message); ev.currentTarget.disabled = false; }
    } }, t('Send report')));
  d.replaceChildren(
    el('div', { class: 'dhead' }, el('div', { class: 'chead' }, avatar(b.name, b.id), el('h2', {}, b.name)), el('button', { type: 'button', class: 'x', 'aria-label': t('Close'), onclick: () => d.close() }, '×')),
    el('div', {}, el('span', { class: 'tag' }, t(b.category))),
    el('p', { class: 'meta' }, '📍 ' + [b.area, b.city].filter(Boolean).join(', ')), starsEl(b),
    el('p', {}, b.description),
    b.skills?.length ? el('p', {}, ...b.skills.map((s) => el('span', { class: 'tag' }, s))) : '',
    b.price ? el('p', {}, '💰 ' + b.price) : '',
    el('p', { class: 'meta' }, '📞 ' + prettyPhone(b.phone) + ' · ' + t('Listed') + ' ' + new Date(b.created_at).toLocaleDateString()),
    actions(b),
    el('p', { class: 'safe' }, t('🛡 Stay safe: check reviews, agree on the price first and avoid paying in advance.')),
    el('h3', {}, t('Reviews')), revBox, reviewForm, ownerCtl(b, d), report);
  if (!d.open) d.showModal();
  try {
    const { data } = await api(`reviews?business_id=eq.${encodeURIComponent(b.id)}&select=rating,comment,created_at&order=created_at.desc&limit=30`);
    revBox.replaceChildren(...(data.length ? data.map((r) => el('div', { class: 'review' }, el('div', { class: t('stars') }, '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)), r.comment && el('p', {}, r.comment), el('p', { class: 'meta' }, new Date(r.created_at).toLocaleDateString()))) : [el('p', { class: 'meta' }, t('No reviews yet.'))]));
  } catch { revBox.replaceChildren(el('p', { class: 'meta' }, t('Could not load reviews.'))); }
}

function ownerCtl(b, d) {
  const key = savedKeys()[b.id];
  return key
    ? el('button', { type: 'button', class: 'btn light ownbtn', onclick: () => { d.close(); openAdd(b, key); } }, t('✏️ Edit my listing'))
    : el('button', { type: 'button', class: 'link ownlink', onclick: () => { d.close(); askCode(); } }, t('Own this listing? Edit it'));
}

/* ---------- add / edit business ---------- */
function openAdd(b, key) {
  const f = $('#addForm'); f.reset(); $('#addError').textContent = '';
  editing = b ? { id: b.id, key } : null;
  $('#addTitle').textContent = b ? t('Edit your business') : t('Add your business');
  $('#addNote').hidden = !!b; $('#addSubmit').textContent = b ? t('Save changes') : t('Publish listing'); $('#delBtn').hidden = !b; $('#photoBox').hidden = !!b;
  if (b) {
    const set = (k, v) => { f.elements[k].value = v ?? ''; };
    set('name', b.name); set('category', b.category); set('city', b.city); set('area', b.area); set('phone', b.phone); set('whatsapp', b.whatsapp);
    set('skills', (b.skills || []).join(', ')); set('description', b.description); set('price', b.price);
  }
  f.elements.description.dispatchEvent(new Event('input'));
  $('#addDialog').showModal();
}
function askCode() {
  const d = $('#info'), last = Object.values(savedKeys()).pop(), err = el('p', { class: 'error', role: 'alert' });
  const input = el('input', { placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': t('Edit code'), value: last ? fmtKey(last) : '' });
  const go = el('button', { type: 'submit', class: 'btn' }, t('Find my listing'));
  const form = el('form', { onsubmit: async (e) => {
    e.preventDefault(); const key = normKey(input.value); err.textContent = '';
    if (key.length !== 20) { err.textContent = t('The code has 20 letters and numbers.'); return; }
    go.disabled = true;
    try {
      const { data: id } = await api('rpc/find_listing', { method: 'POST', body: JSON.stringify({ p_key: key }) });
      if (!id) throw new Error(t('No listing found with this code. Check it and try again.'));
      const { data: rows } = await api(`directory?select=${COLS}&id=eq.${encodeURIComponent(id)}`);
      if (!rows.length) throw new Error(t('This listing is not available.'));
      d.close(); openAdd(rows[0], key);
    } catch (ex) { err.textContent = ex.message; go.disabled = false; }
  } }, el('label', {}, t('Your private edit code'), input), err, go);
  d.replaceChildren(el('div', { class: 'dhead' }, el('h2', {}, t('Edit your business')), el('button', { type: 'button', class: 'x', 'aria-label': t('Close'), onclick: () => d.close() }, '×')),
    el('p', {}, t('Enter the edit code you received when you added your business.')), form,
    el('p', { class: 'meta' }, t('Lost your code? We cannot recover it. Contact the site owner.')));
  d.showModal();
}
function showCode(key) {
  const d = $('#info'), code = fmtKey(key);
  d.replaceChildren(el('div', { class: 'dhead' }, el('h2', {}, t('Your business is live! 🎉')), el('button', { type: 'button', class: 'x', 'aria-label': t('Close'), onclick: () => d.close() }, '×')),
    el('p', {}, t('This is your private edit code. You will need it to change or delete your business later.')),
    el('div', { class: 'codebox' }, code),
    el('p', { class: 'safe' }, t('⚠️ Save it now: take a screenshot or send it to yourself on WhatsApp. It is the only way to edit your listing and we cannot recover it. Never share it with anyone.')),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn light', onclick: async () => { try { await navigator.clipboard.writeText(code); toast(t('Code copied')); } catch { toast(t('Select the code and copy it')); } } }, t('📋 Copy code')),
      el('a', { class: 'btn wa', target: '_blank', rel: 'noopener noreferrer', href: 'https://wa.me/?text=' + encodeURIComponent(t('My Nearby edit code:') + ' ' + code) }, t('Send to WhatsApp')),
      el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('Done'))));
  d.showModal();
}
async function deleteListing() {
  if (!editing || !confirm(t('Delete your business from Nearby? This cannot be undone.'))) return;
  const btn = $('#delBtn'); btn.disabled = true;
  try {
    await api('rpc/delete_business', { method: 'POST', body: JSON.stringify({ p_id: editing.id, p_key: editing.key }) });
    const k = savedKeys(); delete k[editing.id]; write(KEYS, k);
    $('#addDialog').close(); toast(t('Your business was deleted.')); load(true);
  } catch (ex) { $('#addError').textContent = ex.message; } finally { btn.disabled = false; }
}
/* ---------- profile photo (shrunk in the browser, then uploaded after the listing is created) ---------- */
let photoBlob = null;
async function shrinkPhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(t('Please choose a JPG, PNG or WebP photo.'));
  if (file.size > 15e6) throw new Error(t('That photo is too large. Please choose one under 15 MB.'));
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error(t('Could not read this photo. Please try another one.')); }
  const S = 360, side = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, S, S);
  if (bmp.close) bmp.close();
  const toBlob = (q) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
  let blob = await toBlob(0.82); if (blob && blob.size > 140000) blob = await toBlob(0.6);
  if (!blob || blob.size > 150000) throw new Error(t('Could not read this photo. Please try another one.'));
  return { blob, preview: c.toDataURL('image/jpeg', 0.7) };
}
async function attachPhoto(id, key) {
  const name = crypto.randomUUID() + '.jpg';
  const res = await fetch(SUPABASE_URL + '/storage/v1/object/avatars/' + name, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'image/jpeg' }, body: photoBlob });
  if (!res.ok) throw new Error('upload ' + res.status);
  await api('rpc/set_listing_photo', { method: 'POST', body: JSON.stringify({ p_id: id, p_key: key, p_photo: name }) });
  photoMap[id] = name;
}
function resetPhoto() { photoBlob = null; $('#photo').value = ''; $('#photoPrev').replaceChildren('📷'); $('#photoClear').hidden = true; }

async function addBusiness(e) {
  e.preventDefault();
  const form = e.target, f = new FormData(form), v = (k) => String(f.get(k) || '').trim(), err = $('#addError');
  const fail = (m) => { err.textContent = m; };
  if (v('website')) { form.reset(); $('#addDialog').close(); return; } // honeypot: bots fill hidden fields
  const phone = normalizePhone(v('phone')), wa = v('whatsapp') ? normalizePhone(v('whatsapp')) : null;
  if (v('name').length < 2) return fail(t('Please enter the business name.'));
  if (!v('category')) return fail(t('Please choose a category.'));
  if (v('city').length < 2) return fail(t('Please enter the city.'));
  if (!phone) return fail(t('Please enter a valid phone number, e.g. 0911 23 45 67.'));
  if (v('whatsapp') && !wa) return fail(t('The WhatsApp number is not valid.'));
  if (v('description').length < 15) return fail(t('Please describe your service (at least 15 characters).'));
  const fields = { name: v('name').slice(0, 80), category: v('category'), city: v('city').slice(0, 40), area: v('area').slice(0, 60), phone, whatsapp: wa,
    description: v('description').slice(0, 250), skills: v('skills').split(',').map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 10), price: v('price').slice(0, 60) };
  const btn = $('#addSubmit'); err.textContent = '';
  if (editing) {
    btn.disabled = true;
    try {
      await api('rpc/update_business', { method: 'POST', body: JSON.stringify({ p_id: editing.id, p_key: editing.key, p_name: fields.name, p_category: fields.category, p_city: fields.city, p_area: fields.area, p_phone: fields.phone, p_whatsapp: fields.whatsapp, p_description: fields.description, p_skills: fields.skills, p_price: fields.price }) });
      $('#addDialog').close(); toast(t('Your changes are saved!')); load(true);
    } catch (ex) { fail(ex.message); } finally { btn.disabled = false; }
    return;
  }
  const now = Date.now(), recent = read(POSTS, []).filter((t) => now - t < 864e5);
  if (recent.length >= 5) return fail(t('You have added several businesses today. Please try again tomorrow.'));
  if (recent.some((t) => now - t < 20000)) return fail(t('Please wait a few seconds before adding another business.'));
  btn.disabled = true;
  try {
    const key = makeKey();
    const { data } = await api('businesses?select=id', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...fields, edit_hash: await sha256hex(key) }) });
    if (data?.[0]?.id) write(KEYS, { ...savedKeys(), [data[0].id]: key });
    let photoFailed = false; // the listing is already live: a photo problem never blocks it
    if (photoBlob && data?.[0]?.id) { try { await attachPhoto(data[0].id, key); } catch { photoFailed = true; } }
    write(POSTS, [...recent, now]); form.reset(); $('#addDialog').close();
    $('#category').value = ''; $('#city').value = ''; $('#sort').value = 'new'; load(true); window.scrollTo({ top: 0, behavior: 'smooth' });
    showCode(key);
    if (photoFailed) toast(t('Your business is live, but the photo could not be added.'));
  } catch (ex) { fail(ex.message); } finally { btn.disabled = false; }
}

/* ---------- setup ---------- */
function showInfo(key) {
  const [title, paras] = INFO[key], d = $('#info');
  d.replaceChildren(el('div', { class: 'dhead' }, el('h2', {}, t(title)), el('button', { type: 'button', class: 'x', 'aria-label': t('Close'), onclick: () => d.close() }, '×')), ...paras.map((p) => el('p', {}, t(p))));
  d.showModal();
}
async function share() {
  const url = location.href.split('#')[0];
  try { if (navigator.share) { await navigator.share({ title: t('Nearby — find local businesses'), text: t('Find skilled professionals near you — free.'), url }); return; } await navigator.clipboard.writeText(url); toast(t('Link copied. Paste it anywhere to share!')); } catch { /* cancelled */ }
}
function init() {
  translatePage(); initLanguage($('#lang'));
  const names = CATEGORIES.map((c) => c[0]);
  $('#category').append(...names.map((c) => el('option', { value: c }, t(c))));
  $('#addForm [name=category]').append(el('option', { value: '' }, t('Choose…')), ...names.map((c) => el('option', { value: c }, t(c))));
  $('#cities').replaceChildren(...CITIES.map((c) => el('option', { value: c })));
  const tile = ([c, i]) => el('button', { type: 'button', class: 'tile', onclick: () => { $('#moreServices').open = false; $('#category').value = c; load(true); $('#resultsH').scrollIntoView({ behavior: 'smooth' }); } }, el('span', { 'aria-hidden': 'true' }, i), t(c));
  $('#tiles').append(...CATEGORIES.slice(0, 6).map(tile));
  $('#moreTiles').append(...CATEGORIES.slice(6).map(tile));
  let timer; const again = () => { clearTimeout(timer); timer = setTimeout(() => load(true), 300); };
  ['#city'].forEach((s) => $(s).addEventListener('input', again));
  ['#category', '#sort'].forEach((s) => $(s).addEventListener('change', () => load(true)));
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); load(true); document.activeElement?.blur(); });
  const clearAll = () => { if (!loadErr) { $('#category').value = ''; $('#city').value = ''; } load(true); };
  $('#clear').addEventListener('click', clearAll); $('#clearTop').addEventListener('click', clearAll);
  $('#more').addEventListener('click', () => load(false));
  document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => openAdd()));
  document.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', askCode));
  $('#delBtn').addEventListener('click', deleteListing);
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
      $('#photoPrev').replaceChildren(el('img', { src: preview, alt: '' })); $('#photoClear').hidden = false;
    } catch (ex) { resetPhoto(); err.textContent = ex.message; }
  });
  $('#shareBtn').addEventListener('click', share);
  const ta = $('#addForm [name=description]'), cnt = $('#descCount');
  const upd = () => { cnt.textContent = ta.value.length + ' / 250'; cnt.classList.toggle('warn', ta.value.length >= 240); };
  ta.addEventListener('input', upd); $('#addForm').addEventListener('reset', () => setTimeout(upd));
  const tb = $('#themeBtn'), root = document.documentElement;
  const paint = () => { const dark = root.dataset.theme === 'dark'; tb.textContent = dark ? '☀️' : '🌙'; tb.setAttribute('aria-label', dark ? t('Switch to light mode') : t('Switch to dark mode')); document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1413' : '#0b4f4a'); };
  tb.addEventListener('click', () => { const next = root.dataset.theme === 'dark' ? 'light' : 'dark'; root.dataset.theme = next; try { localStorage.setItem('nearby_theme', next); } catch { /* ignore */ } paint(); });
  paint();
  const cl = $('#contactLine');
  if (CONTACT_PHONE && safePhone(CONTACT_PHONE)) cl.append(t('Contact:') + ' ', el('a', { href: 'tel:' + CONTACT_PHONE }, prettyPhone(CONTACT_PHONE)), ' ');
  if (/^https:\/\/(www\.)?(facebook\.com|fb\.com)\//.test(CONTACT_FACEBOOK)) cl.append(el('a', { href: CONTACT_FACEBOOK, target: '_blank', rel: 'noopener noreferrer' }, 'Facebook'));
  load(true);
}
init();
