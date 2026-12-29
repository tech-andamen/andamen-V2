/* ==========================================================
   SIDE CART / CART PAGE
   ========================================================== */

// Close buttons. Listens on the document, so it still works after the side cart is redrawn.
document.addEventListener('click', (event) => {
  const closeButton = event.target.closest('[data-bag-close]');
  if (closeButton) closeButton.closest('cart-drawer')?.close();
});

// Bill summary: closes after a choice, a click outside, or Esc.
const closeBagMenus = (except) => {
  document.querySelectorAll('[data-bag-menu][open]').forEach((menu) => {
    if (menu !== except) menu.open = false;
  });
};

document.addEventListener('click', (event) => {
  const menu = event.target.closest('[data-bag-menu]');
  closeBagMenus(event.target.closest('button') ? null : menu);
  // The close button of the bill summary is hidden now, so move the focus back to the total.
  if (event.target.closest('[data-bag-bill-close]')) menu.querySelector('summary').focus();
});

// Capture phase: Esc closes an open menu first, and the side cart only on the next press.
document.addEventListener(
  'keyup',
  (event) => {
    const openMenu = document.querySelector('[data-bag-menu][open]');
    if (event.code !== 'Escape' || !openMenu) return;
    event.stopPropagation();
    closeBagMenus();
    openMenu.querySelector('summary').focus();
  },
  true
);

// Three-dot menu on a side cart item: the row slides to the left and shows the two actions behind it.
const setBagItemMenu = (item, open) => {
  item.classList.toggle('bag-item--open', open);
  item.querySelector('[data-bag-item-menu]').setAttribute('aria-expanded', open);
};

// Capture phase, because the wishlist app stops the click on its own button.
document.addEventListener(
  'click',
  (event) => {
    const dots = event.target.closest('[data-bag-item-menu]');
    const item = dots?.closest('.bag-item');
    const open = item ? !item.classList.contains('bag-item--open') : false;

    // One menu at a time. A tap on an action, on the row or anywhere else closes it too.
    document.querySelectorAll('.bag-item--open').forEach((openItem) => setBagItemMenu(openItem, false));
    if (!open) return;

    setBagItemMenu(item, true);
    // Opened with the keyboard: go to the first action.
    if (event.detail === 0) item.querySelector('.bag-item__actions a, .bag-item__actions button')?.focus();
  },
  true
);

// Move to Wishlist for logged-out customers: after the login they come back to the page they were on.
document.addEventListener('click', (event) => {
  const loginLink = event.target.closest('[data-bag-login]');
  if (!loginLink) return;
  const page = encodeURIComponent(window.location.pathname + window.location.search);
  loginLink.href = `/customer_authentication/login?return_to=${page}`;
});

// Esc closes the item menu first, and the side cart only on the next press.
document.addEventListener(
  'keyup',
  (event) => {
    const item = document.querySelector('.bag-item--open');
    if (event.code !== 'Escape' || !item) return;
    event.stopPropagation();
    setBagItemMenu(item, false);
    item.querySelector('[data-bag-item-menu]').focus();
  },
  true
);

// Stock limit: Shopify can add all the stock it has and still answer with an error.
// Then the side cart shows an old quantity, so redraw it and keep the message.
document.addEventListener('shopify:cart:error', async (event) => {
  const drawerItems = event.target.closest?.('cart-drawer-items');
  if (!drawerItems || event.code !== 'INVALID') return;

  const response = await fetch(`${routes.cart_url}?sections=cart-drawer,cart-icon-bubble`).catch(() => null);
  if (!response?.ok) return;
  const sections = await response.json();
  // Stop if the side cart was already redrawn, or another change is still being saved.
  if (!drawerItems.isConnected || CartItems.pendingQuantitySaves.size) return;

  const drawer = drawerItems.closest('cart-drawer');
  const errorText = [...drawer.querySelectorAll('.cart-item__error-text')].find((text) => text.textContent.trim());
  const line = errorText?.closest('.cart-item__error').id.split('-').pop();
  if (!line) return;

  const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
  const newDrawer = parse(sections['cart-drawer']).querySelector('.drawer__inner');
  const quantityId = `#Drawer-quantity-${line}`;
  const newQuantity = newDrawer?.querySelector(quantityId)?.value;
  if (!newQuantity || newQuantity === drawer.querySelector(quantityId)?.value) return;

  const message = errorText.textContent;
  drawer.querySelector('.drawer__inner').innerHTML = newDrawer.innerHTML;
  drawer.querySelector(`#CartDrawer-LineItemError-${line} .cart-item__error-text`).textContent = message;

  const bubble = document.getElementById('cart-icon-bubble');
  const newBubble = parse(sections['cart-icon-bubble']).querySelector('.shopify-section');
  if (bubble && newBubble) bubble.innerHTML = newBubble.innerHTML;

  if (drawer.classList.contains('active')) {
    trapFocus(drawer, drawer.querySelector(`#CartDrawer-Item-${line} [name="plus"]`));
  }
});

