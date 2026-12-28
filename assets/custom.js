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
