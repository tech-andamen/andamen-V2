/* ==========================================================
   SIDE CART / CART PAGE
   ========================================================== */

// Close buttons. Listens on the document, so it still works after the side cart is redrawn.
document.addEventListener('click', (event) => {
  const closeButton = event.target.closest('[data-bag-close]');
  if (closeButton) closeButton.closest('cart-drawer')?.close();
});