// Pin code check and delivery dates in the side cart.
// Uses the same browser storage names as the product page check, so both share the pin code and dates.
{
  const PIN_KEY = 'user_pincode';
  const DATES_KEY = 'andamen_edd_cache_v1';
  const DATES_MAX_AGE = 30 * 60 * 1000;
  const STANDARD = 'STD';
  const INVALID = 'INVALID';

  const drawer = document.querySelector('cart-drawer');
  const getRoot = () => drawer.querySelector('[data-bag-pin]');
  const getRows = () => [...drawer.querySelectorAll('[data-bag-pin-row]')];
  const getSkus = () => [
    ...new Set(getRows().filter((row) => !('sendOn' in row.dataset)).map((row) => row.getAttribute('variant-sku'))),
  ];

  // Storage can be blocked in private windows. The check then still works, but nothing is saved.
  const read = (storageName, key) => {
    try {
      return window[storageName].getItem(key);
    } catch {
      return null;
    }
  };
  const write = (storageName, key, value) => {
    try {
      window[storageName].setItem(key, value);
    } catch {}
  };

  const isPin = (pin) => /^[1-9]\d{5}$/.test(pin);
  let currentPin = (read('localStorage', PIN_KEY) || '').trim();
  let fresh = {}; // Results of the last check, by SKU.
  let lastCheck = 0;
  let isChanging = false; // True after a tap on Change, until the next result.

  const readDates = () => {
    try {
      return JSON.parse(read('localStorage', DATES_KEY)) || {};
    } catch {
      return {};
    }
  };
  const isRecent = (entry) =>
    Date.now() - entry.t < DATES_MAX_AGE && new Date(entry.t).toDateString() === new Date().toDateString();
  const savedResult = (pin, sku) => {
    const entry = readDates()[`${pin}|${sku}`];
    return entry && isRecent(entry) ? entry.d : undefined;
  };
  const saveResults = (pin, results) => {
    const dates = Object.fromEntries(Object.entries(readDates()).filter(([, entry]) => isRecent(entry)));
    Object.entries(results).forEach(([sku, result]) => {
      if (result) dates[`${pin}|${sku}`] = { d: result, t: Date.now() };
    });
    write('localStorage', DATES_KEY, JSON.stringify(dates));
  };

  // India Post: true (exists), false (does not exist) or null (no answer within 4 seconds).
  const pinExists = async (pin) => {
    const saved = read('sessionStorage', `pin_valid_${pin}`);
    if (saved) return saved === '1';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, { signal: controller.signal });
      const [result] = await response.json();
      const exists = result.Status === 'Success' && result.PostOffice?.length > 0;
      if (!exists && !['Error', '404'].includes(result.Status)) return null;
      write('sessionStorage', `pin_valid_${pin}`, exists ? '1' : '0');
      return exists;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // Result for each SKU: a date, STANDARD, INVALID, or null when the delivery service has no answer.
  const lookUp = async (pin, skus) => {
    const results = Object.fromEntries(skus.map((sku) => [sku, null]));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      if (skus.length) {
        const response = await fetch('/apps/andamen/delivery-timeline-v-shopify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pincode: pin, ndd: false, variantSkuList: skus }),
          signal: controller.signal,
        });
        const { data } = response.ok ? await response.json() : {};
        skus.forEach((sku) => {
          const item = data?.[sku];
          if (item) results[sku] = (item.status === true && item.data?.[0]?.bufferedDeliveryDate) || STANDARD;
        });
      }
    } catch {
      // Every SKU keeps null.
    } finally {
      clearTimeout(timer);
    }

    const hasDate = skus.some((sku) => results[sku] && results[sku] !== STANDARD);
    if (!hasDate && (await pinExists(pin)) === false) skus.forEach((sku) => (results[sku] = INVALID));
    return results;
  };

  const formatDay = (value) => {
    const date = new Date(value);
    return isNaN(date) ? '' : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };

  const resultText = (text, result) => {
    if (result === STANDARD) return text.textStandard;
    if (result === INVALID) return text.textInvalid;
    return result ? `${text.textDate} ${formatDay(result)}` : text.textUnavailable;
  };

  // The bar shows one result for the whole bag: the latest one, so the promise holds for every item.
  const latestResult = (results) => {
    const time = (result) => (result === STANDARD ? Date.now() + 5 * 24 * 60 * 60 * 1000 : new Date(result).getTime());
    return results.filter(Boolean).sort((a, b) => time(b) - time(a))[0] || null;
  };

  // The popup shows either the empty form, or one result row with the same result as the bar.
  const paintPopup = (root, state, before = '', strong = '', pin = '') => {
    const showAnswer = Boolean(state) && !isChanging;
    root.querySelector('[data-bag-pin-entry]').hidden = showAnswer;
    root.querySelector('[data-bag-pin-answer]').hidden = !showAnswer;
    root.querySelector('[data-bag-pin-state]').dataset.bagPinState = state;
    root.querySelector('[data-bag-pin-before]').textContent = before;
    root.querySelector('[data-bag-pin-strong]').textContent = strong;
    root.querySelector('[data-bag-pin-place-pin]').textContent = pin;
    // An e-gift card has a date but no pin code.
    root.querySelector('[data-bag-pin-place]').hidden = !pin;
    root.querySelector('[data-bag-pin-change]').hidden = !pin;
  };

  const paint = () => {
    const root = getRoot();
    if (!root) return;
    const text = root.dataset;
    const results = [];
    let scheduled = '';
    let scheduledDay = '';

    getRows().forEach((row) => {
      const label = row.querySelector('[data-bag-pin-result]');
      if ('sendOn' in row.dataset) {
        const day = formatDay(row.dataset.sendOn);
        if (day) {
          scheduled = `${text.textScheduled} ${day}`;
          scheduledDay = day;
        }
        label.textContent = scheduled;
        row.hidden = !day;
        return;
      }
      const sku = row.getAttribute('variant-sku');
      const result = sku in fresh ? fresh[sku] : savedResult(currentPin, sku);
      results.push(result);
      row.hidden = !currentPin || result === undefined;
      if (row.hidden) return;
      label.textContent = resultText(text, result);
    });

    let barText = text.textPrompt;
    if (!results.length && scheduled) barText = scheduled;
    else if (currentPin && results.includes(undefined)) barText = `${text.textLoading} · ${currentPin}`;
    else if (currentPin && results.length) barText = `${resultText(text, latestResult(results))} · ${currentPin}`;
    root.querySelector('[data-bag-pin-text]').textContent = barText;

    const result = latestResult(results);
    if (!results.length && scheduled) paintPopup(root, 'date', text.textScheduled, scheduledDay);
    else if (!currentPin || !results.length) paintPopup(root, '');
    else if (results.includes(undefined)) paintPopup(root, 'loading', text.textLoading, '', currentPin);
    else if (!result) paintPopup(root, 'none', text.textUnavailable, '', currentPin);
    else if (result === STANDARD) paintPopup(root, 'days', text.textPopupStandard, text.textPopupDays, currentPin);
    else paintPopup(root, 'date', text.textDate, formatDay(result), currentPin);
  };

  // Checks a pin code. It is saved only when it exists. Returns false for a pin code that does not exist.
  const check = async (pin) => {
    const checkId = ++lastCheck;
    const skus = getSkus();
    const results = await lookUp(pin, skus);
    if (checkId !== lastCheck) return true;

    const exists = skus.length ? !Object.values(results).includes(INVALID) : (await pinExists(pin)) !== false;
    if (exists) {
      currentPin = pin;
      write('localStorage', PIN_KEY, pin);
      saveResults(pin, results);
      // If the delivery service failed, keep a date that was already saved.
      fresh = Object.fromEntries(skus.map((sku) => [sku, results[sku] ?? savedResult(pin, sku) ?? null]));
    } else if (pin === currentPin) {
      currentPin = '';
      fresh = {};
      try {
        localStorage.removeItem(PIN_KEY);
      } catch {}
    }
    paint();
    return exists;
  };

  const showError = (message) => {
    const root = getRoot();
    root.querySelector('[data-bag-pin-error]').textContent = message;
    root.querySelector('#pincode').setAttribute('aria-invalid', message !== '');
  };

  if (drawer) {
    document.addEventListener('click', (event) => {
      if (event.target.closest('[data-bag-pin-open]')) {
        isChanging = false;
        getRoot().querySelector('#pincode').value = '';
        showError('');
        paint();
        getRoot().querySelector('[data-bag-pin-popup]').showModal();
      }
      if (event.target.closest('[data-bag-pin-change]')) {
        const input = getRoot().querySelector('#pincode');
        isChanging = true;
        input.value = '';
        showError('');
        paint();
        input.focus();
      }
      // The X, or a click on the dark area around the popup.
      if (event.target.closest('[data-bag-pin-close]') || event.target.matches('[data-bag-pin-popup]')) {
        event.target.closest('[data-bag-pin-popup]').close();
      }
    });

    document.addEventListener('input', (event) => {
      if (event.target.id === 'pincode') event.target.value = event.target.value.replace(/\D/g, '');
    });

    // Capture phase: the side cart treats every change and submit inside it as a quantity change.
    document.addEventListener(
      'change',
      (event) => {
        if (event.target.id === 'pincode') event.stopPropagation();
      },
      true
    );
    document.addEventListener(
      'submit',
      async (event) => {
        if (!event.target.matches('[data-bag-pin-form]')) return;
        event.preventDefault();
        event.stopPropagation();
        const input = event.target.querySelector('#pincode');
        const button = event.target.querySelector('#check_Pincode');
        if (button.getAttribute('aria-disabled') === 'true') return;

        const pin = input.value.trim();
        const { textFormat, textInvalid } = getRoot().dataset;
        showError(isPin(pin) ? '' : textFormat);
        if (!isPin(pin)) return;

        button.setAttribute('aria-disabled', 'true');
        const exists = await check(pin);
        button.removeAttribute('aria-disabled');
        if (exists) {
          isChanging = false;
          paint();
          getRoot().querySelector('[data-bag-pin-change]').focus();
        } else {
          showError(textInvalid);
          input.select();
        }
      },
      true
    );

    // Esc closes only the popup, not the side cart behind it.
    let escClosedPopup = false;
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.code === 'Escape') escClosedPopup = Boolean(drawer.querySelector('dialog[open]'));
      },
      true
    );
    document.addEventListener(
      'keyup',
      (event) => {
        if (event.code !== 'Escape' || !escClosedPopup) return;
        event.stopPropagation();
        escClosedPopup = false;
      },
      true
    );

    // Show saved dates at once after each redraw, and check again each time the side cart opens.
    let paintedRoot;
    let wasOpen = false;
    const sync = () => {
      const root = getRoot();
      const isOpen = drawer.classList.contains('active');
      const justOpened = isOpen && !wasOpen;
      const redrawn = root && root !== paintedRoot;
      wasOpen = isOpen;
      paintedRoot = root;
      if (justOpened) {
        const pin = (read('localStorage', PIN_KEY) || '').trim();
        if (pin && pin !== currentPin) fresh = {};
        currentPin = pin || currentPin;
        if (!isPin(currentPin)) currentPin = '';
      }
      if (!justOpened && !redrawn) return;
      paint();
      const hasNewItem = getSkus().some((sku) => !(sku in fresh) && savedResult(currentPin, sku) === undefined);
      if (isOpen && currentPin && getSkus().length && (justOpened || hasNewItem)) check(currentPin);
    };
    new MutationObserver(sync).observe(drawer, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
    sync();
  }
}

