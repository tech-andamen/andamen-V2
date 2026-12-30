document.querySelectorAll('.accordion').forEach((accordion) => {
  const items = accordion.querySelectorAll('.accordion-item');

  accordion.addEventListener('click', (e) => {
    const trigger = e.target.closest('.accordion-trigger');
    if (!trigger) return;

    const currentItem = trigger.parentElement;
    const isAlreadyOpen = currentItem.classList.contains('is-open');

    items.forEach((item) => {
      item.classList.remove('is-open');
      item.querySelector('.accordion-trigger').setAttribute('aria-expanded', 'false');
    });

    if (!isAlreadyOpen) {
      currentItem.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
    }
  });
});