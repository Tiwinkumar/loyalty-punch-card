{
const $ = i => document.getElementById(i), $$ = s => document.querySelectorAll(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cfg = window.CONFIG || {};
const SHOP = new URLSearchParams(location.search).get('shop') || cfg.shop, CARD = 'punch-card:' + SHOP;
const sb = cfg.url && self.supabase ? supabase.createClient(cfg.url, cfg.key) : null;
let shop, card, me = null, signedIn = false, recent = [], picked = null, note = '', dash = null, mode = 'join', view = 'menu', pop = false, timer, cam = null, camOn = false;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} } };
let key = store.get(CARD);

// Problems worth showing as they are, such as "Daily limit reached".
class Say extends Error { constructor(d) { super(d.error); this.data = d; } }
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  if (data?.error) throw new Say(data);
  return data;
}
const toast = (m, undo) => {
  clearTimeout(timer); const t = $('toast'), s = document.createElement('span'); t.textContent = ''; s.textContent = m; t.append(s);
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { t.hidden = true; run(undo); }; t.append(b); }
  t.hidden = false; timer = setTimeout(() => t.hidden = true, 6000);
};
const fail = e => { console.error(e); toast(e instanceof Say ? e.message : e?.code === '42501' ? 'You do not have access to do that' : 'Could not reach the shop. Check your internet and try again.'); };
// One change at a time, so a double tap cannot add two punches.
let busy = false;
async function run(f) { if (busy) return; busy = true; document.body.setAttribute('aria-busy', 'true'); try { return await f(); } catch (e) { fail(e); } finally { busy = false; document.body.removeAttribute('aria-busy'); } }
const phone = v => { const d = v.replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d[0] === '0' ? d.slice(1) : d; };
const when = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
// Supabase logins need an email, so the username "admin" is stored as admin@<shop>.invalid. That address can never receive mail.
const email = u => (u.includes('@') ? u : `${u}@${SHOP}.invalid`).toLowerCase();
const username = e => String(e ?? '').replace(`@${SHOP}.invalid`, '');
const left = () => shop.goal - card.punches;

const cup = (full, gift, fresh) => `<svg viewBox="0 0 60 66" class="${fresh ? 'new' : ''}" aria-hidden="true"><path d="M8 6h44l-6 54H14z" fill="${full ? '#46532a' : '#e9edd0'}" stroke="#46532a" stroke-width="3" stroke-linejoin="round"${full || gift ? '' : ' stroke-dasharray="5 4"'}/>${full ? '<path d="M11 14h38l-1 8H12z" fill="#e3b27c"/><path d="M22 40l6 7 12-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' : gift ? '<text x="30" y="39" text-anchor="middle" font-size="15" font-weight="800" fill="#46532a" font-family="Baloo 2,sans-serif">Free</text>' : ''}</svg>`;
const qrSvg = () => { try { const q = qrcode(0, 'M'); q.addData(`PUNCH|${SHOP}|${card.qr}`); q.make(); return q.createSvgTag({ scalable: true, margin: 8 }); } catch { return '<p>QR could not load. Use your mobile number.</p>'; } };