// Discount codes in the side cart. Saves the codes on the cart and redraws the side cart.
// Answers with the new cart, or null when it fails.
const saveBagCodes = async (codes) => {
  // No checkout while the price is changing. The redraw brings a fresh button.
  const checkout = document.getElementById('CartDrawer-Checkout');
  const wasDisabled = checkout?.disabled;
  if (checkout) checkout.disabled = true;

  const response = await fetch(routes.cart_update_url, {
    ...fetchConfig(),
    body: JSON.stringify({ discount: codes.join(','), sections: 'cart-drawer,cart-icon-bubble' }),
  }).catch(() => null);
  const cart = response?.ok ? await response.json().catch(() => null) : null;
  const html = cart?.sections?.['cart-drawer'];
  if (!html) {
    if (checkout) checkout.disabled = wasDisabled;
    return null;
  }

  const newDrawer = new DOMParser().parseFromString(html, 'text/html').querySelector('.drawer__inner');
  const drawerInner = document.querySelector('cart-drawer .drawer__inner');
  // Close the popup first, so it does not come back after the redraw.
  drawerInner.querySelector('dialog[open]')?.close();
  drawerInner.innerHTML = newDrawer.innerHTML;
  return cart;
};

const getBagCodes = () => [
  ...new Set([...document.querySelectorAll('[data-bag-coupon]')].map((button) => button.dataset.bagCoupon.toLowerCase())),
];

