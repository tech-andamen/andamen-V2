/*
 * Andamen account pages (sections/main-account.liquid and main-order.liquid).
 * Talks to the Andamen account backend through the Shopify app proxy (data-proxy on the root),
 * which identifies the logged-in customer itself. No secrets live in this file.
 */
(() => {
  'use strict';

  const root = document.querySelector('[data-aa]');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = 'true';

  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => [...el.querySelectorAll(sel)];
  const cfg = root.dataset;
  const VIEWS = ['overview', 'profile', 'credits', 'orders', 'addresses', 'wishlist', 'settings'];
  const ZONE = 'Asia/Kolkata';
  const words = JSON.parse(document.querySelector('[data-aa-words]').textContent);

  const rupees = (n) =>
    '₹\u00a0' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const day = (d, style) => {
    const date = d instanceof Date ? d : new Date(String(d).replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? String(d) : new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...style }).format(date);
  };
  const shortDate = (d) => day(d, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const midDate = (d) => day(d, { day: 'numeric', month: 'short', year: 'numeric' });
  const longDate = (d) => day(d, { day: 'numeric', month: 'long', year: 'numeric' });

  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  /* ---------- Message bar ---------- */
  const toast = document.querySelector('[data-toast]');
  let toastTimer;
  function say(text, label, action) {
    clearTimeout(toastTimer);
    $('span', toast).textContent = text;
    const btn = $('button', toast);
    btn.textContent = label || 'Dismiss';
    btn.onclick = () => { toast.hidden = true; if (action) action(); };
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
  }
  try {
    const later = sessionStorage.getItem('aa-say');
    if (later) { sessionStorage.removeItem('aa-say'); say(later); }
  } catch (e) { /* storage can be blocked */ }

  /* ---------- Backend ---------- */
  async function api(path, body) {
    const res = await fetch((cfg.proxy || '/apps/andamen').replace(/\/$/, '') + path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      credentials: 'same-origin',
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw Object.assign(new Error('backend'), { status: res.status, data });
    return data;
  }

  /* ---------- Order status ---------- */
  const addDays = (d, n) => new Date(new Date(d).getTime() + n * 864e5);

  function applyStatus(el, info) {
    const w = words[info.status];
    if (!w) return;
    el.dataset.status = info.status;
    const set = (sel, text) => $$(sel, el).forEach((n) => { n.textContent = text; });
    set('[data-status-label]', w.label);
    set('[data-status-title]', w.title);
    set('[data-status-text]', w.text);
    set('[data-when-label]', w.when);
    if (info.date) $$('[data-when-date]', el).forEach((n) => { n.textContent = 'long' in n.dataset ? longDate(info.date) : shortDate(info.date); });
    const showWhen = Boolean(w.when && (info.date || (info.status === 'cancelled' && $('[data-when-date]', el)?.textContent.trim())));
    $$('[data-when]', el).forEach((n) => { n.hidden = !showWhen; });

    if (info.status !== 'delivered' || !info.date) return;
    const last = addDays(info.date, Number(cfg.returnDays) || 60);
    const open = last > new Date();
    $$('[data-return]', el).forEach((b) => { b.disabled = !open; });
    $$('[data-return-note]', el).forEach((n) => {
      n.textContent = (open ? 'Return or exchange by ' : 'Return window closed ') + midDate(last);
      n.hidden = false;
    });
  }

  async function loadOrders() {
    const cards = $$('[data-order]');
    const ids = [...new Set(cards.map((c) => c.dataset.orderId))];
    if (!ids.length || cfg.liveStatus !== 'true') return;
    try {
      const { orders } = await api('/orders?ids=' + ids.join(','));
      cards.forEach((c) => { if (orders[c.dataset.orderId]) applyStatus(c, orders[c.dataset.orderId]); });
    } catch (e) { /* the status Shopify gave the page stays */ }
  }

  /* ---------- Return pop-up ---------- */
  const dialog = document.querySelector('[data-return-dialog]');
  const returnLink = dialog.querySelector('[data-return-link]');
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-return]');
    if (!btn) return;
    const { orderName, returnUrl } = btn.closest('[data-order]').dataset;
    dialog.querySelector('[data-return-name]').textContent = orderName;
    returnLink.href = returnUrl;
    dialog.showModal();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close], [data-return-link]')) dialog.close();
  });

  loadOrders();

  /* The order page has no panels, so everything below is for the dashboard only. */
  const nav = $('.aa-nav');
  const showTab = () => {
    const on = $('[aria-current="page"]', nav);
    if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft += on.getBoundingClientRect().left - nav.getBoundingClientRect().left - 20;
  };
  showTab();
  const wish = wishlist();
  if (!cfg.view) return;

  /* ---------- Checking fields ---------- */
  const mobile = (v) => {
    const d = v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    return /^[6-9]\d{9}$/.test(d) && !/[a-z]/i.test(v) ? '+91' + d : '';
  };
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
  const CHECK = {
    pin: (v) => /^[1-9]\d{5}$/.test(v.replace(/\s/g, '')),
    phone: (v) => Boolean(mobile(v)),
    past: (v) => v <= today() && v >= '1900-01-01'
  };
  function setError(input, text) {
    const id = input.id + '-error';
    let note = document.getElementById(id);
    if (text && !note) {
      note = make('div', 'aa-field__error');
      note.id = id;
      input.after(note);
    }
    if (note) note.textContent = text || '';
    input.toggleAttribute('aria-invalid', Boolean(text));
    if (text) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', id); }
    else input.removeAttribute('aria-describedby');
  }
  function valid(form) {
    let first;
    $$('input[data-msg], select[data-msg]', form).forEach((input) => {
      const v = input.value.trim();
      const badDate = input.type === 'date' && input.validity.badInput;
      const ok = !badDate && (v ? !input.dataset.check || CHECK[input.dataset.check](v) : !input.required);
      setError(input, ok ? '' : input.dataset.msg);
      if (!ok && !first) first = input;
    });
    if (first) first.focus();
    return !first;
  }

  /* ---------- Moving between sections ---------- */
  function edit(what) {
    if (what === 'new') return openAddress('new');
    if (['first', 'last', 'gender'].includes(what)) openPersonal(true);
    const el = document.getElementById('aa-' + what);
    if (el) el.focus();
  }
  /* #orders and similar still work, because other pages and emails may link that way. */
  const wanted = () => new URLSearchParams(location.search).get('view') || location.hash.slice(1) || cfg.start;
  function show(view, opts = {}) {
    if (!VIEWS.includes(view)) view = cfg.start;
    cfg.view = view;
    $$('[data-go]', nav).forEach((a) => (a.dataset.go === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    showTab();
    if (view === 'credits') loadCredits();
    if (view === 'wishlist') wish.draw();
    if (view === 'settings') loadPrefs();
    if (opts.push) {
      history.pushState({ view }, '', cfg.base + '?view=' + view);
      window.scrollTo(0, 0);
      const h = $('[data-panel="' + view + '"] h1');
      if (h && !opts.edit) h.focus({ preventScroll: true });
    }
    if (opts.edit) edit(opts.edit);
  }
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-go]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    show(a.dataset.go, { push: true, edit: a.dataset.edit });
  });
  window.addEventListener('popstate', () => show(wanted()));

  /* ---------- My profile ---------- */
  const personal = $('[data-profile="personal"]');
  const alertBox = $('[data-profile-alert]');
  function openPersonal(on) {
    $('[data-read]', personal).hidden = on;
    $('[data-write]', personal).hidden = !on;
    $('[data-savebar]', personal).hidden = !on;
  }
  /* The backend saves the whole profile at once, so every save sends all of it. The mobile number goes back unchanged. */
  const profile = { phone: personal.dataset.phone };
  $$('[data-profile] [name]').forEach((i) => { profile[i.name] = i.value.trim(); });
  $('[data-edit-profile]').addEventListener('click', () => edit('first'));
  $$('[data-profile]').forEach((form) => {
    const isDays = form.dataset.profile === 'days';
    const inputs = $$('input, select', form);
    const start = inputs.map((i) => i.value);
    if (isDays) {
      form.addEventListener('input', () => { $('[data-savebar]', form).hidden = inputs.every((i, n) => i.value === start[n]); });
    }
    $('[data-cancel]', form).addEventListener('click', () => {
      inputs.forEach((i, n) => { i.value = start[n]; setError(i, ''); });
      alertBox.hidden = true;
      if (isDays) $('[data-savebar]', form).hidden = true;
      else { openPersonal(false); $('[data-edit-profile]').focus(); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fail = (text) => { alertBox.textContent = text; alertBox.hidden = false; };
      if (!valid(form)) return fail("Your changes aren't saved yet. Fix the fields marked below.");
      const btn = $('[type="submit"]', form);
      btn.disabled = true;
      try {
        await api('/profile', { ...profile, ...Object.fromEntries(inputs.map((i) => [i.name, i.value.trim()])) });
        try { sessionStorage.setItem('aa-say', 'Profile saved.'); } catch (err) { /* fine without it */ }
        location.assign(cfg.base + '?view=profile');
      } catch (err) {
        btn.disabled = false;
        const errors = (err.data && err.data.fields) || {};
        inputs.forEach((i) => { if (errors[i.name]) setError(i, errors[i.name]); });
        const marked = inputs.some((i) => errors[i.name]);
        const other = Object.values(errors)[0];
        if (marked) fail("Your changes aren't saved yet. Fix the fields marked below.");
        else if (other) fail("Your changes aren't saved yet. " + other);
        else fail(err.status === 401 ? 'You were logged out. Refresh the page and log in to save.' : "We couldn't save your changes. Try again in a moment.");
      }
    });
  });

  /* ---------- Andamen credits ---------- */
  let creditsAsked = false;
  async function loadCredits() {
    if (creditsAsked) return;
    creditsAsked = true;
    const note = $('[data-credits-note]');
    try {
      const { balance, earned, spent, history } = await api('/credits');
      if (Number.isFinite(Number(balance))) $$('[data-credit-balance]').forEach((n) => { n.textContent = rupees(balance); });
      if (!history.length) { note.textContent = 'Nothing here yet. Refunds and gifts you take as Andamen credit show up here.'; return; }
      $('[data-credits-in]').textContent = rupees(earned);
      $('[data-credits-out]').textContent = rupees(spent);
      $('[data-credits-rows]').replaceChildren(...history.map((h) => {
        const added = h.type === 'credit';
        const tr = make('tr');
        const what = make('td', '', h.description || (added ? 'Credit added' : 'Credit used'));
        if (added && h.expiry_date) what.append(make('small', '', 'Expires ' + midDate(h.expiry_date)));
        tr.append(make('td', '', midDate(h.date)), what, make('td', added ? 'is-in' : '', (added ? '+' : '−') + rupees(Math.abs(h.amount))));
        return tr;
      }));
      note.hidden = true;
      $('[data-credits-body]').hidden = false;
    } catch (e) {
      note.textContent = "We couldn't load your credit history. Your balance above is up to date.";
      creditsAsked = false;
    }
  }

  /* ---------- Addresses ---------- */
  function openAddress(id) {
    $$('[data-address-form]').forEach((f) => f.classList.toggle('is-open', f.dataset.addressForm === String(id)));
    $$('[data-address-card]').forEach((c) => { c.hidden = c.dataset.addressCard === String(id); });
    const form = $('[data-address-form].is-open');
    if (form) $('input:not([type="hidden"])', form).focus();
  }
  root.addEventListener('click', (e) => {
    const open = e.target.closest('[data-address-open]');
    if (open) return openAddress(open.dataset.addressOpen);
    const close = e.target.closest('[data-address-close]');
    if (close) {
      const id = close.closest('[data-address-form]').dataset.addressForm;
      openAddress('');
      const back = $('[data-address-open="' + id + '"]');
      if (back) back.focus();
      return;
    }
    const def = e.target.closest('[data-address-default]');
    if (def) {
      const form = $('[data-address-form="' + def.dataset.addressDefault + '"]');
      $('[name="address[default]"]', form).checked = true;
      def.disabled = true;
      form.submit();
    }
  });
  $$('[data-address-form]').forEach((form) => form.addEventListener('submit', (e) => {
    if (!valid(form)) return e.preventDefault();
    const phone = $('[data-check="phone"]', form);
    if (phone) phone.value = mobile(phone.value);
    $('[type="submit"]', form).disabled = true;
  }));
  $$('[data-address-delete]').forEach((form) => form.addEventListener('submit', (e) => {
    if (!window.confirm('Delete this address?')) e.preventDefault();
  }));
  const failed = $('[data-form-errors]');
  if (failed) openAddress(failed.closest('[data-address-form]').dataset.addressForm);

  /* ---------- Account settings ---------- */
  let prefsAsked = false;
  const switches = $$('[data-pref]');
  async function loadPrefs() {
    if (prefsAsked) return;
    prefsAsked = true;
    try {
      const { profile: prefs } = await api('/profile');
      switches.forEach((s) => {
        s.setAttribute('aria-checked', String(Boolean(prefs[s.dataset.pref])));
        s.disabled = s.dataset.pref === 'sms_marketing' && !prefs.phone;
      });
    } catch (e) {
      prefsAsked = false;
      say("We couldn't load your choices. Try again in a moment.");
    }
  }
  switches.forEach((s) => s.addEventListener('click', async () => {
    const on = s.getAttribute('aria-checked') !== 'true';
    s.setAttribute('aria-checked', String(on));
    s.disabled = true;
    try {
      await api('/preferences', { [s.dataset.pref]: on });
      say(on ? 'Turned on.' : 'Turned off.');
    } catch (e) {
      s.setAttribute('aria-checked', String(!on));
      say("We couldn't save that. Try again.");
    }
    s.disabled = false;
  }));

  /* ---------- Wishlist ---------- */
  function wishlist() {
    const box = $('[data-wishes]');
    const note = $('[data-wish-note]');
    let started;

    let asked = null;
    const load = () => (asked = asked || api('/wishlist'));
    const count = (n) => $$('[data-wish-count]').forEach((el) => { el.textContent = n; });

    load().then((d) => count(d.items.length)).catch(() => { asked = null; count(''); });

    async function product(item) {
      if (!item.handle) return null;
      const res = await fetch((cfg.root || '/').replace(/\/$/, '') + '/products/' + encodeURIComponent(item.handle) + '.js');
      if (!res.ok) return null;
      const p = await res.json();
      return { p, v: p.variants.find((x) => String(x.id) === String(item.variant_id)) || (p.variants.length === 1 ? p.variants[0] : null) };
    }

    function options(p, v) {
      return v.options
        .map((value, i) => {
          const name = String((p.options[i] && p.options[i].name) || '');
          if (value === 'Default Title') return '';
          if (/size/i.test(name)) return 'Size ' + value;
          return /fit/i.test(name) && !/fit$/i.test(value) ? value + ' fit' : value;
        })
        .filter(Boolean)
        .join(', ');
    }

    function card(item, p, v) {
      const stock = v ? v.available : p.available;
      const el = make('article', 'aa-wish' + (stock ? '' : ' is-sold'));
      const link = make('a', 'aa-wish__pic');
      link.href = p.url + (v ? '?variant=' + v.id : '');
      const src = (v && v.featured_image && v.featured_image.src) || p.featured_image;
      if (src) {
        const img = make('img');
        img.src = src + (src.includes('?') ? '&' : '?') + 'width=600';
        img.alt = p.title;
        img.loading = 'lazy';
        link.append(img);
      }
      const info = make('div', 'aa-wish__info');
      const head = make('div', 'aa-wish__head');
      head.append(make('span', '', p.title), make('span', 'aa-nowrap', rupees((v || p).price / 100)));
      info.append(head, make('small', '', v ? options(p, v) : ''), make('em', '', stock ? 'In stock' : 'Out of stock'));

      /* Items saved without a size can't go straight to the cart. */
      const add = make(v || !stock ? 'button' : 'a', 'aa-btn', !stock ? 'Sold out' : v ? 'Move to cart' : 'Choose size');
      if (stock && !v) add.href = p.url;
      else { add.type = 'button'; add.disabled = !stock; }
      if (v) add.addEventListener('click', async () => {
        add.disabled = true;
        try {
          await addToCart(v.id);
        } catch (e) {
          add.disabled = false;
          return say((e.data && e.data.description) || "We couldn't add that to your cart. Try again.");
        }
        if (cfg.removeAfterCart === 'true') await remove(item, el).catch(() => {});
        else add.disabled = false;
        say(p.title + ' is in your cart.', 'View cart', () => { location.href = (cfg.root || '/').replace(/\/$/, '') + '/cart'; });
      });

      const cross = make('button', 'aa-wish__cross');
      cross.type = 'button';
      cross.setAttribute('aria-label', 'Remove ' + p.title);
      cross.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 5l14 14M19 5L5 19"/></svg>';
      cross.addEventListener('click', async () => {
        cross.disabled = true;
        try { await remove(item, el); say(p.title + ' removed.'); }
        catch (e) { cross.disabled = false; say("We couldn't remove that. Try again."); }
      });
      el.append(link, info, add, cross);
      return el;
    }

    async function remove(item, el) {
      await api('/wishlist/remove', { product_id: item.product_id, variant_id: item.variant_id });
      el.remove();
      count(box.children.length);
      empty();
    }

    function empty() {
      if (box.children.length) { note.hidden = true; return; }
      note.textContent = 'Nothing saved right now. Choose your size and fit on any product, then tap the heart to keep it here.';
      note.hidden = false;
    }

    async function addToCart(id) {
      const drawer = document.querySelector('cart-drawer') || document.querySelector('cart-notification');
      const body = { items: [{ id, quantity: 1 }] };
      if (drawer && drawer.getSectionsToRender) {
        body.sections = drawer.getSectionsToRender().map((x) => x.id);
        body.sections_url = location.pathname;
      }
      const res = await fetch((cfg.root || '/').replace(/\/$/, '') + '/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw Object.assign(new Error('cart'), { data });
      /* Keeps the header cart count right without opening the drawer over this page. */
      const html = data.sections && data.sections['cart-icon-bubble'];
      const bubble = document.getElementById('cart-icon-bubble');
      if (html && bubble) {
        const fresh = new DOMParser().parseFromString(html, 'text/html').querySelector('.shopify-section');
        if (fresh) bubble.innerHTML = fresh.innerHTML;
      }
    }

    async function draw() {
      if (started) return;
      started = true;
      try {
        const { items } = await load();
        const found = await Promise.all(items.map(async (item) => ({ item, got: await product(item).catch(() => null) })));
        box.replaceChildren(...found.filter((f) => f.got).map((f) => card(f.item, f.got.p, f.got.v)));
        count(box.children.length);
        empty();
      } catch (e) {
        started = false;
        asked = null;
        note.textContent = "We couldn't load your wishlist. Refresh the page to try again.";
      }
    }
    return { draw };
  }

  const params = new URLSearchParams(location.search);
  window.addEventListener('hashchange', () => { if (VIEWS.includes(location.hash.slice(1))) show(location.hash.slice(1)); });
  show(wanted(), { edit: params.get('edit') });
})();