function drawMenu() {
  if (!shop) return;
  const q = $('q').value.trim().toLowerCase(), v = $('veg').checked;
  $('cta').textContent = !card ? 'Join the punch card' : left() < 1 ? 'Your free reward is ready' : left() + (left() === 1 ? ' punch' : ' punches') + ' to your free reward';
  const hit = shop.items.filter(i => (!v || i.veg) && (i.name + ' ' + i.descr).toLowerCase().includes(q));
  $('list').innerHTML = shop.cats.map((c, k) => { const a = hit.filter(i => i.cat === k); return a.length ? `<div class="cat"><h2>${esc(c)}</h2>${a.map(i => `<div class="it ${i.sold_out ? 'out' : ''}"><span class="vg ${i.veg ? '' : 'n'}" role="img" aria-label="${i.veg ? 'Veg' : 'Non-veg'}"></span><div><h3>${esc(i.name)}</h3><p>${i.sold_out ? 'Sold out today' : esc(i.descr)}</p></div><span class="pr">₹${esc(i.price)}</span></div>`).join('')}</div>` : ''; }).join('') || '<p>Nothing matches. Try another word or turn off Veg only.</p>';
}
function drawCard() {
  $('enter').hidden = !!key; $('mine').hidden = !card;
  if (!shop) return;
  $('offer').textContent = `Buy ${shop.goal}, get a free ${shop.gift}. No app to install.`;
  const j = mode === 'join';
  $('j-name-l').hidden = $('j-ok-l').hidden = !j; $('j-name').required = $('j-ok').required = j;
  $('j-pin-l').textContent = j ? 'Choose a 4 digit PIN' : 'Your 4 digit PIN';
  for (const b of $$('[data-a=mode]')) b.setAttribute('aria-pressed', b.dataset.id === mode);
  if (!card) return;
  const g = shop.goal, ready = left() < 1;
  $('mine').innerHTML = `<div class="sun"><div class="w card"><div><h1>${ready ? 'Your free one is ready' : left() + (left() === 1 ? ' more punch' : ' more punches') + ' to go'}</h1><p>${ready ? 'Show your QR at the counter to claim: ' + esc(shop.gift) : `Buy ${g}, get a free ${esc(shop.gift)}`}</p></div>
  <div class="pay"><div class="cups" role="img" aria-label="${Math.min(card.punches, g)} of ${g} punches">${Array.from({ length: g + 1 }, (_, i) => cup(i < card.punches && i < g, i === g, pop && i === card.punches - 1)).join('')}</div>
  <div class="qr"><b>${esc(card.name)}</b><div role="img" aria-label="Your punch card QR">${qrSvg()}</div><span class="sm" style="color:#646c4b">Show this QR, or tell staff your number</span><span class="code" style="font-size:24px">${esc(card.phone.slice(0, 5) + ' ' + card.phone.slice(5))}</span></div></div></div></div>
  <div class="w body"><div><h2>Your visits</h2><ul class="log">${card.visits.map(e => `<li>${e.kind === 'free' ? 'Free reward claimed' : 'Punch added'} <span class="sm">${when(e.at)}</span></li>`).join('') || '<li>No visits yet. Your first punch comes with your next order.</li>'}</ul></div><div><button data-a="leave">Sign out of this card</button></div></div>`;
  pop = false;
}
const custRow = c => {
  const g = shop.goal, ready = c.punches >= g, cap = c.today >= shop.daily_limit;
  return `<div class="cust"><div><h3>${esc(c.name)} <span class="sm">mobile ending ${esc(c.last4)}</span></h3><p>${ready ? '<b>Reward ready: ' + esc(shop.gift) + '</b>' : `${c.punches} of ${g} punches${cap ? '. Daily limit reached' : ''}`}</p><div class="trk"><i style="width:${Math.min(100, c.punches / g * 100)}%"></i></div></div><div class="row">${picked ? `<button data-a="reset_pin" data-id="${esc(c.id)}" data-sure>Reset PIN</button>` : ''}${c.can_undo ? `<button data-a="undo" data-id="${esc(c.id)}">Undo last</button>` : ''}${ready ? `<button class="go" data-a="free" data-id="${esc(c.id)}">Give free reward</button>` : `<button class="go" data-a="punch" data-id="${esc(c.id)}" ${cap ? 'disabled' : ''}>Add punch</button>`}</div></div>`;
};
function drawStaff() {
  if (!shop || !me) return;
  const typed = $('find').value, list = picked ? [picked] : typed ? [] : recent;
  $('custs').innerHTML = `<div class="row" style="justify-content:space-between"><h2>${picked || typed ? 'Customer' : 'Served today'}</h2>${picked || typed ? '<button data-a="clear">Next customer</button>' : ''}</div>` + (list.map(custRow).join('') || `<p>${esc(typed ? note : 'No punches yet today.')}</p>`);
}
function drawOwner() {
  if (!shop || !dash) return;
  $('nums').innerHTML = [[dash.members, 'members'], [dash.week, 'punches in 7 days'], [dash.waiting, 'rewards waiting'], [dash.given, 'rewards given']].map(a => `<div><b>${esc(a[0])}</b>${a[1]}</div>`).join('');
  $('edit').innerHTML = shop.items.map(i => `<div class="ed"><span>${esc(i.name)}</span><input type="number" min="1" max="99999" step="1" value="${esc(i.price)}" data-price="${esc(i.id)}" aria-label="Price of ${esc(i.name)} in rupees"><label class="ck"><input type="checkbox" data-out="${esc(i.id)}" ${i.sold_out ? 'checked' : ''}>Sold out</label><button data-a="del" data-id="${esc(i.id)}" data-sure aria-label="Remove ${esc(i.name)}">Remove</button></div>`).join('');
  $('team').innerHTML = dash.team.map(m => `<li class="row" style="justify-content:space-between"><span>${esc(m.name)}, ${esc(m.role)}<br><span class="sm">${esc(username(m.email))}</span></span>${m.role === 'staff' ? `<button data-a="fire" data-id="${esc(m.id)}" data-sure aria-label="Remove ${esc(m.name)}">Remove</button>` : ''}</li>`).join('');
  $('log').innerHTML = dash.log.map(e => `<li class="${e.undone ? 'void' : ''}">${esc(e.name)}: ${e.kind === 'free' ? 'free reward given' : 'punch added'}${e.staff ? ' by ' + esc(e.staff) : ''}${e.undone ? ' (undone)' : ''} <span class="sm">${when(e.at)}</span></li>`).join('') || '<li>Nothing yet.</li>';
}
const fillRule = () => { $('r-goal').value = shop.goal; $('r-gift').value = shop.gift; $('r-day').value = shop.daily_limit; };

