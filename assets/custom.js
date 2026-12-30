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
  if (element.dataset.copying === 'true') return;

  var copyText = (element.dataset.code || element.innerText).trim();
  var tempTextArea = document.createElement('textarea');
  tempTextArea.value = copyText;
  document.body.appendChild(tempTextArea);
  tempTextArea.select();
  document.execCommand('copy');
  document.body.removeChild(tempTextArea);

  var originalHTML = element.innerHTML;
  element.dataset.copying = 'true';
  element.innerText = 'Code Copied';

  setTimeout(() => {
    element.innerHTML = originalHTML;
    element.dataset.copying = 'false';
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


const popupTnc = document.getElementById('offers--tnc--popup');
const closeTncButton = document.getElementById('closeTnc');
const popupTitle = document.getElementById('popTitle');
const popupContent = document.getElementById('popContent');

// Loop through all T&C buttons
document.querySelectorAll('.tnc').forEach(button => {
  button.addEventListener('click', function () {
    // Get dynamic data from data attributes
    const popTitle = this.getAttribute('data-popup-title');
    const popContent = this.getAttribute('data-popup-content');

    console.log("Title:", popTitle);
    // Set popup content
    popupTitle.innerHTML = popTitle;
    popupContent.innerHTML = popContent;

    // Show popup
    popupTnc.style.opacity = '1';
    popupTnc.style.visibility = 'visible';
    document.body.style.overflow = 'hidden';
  });
});

// Close button handler
closeTncButton.addEventListener('click', function () {
  popupTnc.style.visibility = 'hidden';
  popupTnc.style.opacity = '0';
  document.body.style.overflow = 'auto';
});