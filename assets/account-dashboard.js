/*
 * Andamen account dashboard.
 * Talks to the Andamen account backend through the Shopify app proxy (data-proxy on the root),
 * which identifies the logged-in customer itself. No secrets live in this file.
 */
(function () {
  'use strict';

  const root = document.querySelector('[data-account-dashboard]');
  if (!root) return;

  const PROXY = (root.dataset.proxy || '/apps/andamen').replace(/\/$/, '');
  const CURRENCY = root.dataset.currency || 'INR';
  const REMOVE_AFTER_CART = root.dataset.removeAfterCart === 'true';

  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: CURRENCY, maximumFractionDigits: 2 });
  const fmtMoney = (amount) => money.format(Number(amount) || 0);
  const fmtDate = (value) => {
    if (!value) return '';
    const date = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  /** Small DOM builder. Text is always set with textContent, never innerHTML. */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === false || value == null) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('data-') || key.startsWith('aria-') || ['href', 'src', 'alt', 'type', 'loading', 'width', 'height', 'role', 'target', 'rel', 'disabled', 'hidden'].includes(key)) {
        node.setAttribute(key, value === true ? '' : value);
      } else node[key] = value;
    }
    for (const child of children.flat()) {
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  async function api(path, options = {}) {
    const res = await fetch(`${PROXY}${path}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      /* non-JSON (e.g. proxy not set up) */
    }
    if (!res.ok) {
      const error = new Error((data && data.error) || `HTTP ${res.status}`);
      error.status = res.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function errorText(error, what) {
    if (error.status === 401) return `Please refresh the page to load your ${what}.`;
    if (error.status === 503) return `Your ${what} aren't available right now.`;
    return `We couldn't load your ${what}. Please try again in a moment.`;
  }

  function showMessage(box, type, text) {
    if (!box) return;
    box.hidden = !text;
    box.className = `customer-msg customer-msg--${type}`;
    box.textContent = text || '';
  }

  /* ------------------------------------------------------------------ */
  /* Tabs                                                                */
  /* ------------------------------------------------------------------ */

  const tabs = Array.from(root.querySelectorAll('[data-tab]'));
  const panels = Array.from(root.querySelectorAll('[data-panel]'));
  const loaded = new Set();

  function showTab(name, { updateHash = false, focus = false } = {}) {
    if (!tabs.some((t) => t.dataset.tab === name)) name = 'overview';
    tabs.forEach((t) => {
      const selected = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      if (selected && focus) t.focus();
    });
    panels.forEach((p) => {
      p.hidden = p.dataset.panel !== name;
    });
    if (updateHash) history.replaceState(null, '', `${location.pathname}${location.search}#${name}`);
    if (name === 'credits') loadCredits();
    if (name === 'wishlist') loadWishlist();
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab, { updateHash: true })));

  root.querySelector('[role="tablist"]').addEventListener('keydown', (event) => {
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    showTab(tabs[next].dataset.tab, { updateHash: true, focus: true });
  });

  root.addEventListener('click', (event) => {
    const link = event.target.closest('[data-goto]');
    if (!link) return;
    showTab(link.dataset.goto, { updateHash: true });
    const field = link.dataset.focus && root.querySelector(`[name="${link.dataset.focus}"]`);
    if (field) field.focus();
    else root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ------------------------------------------------------------------ */
  /* Overview counters (loaded once, in the background)                  */
  /* ------------------------------------------------------------------ */

  let creditsPromise = null;
  let wishlistPromise = null;
  const getCredits = () => (creditsPromise ||= api('/credits'));
  const getWishlist = () => (wishlistPromise ||= api('/wishlist'));

  getCredits()
    .then((data) => setText('[data-credit-balance]', fmtMoney(data.balance)))
    .catch(() => {}); // keep the balance Liquid already rendered
  getWishlist()
    .then((data) => setText('[data-wishlist-count]', String(data.items.length)))
    .catch(() => setText('[data-wishlist-count]', '—'));

  function setText(selector, text) {
    root.querySelectorAll(selector).forEach((node) => (node.textContent = text));
  }

  /* ------------------------------------------------------------------ */
  /* Profile + completion                                               */
  /* ------------------------------------------------------------------ */

  const PROMPTS = {
    first_name: 'Add your name',
    phone: 'Add your mobile number',
    gender: 'Tell us your gender',
    birthday: 'Add your birthday',
    anniversary: 'Add your anniversary',
    default_address: 'Save a delivery address',
  };

  function renderCompletion(completion) {
    const score = completion.score;
    setText('[data-completion-text]', `${score}%`);
    root.querySelectorAll('[data-completion-bar]').forEach((bar) => (bar.style.width = `${score}%`));
    root.querySelectorAll('[data-completion-progress]').forEach((bar) => bar.setAttribute('aria-valuenow', score));
    root.querySelectorAll('[data-completion-ring]').forEach((ring) => ring.style.setProperty('--score', score));

    const card = root.querySelector('[data-completion-card]');
    if (card) card.hidden = score >= 100;
    const sideCard = root.querySelector('[data-side-completion]');
    if (sideCard) sideCard.hidden = score >= 100;
    const sidePromo = root.querySelector('[data-side-promo]');
    if (sidePromo) sidePromo.hidden = score < 100;

    const list = root.querySelector('[data-completion-prompts]');
    if (!list) return;
    list.replaceChildren(
      ...completion.missing
        .filter((m) => PROMPTS[m.key])
        .map((m) =>
          el(
            'li',
            null,
            m.key === 'default_address'
              ? el('a', { href: '/account/addresses', text: PROMPTS[m.key] })
              : el('button', { type: 'button', class: 'link', 'data-goto': 'profile', 'data-focus': m.key, text: PROMPTS[m.key] })
          )
        )
    );
  }

  const profileForm = root.querySelector('[data-profile-form]');
  if (profileForm) {
    profileForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const message = profileForm.querySelector('[data-form-message]');
      const button = profileForm.querySelector('[data-submit]');
      profileForm.querySelectorAll('[data-error-for]').forEach((n) => {
        n.hidden = true;
        n.textContent = '';
      });
      profileForm.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
      showMessage(message, 'success', '');

      const body = {};
      for (const [key, value] of new FormData(profileForm).entries()) body[key] = String(value).trim();

      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      try {
        const data = await api('/profile', { method: 'POST', body });
        renderCompletion(data.completion);
        if (data.profile.phone) profileForm.elements.phone.value = data.profile.phone;
        const nameNode = root.querySelector('.acct__name');
        if (nameNode) nameNode.textContent = `Hi, ${data.profile.first_name || data.profile.email}`;
        const subNode = root.querySelector('.acct__email');
        if (subNode) subNode.textContent = data.profile.phone || data.profile.email;
        const smsToggle = root.querySelector('[data-sms-toggle]');
        if (smsToggle) {
          smsToggle.disabled = !data.profile.phone;
          const smsHelp = root.querySelector('[data-sms-help]');
          if (smsHelp && data.profile.phone) smsHelp.textContent = 'Offers and order updates on your mobile';
        }
        showMessage(message, 'success', 'Your profile has been saved.');
      } catch (error) {
        const fields = error.data && error.data.fields;
        if (fields) {
          for (const [key, text] of Object.entries(fields)) {
            const slot = profileForm.querySelector(`[data-error-for="${key}"]`);
            const input = profileForm.elements[key];
            if (slot) {
              slot.textContent = text;
              slot.hidden = false;
            }
            if (input) input.setAttribute('aria-invalid', 'true');
          }
          showMessage(message, 'error', 'Please check the highlighted fields.');
        } else {
          showMessage(message, 'error', error.status === 401 ? 'Your session has expired. Please refresh and try again.' : "We couldn't save your profile. Please try again.");
        }
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Store credits                                                      */
  /* ------------------------------------------------------------------ */

  async function loadCredits() {
    if (loaded.has('credits')) return;
    loaded.add('credits');
    const box = root.querySelector('[data-credits]');
    try {
      renderCredits(box, await getCredits());
    } catch (error) {
      loaded.delete('credits');
      creditsPromise = null;
      box.replaceChildren(el('div', { class: 'acct__empty' }, el('p', { text: errorText(error, 'credits') })));
    }
  }

  function renderCredits(box, data) {
    const utilisation = data.earned > 0 ? Math.round((data.spent / data.earned) * 100) : 0;

    const summary = el(
      'div',
      { class: 'acct__credit-hero' },
      el('div', null, el('p', { class: 'acct__stat-label', text: 'Available balance' }), el('p', { class: 'acct__credit-balance', text: fmtMoney(data.balance) })),
      data.balance > 0 ? el('a', { href: '/collections/all', class: 'acct__hero-link', text: 'Shop with credits' }) : null
    );

    const stats = el(
      'div',
      { class: 'acct__stats acct__stats--3' },
      statTile('Total received', fmtMoney(data.earned)),
      statTile('Total used', fmtMoney(data.spent)),
      statTile('Used so far', `${utilisation}%`)
    );

    const expiring = data.expiring && data.expiring.length
      ? el(
          'div',
          { class: 'acct__card acct__expiring' },
          el('h3', { class: 'h5', text: 'Expiring soon' }),
          el('ul', { role: 'list' }, data.expiring.slice(0, 5).map((e) => el('li', null, el('strong', { text: fmtMoney(e.amount) }), ` expires on ${fmtDate(e.expiry_date)}`)))
        )
      : null;

    let history;
    if (!data.history.length) {
      history = el('div', { class: 'acct__empty' }, el('p', { text: 'No credit activity yet. Refunds you take as Andamen credit will show up here.' }));
    } else {
      history = el(
        'div',
        { class: 'acct__card' },
        el('h3', { class: 'h5', text: 'Credit history' }),
        el(
          'table',
          { class: 'acct__table' },
          el('thead', null, el('tr', null, ['Date', 'Details', 'Expires', 'Amount'].map((h) => el('th', { scope: 'col', text: h })))),
          el(
            'tbody',
            null,
            data.history.map((h) =>
              el(
                'tr',
                null,
                el('td', { 'data-label': 'Date', text: fmtDate(h.date) }),
                el('td', { 'data-label': 'Details', text: h.description || (h.type === 'credit' ? 'Credit added' : 'Credit used') }),
                el('td', { 'data-label': 'Expires', text: h.type === 'credit' && h.expiry_date ? fmtDate(h.expiry_date) : '—' }),
                el('td', { 'data-label': 'Amount', class: h.type === 'credit' ? 'acct__plus' : 'acct__minus', text: `${h.type === 'credit' ? '+' : '−'}${fmtMoney(Math.abs(h.amount))}` })
              )
            )
          )
        )
      );
    }

    const help = el('p', { class: 'acct__help', text: 'Your credit appears as a payment option at checkout when you’re signed in.' });
    box.replaceChildren(summary, stats, expiring, history, help);
  }

  function statTile(label, value) {
    return el('div', { class: 'acct__stat' }, el('span', { class: 'acct__stat-label', text: label }), el('span', { class: 'acct__stat-value', text: value }));
  }

  /* ------------------------------------------------------------------ */
  /* Wishlist                                                           */
  /* ------------------------------------------------------------------ */

  async function loadWishlist() {
    if (loaded.has('wishlist')) return;
    loaded.add('wishlist');
    const box = root.querySelector('[data-wishlist]');
    try {
      const data = await getWishlist();
      await renderWishlist(box, data.items);
    } catch (error) {
      loaded.delete('wishlist');
      wishlistPromise = null;
      box.replaceChildren(el('div', { class: 'acct__empty' }, el('p', { text: errorText(error, 'wishlist') })));
    }
  }

  async function fetchProduct(handle) {
    if (!handle) return null;
    try {
      const res = await fetch(`/products/${encodeURIComponent(handle)}.js`, { headers: { Accept: 'application/json' } });
      return res.ok ? await res.json() : null;
    } catch (_) {
      return null;
    }
  }

  async function renderWishlist(box, items) {
    setText('[data-wishlist-count]', String(items.length));
    if (!items.length) {
      box.replaceChildren(
        el('div', { class: 'acct__empty' }, el('p', { text: 'Your wishlist is empty. Tap the heart on any product to save it here.' }), el('a', { href: '/collections/all', class: 'button', text: 'Explore products' }))
      );
      return;
    }

    // Live price and stock from the storefront (Flits stores a snapshot only).
    const products = await Promise.all(items.map((item) => fetchProduct(item.handle)));
    const grid = el('ul', { class: 'acct__wishlist', role: 'list' });

    items.forEach((item, i) => {
      const product = products[i];
      if (!product) return; // product deleted or unpublished
      const variant =
        (item.variant_id && product.variants.find((v) => String(v.id) === String(item.variant_id))) ||
        (product.variants.length === 1 ? product.variants[0] : null);
      const available = variant ? variant.available : product.available;
      const price = variant ? variant.price : product.price;
      const compareAt = variant ? variant.compare_at_price : product.compare_at_price;
      const image = (variant && variant.featured_image && variant.featured_image.src) || product.featured_image || item.image;
      const url = variant ? `${product.url}?variant=${variant.id}` : product.url;

      const card = el(
        'li',
        { class: 'acct__wish' },
        el('a', { href: url, class: 'acct__wish-img' }, image ? el('img', { src: sizedImage(image, 400), alt: product.title, loading: 'lazy', width: 400, height: 500 }) : null),
        el(
          'div',
          { class: 'acct__wish-body' },
          el('a', { href: url, class: 'acct__wish-title', text: product.title }),
          variant && variant.title !== 'Default Title' ? el('p', { class: 'acct__muted acct__m0', text: variant.title }) : null,
          el(
            'p',
            { class: 'acct__wish-price' },
            compareAt && compareAt > price ? el('s', { class: 'acct__muted', text: fmtMoney(compareAt / 100) }) : null,
            ' ',
            fmtMoney(price / 100)
          ),
          !available ? el('p', { class: 'acct__minus acct__m0', text: 'Out of stock' }) : null
        ),
        el(
          'div',
          { class: 'acct__wish-actions' },
          variant
            ? el('button', { type: 'button', class: 'button acct__btn-sm', 'data-move': variant.id, disabled: !available, text: available ? 'Move to cart' : 'Sold out' })
            : el('a', { href: url, class: 'button acct__btn-sm', text: 'Choose size' }),
          el('button', { type: 'button', class: 'link acct__wish-remove', 'data-remove': '', text: 'Remove' })
        )
      );
      card._item = item;
      grid.append(card);
    });

    box.replaceChildren(grid);
    setText('[data-wishlist-count]', String(grid.children.length));
  }

  function sizedImage(src, width) {
    if (!/^(https?:)?\/\//.test(src)) return src;
    try {
      const url = new URL(src, location.origin);
      url.searchParams.set('width', String(width));
      return url.toString();
    } catch (_) {
      return src;
    }
  }

  async function removeWish(card) {
    const item = card._item;
    await api('/wishlist/remove', { method: 'POST', body: { product_id: item.product_id, variant_id: item.variant_id } });
    card.remove();
    const left = root.querySelectorAll('.acct__wish').length;
    setText('[data-wishlist-count]', String(left));
    if (!left) renderWishlist(root.querySelector('[data-wishlist]'), []);
  }

  async function refreshCartBubble() {
    try {
      const res = await fetch('/?sections=cart-icon-bubble');
      const sections = await res.json();
      const html = sections['cart-icon-bubble'];
      const target = document.getElementById('cart-icon-bubble');
      if (html && target) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const fresh = doc.querySelector('.shopify-section');
        if (fresh) target.innerHTML = fresh.innerHTML;
      }
    } catch (_) {
      /* the cart still updated; the icon will refresh on next page load */
    }
  }

  root.querySelector('[data-wishlist]')?.addEventListener('click', async (event) => {
    const message = root.querySelector('[data-wishlist-message]');
    const moveBtn = event.target.closest('[data-move]');
    const removeBtn = event.target.closest('[data-remove]');
    const card = event.target.closest('.acct__wish');
    if (!card || (!moveBtn && !removeBtn)) return;

    const button = moveBtn || removeBtn;
    button.disabled = true;
    try {
      if (moveBtn) {
        const res = await fetch('/cart/add.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items: [{ id: Number(moveBtn.dataset.move), quantity: 1 }] }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.description || 'Could not add to cart');
        }
        await refreshCartBubble();
        if (REMOVE_AFTER_CART) await removeWish(card).catch(() => {});
        showMessage(message, 'success', `${card.querySelector('.acct__wish-title').textContent} was added to your cart.`);
      } else {
        await removeWish(card);
        showMessage(message, 'success', 'Removed from your wishlist.');
      }
    } catch (error) {
      showMessage(message, 'error', error.message && !/^HTTP|upstream/.test(error.message) ? error.message : 'Something went wrong. Please try again.');
    } finally {
      if (document.body.contains(button)) button.disabled = false;
    }
  });

  /* ------------------------------------------------------------------ */
  /* Communication preferences                                          */
  /* ------------------------------------------------------------------ */

  const prefsForm = root.querySelector('[data-preferences-form]');
  if (prefsForm) {
    const sms = prefsForm.querySelector('[data-sms-toggle]');
    const smsHelp = prefsForm.querySelector('[data-sms-help]');
    const message = prefsForm.querySelector('[data-form-message]');

    // Load the real consent states (SMS isn't available in Liquid).
    api('/profile')
      .then((data) => {
        prefsForm.elements.email_marketing.checked = data.profile.email_marketing;
        sms.checked = data.profile.sms_marketing;
        sms.disabled = !data.profile.phone;
        if (!data.profile.phone) smsHelp.textContent = 'Add your mobile number in My profile to turn this on.';
        renderCompletion(data.completion);
      })
      .catch(() => {
        smsHelp.textContent = 'Not available right now.';
      });

    prefsForm.addEventListener('change', async (event) => {
      const input = event.target;
      if (input.type !== 'checkbox') return;
      input.disabled = true;
      showMessage(message, 'success', '');
      try {
        const data = await api('/preferences', { method: 'POST', body: { [input.name]: input.checked } });
        prefsForm.elements.email_marketing.checked = data.email_marketing;
        sms.checked = data.sms_marketing;
        showMessage(message, 'success', 'Preferences saved.');
      } catch (error) {
        input.checked = !input.checked;
        showMessage(message, 'error', (error.data && error.data.message) || "We couldn't save that. Please try again.");
      } finally {
        input.disabled = input === sms ? !(profileForm && profileForm.elements.phone.value) : false;
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Return / exchange nudge                                            */
  /* ------------------------------------------------------------------ */

  const dialog = root.querySelector('[data-return-dialog]');
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-return-url]');
    if (!button) return;
    const url = button.dataset.returnUrl;
    if (!dialog || typeof dialog.showModal !== 'function') {
      window.open(url, '_blank', 'noopener');
      return;
    }
    dialog.querySelector('[data-return-continue]').href = url;
    dialog.querySelector('[data-return-order]').textContent = `Order ${button.dataset.orderName}`;
    dialog.showModal();
  });
  dialog?.querySelector('[data-return-continue]').addEventListener('click', () => dialog.close());
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close(); // click on backdrop
  });

  /* ------------------------------------------------------------------ */

  window.addEventListener('hashchange', () => showTab(location.hash.replace('#', '') || 'overview'));
  showTab(location.hash.replace('#', '') || 'overview');
})();