const loadShop = async () => {
  shop = await rpc('get_shop', { p_shop: SHOP });
  if (!shop) { $('list').innerHTML = '<p>This shop was not found. Check the link.</p>'; return; }
  document.title = shop.name; $('shop').textContent = shop.name; $('tag').textContent = shop.tag;
  const c = $('a-cat').value; $('a-cat').innerHTML = shop.cats.map((x, i) => `<option value="${i}">${esc(x)}</option>`).join(''); if (c) $('a-cat').value = c;
};
const loadCard = async () => {
  if (!key) { card = null; return; }
  const k = key, c = await rpc('my_card', { p_key: k });
  if (k !== key) return;
  if (!c) { key = null; card = null; store.set(CARD, null); toast('Please open your card again'); drawCard(); drawMenu(); return; }
  if (JSON.stringify(c) === JSON.stringify(card)) return;
  if (card && c.punches > card.punches) { pop = true; if (view === 'card') toast('Punch added'); }
  card = c; drawCard(); drawMenu();
};
const loadRecent = async () => { recent = await rpc('staff_recent', { p_shop: SHOP }); drawStaff(); };
const loadDash = async () => { dash = await rpc('owner_dashboard', { p_shop: SHOP }); drawOwner(); };
const reshop = async () => { await loadShop(); await loadDash(); drawMenu(); };