// Codes the customer removed, or Shopify refused. Closing the popup does not apply these again.
const skippedBagCodes = new Set();

// Applies one code. Answers true when Shopify accepts it. Otherwise the old codes come back.
const applyBagCode = async (code) => {
  const oldCodes = getBagCodes();
  if (oldCodes.includes(code.toLowerCase())) return true;
  const cart = await saveBagCodes([code]);
  if (cart?.discount_codes?.some((item) => item.applicable && item.code.toLowerCase() === code.toLowerCase())) {
    document.querySelector('cart-drawer .drawer__inner').focus();
    return true;
  }
  if (cart) {
    skippedBagCodes.add(code.toLowerCase());
    await saveBagCodes(oldCodes);
  }
  return false;
};

// Remove link of a coupon: takes the code off. The bill summary or discount popup it was in stays open.
document.addEventListener('click', async (event) => {
  const removeButton = event.target.closest('[data-bag-coupon]');
  if (!removeButton || removeButton.disabled) return;
  removeButton.disabled = true;
  const removedCode = removeButton.dataset.bagCoupon.toLowerCase();
  const wasInPopup = removeButton.closest('[data-bag-offer-popup]');
  const wasInBill = removeButton.closest('.bag-bottom__bill');
  const cart = await saveBagCodes(getBagCodes().filter((code) => code !== removedCode));
  if (!cart) {
    removeButton.disabled = false;
    return;
  }
  skippedBagCodes.add(removedCode);
  const popup = document.querySelector('[data-bag-offer-popup]');
  if (wasInPopup && popup) {
    popup.showModal();
    return;
  }
  const bill = document.querySelector('.bag-bottom__bill');
  if (!bill) return;
  bill.open = Boolean(wasInBill);
  bill.querySelector('summary').focus();
});

