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


function copyCoupon(element) {
  var copyText = element.dataset.code || element.innerText;
  var tempTextArea = document.createElement('textarea');
  tempTextArea.value = copyText;
  document.body.appendChild(tempTextArea);
  tempTextArea.select();
  document.execCommand('copy');
  document.body.removeChild(tempTextArea);
  var originalText = element.innerText;
  element.innerText = 'Code Copied';
  setTimeout(() => {
    element.innerText = originalText;
  }, 2000);
}

function copyCode(code, element) {
  navigator.clipboard.writeText(code);

  const textElement = element.querySelector('.offer--copy');
  const originalText = textElement.innerText;

  textElement.innerText = 'Code Copied';

  setTimeout(() => {
    textElement.innerText = originalText;
  }, 2000);
}