async function route() {
  let v = location.hash.slice(1); if (!['menu', 'card', 'staff', 'owner'].includes(v)) v = 'menu';
  if ((v === 'staff' && !me) || (v === 'owner' && me?.role !== 'owner')) v = me ? 'staff' : 'login';
  const moved = v !== view; view = v;
  for (const s of $$('main section')) s.hidden = s.id !== 'v-' + v;
  for (const a of $$('nav a')) { a.hidden = a.dataset.role ? !me || (a.dataset.role === 'owner' && me.role !== 'owner') : false; a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  $('login').hidden = signedIn; $('noaccess').hidden = !signedIn || !!me;
  for (const w of $$('[data-who]')) w.textContent = me ? 'Signed in as ' + me.name : '';
  if (moved) scrollTo(0, 0);
  if (!shop) return;
  drawMenu(); drawCard();
  try {
    if (v === 'menu') { await loadShop(); drawMenu(); }
    if (v === 'card') { await loadShop(); drawCard(); await loadCard(); }
    if (v === 'staff') { await loadShop(); await loadRecent(); }
    if (v === 'owner') { await reshop(); fillRule(); }
  } catch (e) { fail(e); }
}
async function auth(session) {
  signedIn = !!session; me = null;
  if (session) { try { me = await rpc('my_role', { p_shop: SHOP }); } catch (e) { fail(e); } } else { picked = null; recent = []; dash = null; $('find').value = ''; for (const i of ['custs', 'nums', 'team', 'log', 'edit']) $(i).innerHTML = ''; }
  await route();
}
const lookup = async args => {
  const typed = $('find').value, c = await rpc('staff_find', { p_shop: SHOP, ...args });
  if ($('find').value !== typed) return;
  picked = c; note = c ? '' : 'This number is not registered. Ask the customer to join from the My card screen.'; drawStaff(); return c;
};
const doAct = async (id, action) => {
  const c = await rpc('staff_act', { p_customer: id, p_action: action });
  if (picked) picked = c;
  toast({ punch: c.punches >= shop.goal ? c.name + ' has a full card. Reward ready.' : 'Punch added for ' + c.name, free: `Reward given. ${c.name} starts a new card.`, undo: 'Undone for ' + c.name, reset_pin: `PIN reset. ${c.name} can join again with the same number and choose a new PIN.` }[action], action === 'punch' || action === 'free' ? () => doAct(id, 'undo') : null);
  await loadRecent();
};
const act = {
  mode(id) { mode = id; drawCard(); },
  leave: async () => { const k = key; key = null; card = null; store.set(CARD, null); drawCard(); drawMenu(); await rpc('close_card', { p_key: k }); },
  signout: async () => { await sb.auth.signOut({ scope: 'local' }); location.hash = 'menu'; },
  clear() { picked = null; $('find').value = ''; drawStaff(); },
  punch: id => doAct(id, 'punch'), free: id => doAct(id, 'free'), undo: id => doAct(id, 'undo'), reset_pin: id => doAct(id, 'reset_pin'),
  del: async id => { await rpc('owner_remove_item', { p_shop: SHOP, p_id: id }); await reshop(); toast('Item removed'); },
  fire: async id => { await rpc('owner_remove_staff', { p_shop: SHOP, p_user: id }); await loadDash(); toast('Removed from the team'); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || !sb) return;
  if ('sure' in b.dataset && !b.dataset.armed) { const t = b.textContent; b.dataset.armed = 1; b.textContent = 'Tap again to confirm'; setTimeout(() => { delete b.dataset.armed; b.textContent = t; }, 4000); return; }
  if (b.dataset.a === 'clear' || b.dataset.a === 'mode') return act[b.dataset.a](b.dataset.id);
  run(() => act[b.dataset.a](b.dataset.id));
});
$('q').oninput = $('veg').onchange = drawMenu;
$('find').oninput = () => { picked = null; const p = phone($('find').value); note = p.length < 10 ? 'Type all 10 digits.' : 'Looking.'; drawStaff(); if (p.length === 10) lookup({ p_phone: p }).catch(fail); };
const saveItem = i => rpc('owner_save_item', { p_shop: SHOP, p_id: i.id ?? null, p_name: i.name, p_descr: i.descr, p_price: i.price, p_cat: i.cat, p_veg: i.veg, p_sold_out: i.sold_out });
document.addEventListener('change', e => {
  const t = e.target, id = t.dataset.price || t.dataset.out; if (!id) return;
  const i = { ...shop.items.find(x => x.id === id) };
  if (t.dataset.price) { const n = +t.value; if (!Number.isInteger(n) || n < 1 || n > 99999) { t.value = i.price; return toast('Enter a whole price above ₹0'); } i.price = n; } else i.sold_out = t.checked;
  run(async () => { try { await saveItem(i); toast(t.dataset.price ? `${i.name} is now ₹${i.price}` : `${i.name} is ${i.sold_out ? 'sold out' : 'available'}`); } finally { await reshop(); } });
});
document.addEventListener('submit', e => {
  e.preventDefault(); if (!sb) return; const f = e.target, v = i => $(i).value.trim();
  run({
    join: async () => {
      const a = { p_shop: SHOP, p_phone: phone(v('j-ph')), p_pin: v('j-pin') };
      try { key = (mode === 'join' ? await rpc('join_card', { ...a, p_name: v('j-name') }) : await rpc('open_card', a)).key; }
      catch (x) { if (x.data?.exists) { mode = 'open'; drawCard(); } if (x.data?.reset) { mode = 'join'; drawCard(); } throw x; }
      store.set(CARD, key); f.reset(); await loadCard();
    },
    login: async () => {
      const { error } = await sb.auth.signInWithPassword({ email: email(v('l-email')), password: $('l-pass').value }); $('l-pass').value = '';
      if (error) throw error.status === 400 ? new Say({ error: 'Username or password is wrong' }) : error;
    },
    add: async () => { const n = v('a-name'); await saveItem({ name: n, descr: v('a-descr'), price: +$('a-price').value, cat: +$('a-cat').value, veg: $('a-veg').checked, sold_out: false }); f.reset(); await reshop(); toast(n + ' added to the menu'); },
    rule: async () => { await rpc('owner_save_rule', { p_shop: SHOP, p_goal: +$('r-goal').value, p_gift: v('r-gift'), p_daily: +$('r-day').value }); await reshop(); fillRule(); toast('Rule saved'); },
    hire: async () => { await rpc('owner_add_staff', { p_shop: SHOP, p_email: email(v('h-email')), p_name: v('h-name') }); f.reset(); await loadDash(); toast('Added to the team'); }
  }[f.id]);
});