// Discount popup in the side cart: opens from the offer strip and shows its terms.
// Theme settings > Side cart decides if a tap on the code copies it or applies it to the cart.
document.addEventListener('click', async (event) => {
  if (event.target.closest('[data-bag-offer-open]')) {
    document.querySelector('[data-bag-offer-popup]').showModal();
    return;
  }

  const popup = event.target.closest('[data-bag-offer-popup]');
  if (!popup) return;
  if (event.target.closest('[data-bag-offer-close]')) popup.close();

  const termsButton = event.target.closest('[data-bag-offer-terms-open]');
  if (termsButton) {
    const terms = popup.querySelector('[data-bag-offer-terms]');
    terms.hidden = !terms.hidden;
    termsButton.setAttribute('aria-expanded', !terms.hidden);
  }

  const codeButton = event.target.closest('[data-bag-offer-code]');
  if (!codeButton || codeButton.disabled) return;
  const { bagOfferCode: code, textCopied, textError } = codeButton.dataset;

  if ('bagOfferApply' in codeButton.dataset) {
    codeButton.disabled = true;
    if (await applyBagCode(code)) {
      if (popup.open) popup.close();
      codeButton.disabled = false;
      return;
    }
    // Show the popup again with the reason.
    const newPopup = document.querySelector('[data-bag-offer-popup]');
    if (!newPopup) return;
    if (!newPopup.open) newPopup.showModal();
    newPopup.querySelector('[data-bag-offer-code]').disabled = false;
    newPopup.querySelector('.bag-offer__hint').textContent = textError;
    return;
  }

  try {
    await navigator.clipboard.writeText(code);
  } catch {
    // Some in-app browsers block the clipboard. Keep the code on screen, so the customer can still read it.
    return;
  }
  const label = codeButton.querySelector('[data-bag-offer-label]');
  label.textContent = textCopied;
  clearTimeout(codeButton.copyTimer);
  codeButton.copyTimer = setTimeout(() => (label.textContent = code), 2000);
});

