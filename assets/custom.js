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