// QR scanner -------------------------------------------------------------------
const stop = () => { camOn = false; cam?.getTracks().forEach(t => t.stop()); cam = null; $('vid').srcObject = null; $('vid').hidden = true; };
const found = async text => {
  const [a, s, id] = String(text).split('|');
  if (a !== 'PUNCH' || s !== SHOP || !/^[0-9a-f-]{36}$/i.test(id)) { $('cam-m').textContent = 'That is not a punch card QR for this shop.'; return false; }
  $('find').value = ''; stop(); $('cam').close();
  try { if (!await lookup({ p_qr: id })) toast('This card was not found'); } catch (e) { fail(e); } return true;
};
const read = (src, w, h) => { const k = Math.min(1, 800 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height); return self.jsQR?.(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data; };
const tick = async () => { if (!camOn) return; const v = $('vid'); if (v.videoWidth) { const d = read(v, v.videoWidth, v.videoHeight); if (d && await found(d)) return; } setTimeout(tick, 150); };
$('scan').onclick = async () => {
  $('shot').value = ''; $('cam-m').textContent = 'Starting the camera.'; $('cam').showModal(); camOn = true;
  try { const m = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); if (!camOn) { m.getTracks().forEach(t => t.stop()); return; } cam = m; const v = $('vid'); v.srcObject = m; v.hidden = false; await v.play(); $('cam-m').textContent = 'Camera is on. Hold the QR inside the picture.'; tick(); }
  catch { if ($('cam').open) { stop(); $('cam-m').textContent = 'The camera is not available. Allow it in your browser, take a photo of the QR below, or type the mobile number.'; } }
};
$('cam-x').onclick = () => $('cam').close(); $('cam').onclose = stop;
$('shot').onchange = async e => { const f = e.target.files[0]; if (!f) return; const i = new Image(), u = URL.createObjectURL(f); try { i.src = u; await i.decode(); const d = read(i, i.naturalWidth, i.naturalHeight); d ? await found(d) : $('cam-m').textContent = 'No QR found in that photo. Try again, closer and in good light.'; } catch { $('cam-m').textContent = 'That photo could not be opened.'; } finally { URL.revokeObjectURL(u); e.target.value = ''; } };

// Start ------------------------------------------------------------------------
addEventListener('hashchange', route);
if (!sb) $('list').innerHTML = '<p>This website is not connected to its database yet. <a href="demo.html" style="color:inherit">See the demo</a>.</p>';
else (async () => {
  try { await loadShop(); await loadCard(); } catch (e) { fail(e); $('list').innerHTML = '<p>The menu could not load. Check your internet and refresh the page.</p>'; }
  // Supabase calls made inside this callback would wait on themselves, so step out of it first.
  sb.auth.onAuthStateChange((ev, s) => { if (ev !== 'TOKEN_REFRESHED' && !(ev === 'SIGNED_IN' && me)) setTimeout(() => auth(s), 0); });
  // The open card follows the counter: a punch shows within a few seconds.
  setInterval(() => { if (view === 'card' && key && !document.hidden && !busy) loadCard().catch(() => {}); }, 4000);
})();
}