// Closing the popup with the X or Esc can apply the code too, when that option is chosen.
// The close event does not bubble, so listen in the capture phase.
document.addEventListener(
  'close',
  (event) => {
    const codeButton = event.target.querySelector?.('[data-bag-offer-apply="close"]');
    if (!codeButton || codeButton.disabled) return;
    const code = codeButton.dataset.bagOfferCode;
    if (!skippedBagCodes.has(code.toLowerCase())) applyBagCode(code);
  },
  true
);

// The discount popup also opens by itself when the cart reaches a new offer level.
// The level is remembered for the visit, so the same coupon does not open again on every page.
{
  const LEVEL_KEY = 'bag_offer_level';
  const drawer = document.querySelector('cart-drawer');
  let level = 0;
  try {
    level = Number(sessionStorage.getItem(LEVEL_KEY)) || 0;
  } catch {}
  let openPopup = null;
  let timer;

  const checkLevel = () => {
    if (!drawer.classList.contains('active')) return;
    const popup = drawer.querySelector('[data-bag-offer-auto]');

    // Adding a product redraws the side cart twice. Bring the popup back if the second redraw removed it.
    const wasRemoved = openPopup?.open && !openPopup.isConnected;
    if (openPopup && !openPopup.isConnected) openPopup = null;

    const newLevel = Number(popup?.dataset.bagOfferAuto) || 0;
    const isUnlocked = newLevel > level && !('bagOfferApplied' in popup.dataset);
    if ((isUnlocked || (wasRemoved && popup)) && !popup.open) {
      // Wait while another popup is open.
      if (drawer.querySelector('dialog[open]')) return;
      popup.showModal();
      openPopup = popup;
    }
    level = newLevel;
    try {
      sessionStorage.setItem(LEVEL_KEY, level);
    } catch {}
  };

  if (drawer) {
    // A short wait lets the side cart slide in and finish its redraw first.
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(checkLevel, 400);
    }).observe(drawer, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
}

// You may also like: the Swipe button moves the row one step, and back to the start from the end.
document.addEventListener('click', (event) => {
  const swipeButton = event.target.closest('[data-bag-more-swipe]');
  if (!swipeButton) return;
  const row = swipeButton.closest('.bag-more').querySelector('.bag-more__cards');
  const isAtEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  row.scrollTo({ left: isAtEnd ? 0 : row.scrollLeft + row.querySelector('li').offsetWidth * 2, behavior });
});

