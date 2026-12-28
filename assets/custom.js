/* ==========================================================
   SIDE CART / CART PAGE
   ========================================================== */

// Close buttons. Listens on the document, so it still works after the side cart is redrawn.
document.addEventListener('click', (event) => {
  const closeButton = event.target.closest('[data-bag-close]');
  if (closeButton) closeButton.closest('cart-drawer')?.close();
});

// Three-dot menu on a side cart item: closes after a choice, a click outside, or Esc.
const closeBagMenus = (except) => {
  document.querySelectorAll('[data-bag-menu][open]').forEach((menu) => {
    if (menu !== except) menu.open = false;
  });
};

document.addEventListener('click', (event) => {
  const menu = event.target.closest('[data-bag-menu]');
  closeBagMenus(event.target.closest('button') ? null : menu);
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

// Benefits strip: open by default, closed on small phones so a full item stays visible.
// The shopper's choice is kept when the side cart is redrawn.
const bagDrawer = document.querySelector('cart-drawer');
if (bagDrawer) {
  let offersOpen = !window.matchMedia('(max-width: 749px) and (max-height: 650px)').matches;
  const syncOffers = () => {
    const offers = bagDrawer.querySelector('[data-bag-offers]');
    if (offers && offers.open !== offersOpen) offers.open = offersOpen;
  };

  bagDrawer.addEventListener('click', (event) => {
    const offers = event.target.closest('[data-bag-offers] > summary')?.parentElement;
    if (offers) offersOpen = !offers.open;
  });
  new MutationObserver(syncOffers).observe(bagDrawer, { childList: true, subtree: true });
  syncOffers();
}

// Copy a coupon code and show "Code Copied" for 2 seconds.
const copyBagCode = async (code) => {
  try {
    await navigator.clipboard.writeText(code);
    return true;
  } catch {
    // Some in-app browsers block the clipboard, so copy from a hidden field.
    const field = document.createElement('textarea');
    field.value = code;
    field.style.position = 'fixed';
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  }
};

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-bag-copy]');
  if (!button || !(await copyBagCode(button.dataset.bagCopy))) return;

  const text = button.querySelector('[data-bag-copy-text]');
  text.textContent = button.dataset.copied;
  clearTimeout(button.copyTimer);
  button.copyTimer = setTimeout(() => (text.textContent = button.dataset.bagCopy), 2000);
});

// Offer terms popup: only the X closes it.
document.addEventListener('click', (event) => {
  if (event.target.closest('[data-bag-terms-open]')) document.querySelector('[data-bag-terms]')?.showModal();
  event.target.closest('[data-bag-terms-close]')?.closest('dialog').close();
});

document.addEventListener(
  'keydown',
  (event) => {
    if (event.code === 'Escape' && document.querySelector('[data-bag-terms][open]')) event.preventDefault();
  },
  true
);

document.addEventListener(
  'keyup',
  (event) => {
    if (event.code === 'Escape' && document.querySelector('[data-bag-terms][open]')) event.stopPropagation();
  },
  true
);