// Gift wrap row: opens the popup of the Wrapped app, which lives inside the app's own block.
{
  const getGiftBlock = () => document.querySelector('cart-drawer [data-bag-gift] wrapped-gift-block');

  document.addEventListener('click', async (event) => {
    const row = event.target.closest('[data-bag-gift-open]');
    if (!row || row.getAttribute('aria-busy') === 'true') return;

    // The app draws its button a moment after its block, so wait for it for up to 5 seconds.
    const getLauncher = () =>
      getGiftBlock()?.shadowRoot?.querySelector('gift-block-launcher:not([inert]) .gift-block__launcher');
    row.setAttribute('aria-busy', 'true');
    for (let tries = 0; tries < 25 && !getLauncher(); tries++) await new Promise((done) => setTimeout(done, 200));
    row.removeAttribute('aria-busy');
    getLauncher()?.click();
  });

  // Esc in the gift popup must not close the side cart behind it.
  // The popup closes on key down and the side cart on key up, so remember on key down that the popup was open.
  let escFromGift = false;
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'Escape' && !event.repeat) {
        escFromGift = Boolean(getGiftBlock()?.shadowRoot?.querySelector('dialog[open]'));
      }
    },
    true
  );
  document.addEventListener(
    'keyup',
    (event) => {
      if (event.code !== 'Escape' || !escFromGift) return;
      escFromGift = false;
      event.stopPropagation();
    },
    true
  );
}

// GoKwik checkout button: starts disabled, and works as soon as GoKwik has loaded.
// Each redraw of the side cart brings a new disabled button, which is enabled straight away.
{
  const drawer = document.querySelector('cart-drawer');
  const enableCheckout = () => {
    if (!window.gokwikIsLoaded) return;
    drawer.querySelectorAll('[data-gokwik-wait]').forEach((button) => {
      button.removeAttribute('data-gokwik-wait');
      button.disabled = false;
    });
  };

  if (drawer?.querySelector('.gokwik-checkout')) {
    window.addEventListener('gokwikLoaded', () => {
      window.gokwikIsLoaded = true;
      enableCheckout();
    });
    new MutationObserver(enableCheckout).observe(drawer, { childList: true, subtree: true });
    enableCheckout();
  }
}

// Checkout tracking: the same event as the current theme, with the delivery date of each item.
document.addEventListener('click', (event) => {
  if (!event.target.closest('#ndd-tracking')) return;

  const drawer = document.querySelector('cart-drawer');
  const text = drawer.querySelector('[data-bag-pin]')?.dataset || {};
  const dates = {};
  drawer.querySelectorAll('[data-bag-pin-row]:not([hidden])').forEach((row) => {
    dates[row.getAttribute('variant-sku')] = row
      .querySelector('[data-bag-pin-result]')
      .textContent.replace(text.textDate, '')
      .replace(text.textScheduled, '')
      .trim();
  });

  const products = [...drawer.querySelectorAll('.bag-item')].map((item) => {
    const name = item.querySelector('.cart-item__name');
    const sku = item.dataset.sku;
    return { sku, name: name.textContent.trim(), link: name.getAttribute('href'), shipping_date: dates[sku] || '' };
  });

  let pincode = '';
  try {
    pincode = localStorage.getItem('user_pincode') || '';
  } catch {}

  const [day, month, year] = [
    new Date().getDate(),
    new Date().toLocaleDateString('en-US', { month: 'short' }),
    new Date().getFullYear(),
  ];
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'cart-drawer-edd-checkout',
    current_date: `${day} ${month} ${year}`,
    user_pincode: pincode,
    cart_count: products.length,
    cart_items: products,
    items: products.map(({ sku, name, shipping_date }) => ({
      item_id: sku,
      item_name: name,
      item_variant: sku,
      item_category: 'cart drawer',
      item_list_name: 'cart drawer',
      shipping_date,
    })),
  });
});

// Side cart: no focus box after a mouse click or a tap. It comes back when the customer uses the Tab key.
{
  const drawer = document.querySelector('cart-drawer');
  document.addEventListener('pointerdown', () => drawer?.setAttribute('data-bag-pointer', ''), true);
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Tab') drawer?.removeAttribute('data-bag-pointer');
    },
    true
  );
}
