
/* =========================================
   ANDAMEN PRODUCT GALLERY
   Vanilla JavaScript - No Dependencies
========================================= */

class ProductGallery extends HTMLElement {
  constructor() {
    super();

    this.currentIndex = 0;
    this.scale = 1;
    this.minScale = 1;
    this.maxScale = 4;
    this.translateX = 0;
    this.translateY = 0;

    this.startX = 0;
    this.startY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.isDragging = false;
    this.pointerId = null;

    this.isOpen = false;
    this.previousFocus = null;
    this.transitionDirection = 1;
    this.sliderFrame = null;
  }

  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;

    this.sources = Array.from(
      this.querySelectorAll('.pg-source-item')
    ).map(item => ({
      index: Number(item.dataset.index),
      type: item.dataset.type,
      full: item.dataset.full,
      video: item.dataset.video,
      external: item.dataset.external,
      poster: item.dataset.poster,
      thumb: item.dataset.thumb,
      alt: item.dataset.alt
    }));

    this.lightbox = this.querySelector('[data-pg-lightbox]');
    this.stage = this.querySelector('[data-pg-stage]');
    this.content = this.querySelector('[data-pg-content]');
    this.thumbnails = this.querySelector('[data-pg-thumbnails]');

    this.currentCounter = this.querySelector(
      '[data-pg-lightbox-current]'
    );

    this.mobileCounter = this.querySelector(
      '[data-pg-current]'
    );

    this.slider = this.querySelector('[data-pg-slider]');

    this.zoomControls = this.querySelector(
      '[data-pg-zoom-controls]'
    );

    this.buildThumbnails();
    this.bindEvents();
  }

  /* =====================================
     THUMBNAILS
  ===================================== */

  buildThumbnails() {
    const fragment = document.createDocumentFragment();

    this.sources.forEach((media, index) => {
      const button = document.createElement('button');

      button.type = 'button';
      button.className = 'pg-thumb';
      button.dataset.index = index;
      button.setAttribute(
        'aria-label',
        `View media ${index + 1}`
      );

      const img = document.createElement('img');

      img.src = media.thumb || media.poster;
      img.alt = media.alt || '';
      img.loading = 'lazy';

      button.appendChild(img);

      if (
        media.type === 'video' ||
        media.type === 'external_video'
      ) {
        const indicator = document.createElement('span');

        indicator.className = 'pg-thumb-video';
        indicator.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M9 5.5L19 12L9 18.5V5.5Z"
              fill="currentColor"/>
          </svg>
        `;

        button.appendChild(indicator);
      }

      fragment.appendChild(button);
    });

    this.thumbnails.appendChild(fragment);
  }

  /* =====================================
     EVENTS
  ===================================== */

  bindEvents() {
    // Open lightbox
    this.addEventListener('click', event => {
      const trigger = event.target.closest('[data-pg-open]');

      if (!trigger) return;

      event.preventDefault();

      this.openLightbox(
        Number(trigger.dataset.pgOpen),
        trigger
      );
    });

    // Close lightbox
    this.lightbox.addEventListener('click', event => {
      if (event.target.closest('[data-pg-close]')) {
        this.closeLightbox();
      }
    });

    // Previous / next
    this.querySelector('[data-pg-prev]').addEventListener(
      'click',
      () => this.navigate(-1)
    );

    this.querySelector('[data-pg-next]').addEventListener(
      'click',
      () => this.navigate(1)
    );

    // Thumbnail navigation
    this.thumbnails.addEventListener('click', event => {
      const thumb = event.target.closest('.pg-thumb');

      if (!thumb) return;

      this.showMedia(Number(thumb.dataset.index), 1);
    });

    // Zoom
    this.querySelector('[data-pg-zoom-in]').addEventListener(
      'click',
      () => this.zoom(0.5)
    );

    this.querySelector('[data-pg-zoom-out]').addEventListener(
      'click',
      () => this.zoom(-0.5)
    );

    // Keyboard controls
    this.handleKeydown = event => {
      if (!this.isOpen) return;

      if (event.key === 'Escape') {
        this.closeLightbox();
      }

      if (event.key === 'ArrowRight') {
        this.navigate(1);
      }

      if (event.key === 'ArrowLeft') {
        this.navigate(-1);
      }

      if (event.key === '+' || event.key === '=') {
        this.zoom(0.5);
      }

      if (event.key === '-') {
        this.zoom(-0.5);
      }
    };

    document.addEventListener('keydown', this.handleKeydown);

    // Mouse wheel zoom
    this.stage.addEventListener(
      'wheel',
      event => {
        if (!this.isImage()) return;

        event.preventDefault();

        this.zoom(event.deltaY < 0 ? 0.25 : -0.25);
      },
      { passive: false }
    );

    // Double click zoom
    this.stage.addEventListener('dblclick', () => {
      if (!this.isImage()) return;

      this.zoom(this.scale > 1 ? -3 : 1);
    });

    // Pointer interactions
    this.stage.addEventListener(
      'pointerdown',
      event => this.onPointerDown(event)
    );

    this.stage.addEventListener(
      'pointermove',
      event => this.onPointerMove(event)
    );

    this.stage.addEventListener(
      'pointerup',
      event => this.onPointerUp(event)
    );

    this.stage.addEventListener(
      'pointercancel',
      event => this.onPointerUp(event)
    );

    // Mobile slider pagination
    if (this.slider) {
        this.slider.addEventListener(
            'scroll',
            () => this.updateMobilePagination(),
            { passive: true }
        );

        this.querySelector('[data-pg-mobile-prev]')?.addEventListener(
            'click',
            event => {
            event.preventDefault();
            event.stopPropagation();
            this.navigateMobile(-1);
            }
        );

        this.querySelector('[data-pg-mobile-next]')?.addEventListener(
            'click',
            event => {
            event.preventDefault();
            event.stopPropagation();
            this.navigateMobile(1);
            }
        );

        // Set initial navigation state
        this.updateMobilePagination();
    }
  }

  /* =====================================
     OPEN LIGHTBOX
  ===================================== */

  openLightbox(index, trigger) {
    if (this.isOpen) return;

    this.isOpen = true;
    this.previousFocus = trigger || document.activeElement;

    this.currentIndex = index;

    this.lightbox.hidden = false;
    this.lightbox.setAttribute('aria-hidden', 'false');

    document.body.classList.add('pg-lock-scroll');

    this.showMedia(index, 1);

    requestAnimationFrame(() => {
      this.lightbox.classList.add('is-open');

      this.querySelector('[data-pg-close]')?.focus({
        preventScroll: true
      });
    });
  }

  /* =====================================
     CLOSE LIGHTBOX
  ===================================== */

  closeLightbox() {
    if (!this.isOpen) return;

    this.isOpen = false;

    this.lightbox.classList.remove('is-open');
    this.lightbox.setAttribute('aria-hidden', 'true');

    this.resetMedia();

    document.body.classList.remove('pg-lock-scroll');

    const focusTarget = this.previousFocus;

    this.previousFocus = null;

    window.setTimeout(() => {
      if (!this.isOpen) {
        this.lightbox.hidden = true;
      }

      if (focusTarget?.isConnected) {
        focusTarget.focus({ preventScroll: true });
      }
    }, 300);
  }

  /* =====================================
     MEDIA NAVIGATION
  ===================================== */

  navigate(direction) {
    if (!this.sources.length) return;

    let nextIndex = this.currentIndex + direction;

    if (nextIndex < 0) {
      nextIndex = this.sources.length - 1;
    }

    if (nextIndex >= this.sources.length) {
      nextIndex = 0;
    }

    this.showMedia(nextIndex, direction);
  }

  showMedia(index, direction = 1) {
    if (!this.sources[index]) return;

    this.currentIndex = index;
    this.transitionDirection = direction;

    this.resetZoom();
    this.stopCurrentMedia();

    this.content.replaceChildren();

    const media = this.sources[index];

    if (media.type === 'image') {
      this.renderImage(media);
    } else if (media.type === 'video') {
      this.renderVideo(media);
    } else if (media.type === 'external_video') {
      this.renderExternalVideo(media);
    }

    this.updateNavigation();
    this.updateThumbnail();
    this.updateCounter();
  }

  /* =====================================
     IMAGE RENDERING
  ===================================== */

  renderImage(media) {
    const image = document.createElement('img');

    image.src = media.full;
    image.alt = media.alt || '';
    image.draggable = false;
    image.decoding = 'async';
    image.fetchPriority = 'high';

    image.addEventListener('load', () => {
      this.content.classList.remove('pg-media-enter');

      void this.content.offsetWidth;

      this.content.style.setProperty(
        '--pg-slide-direction',
        this.transitionDirection > 0 ? '18px' : '-18px'
      );

      this.content.classList.add('pg-media-enter');
    }, { once: true });

    image.addEventListener('error', () => {
      image.alt = 'Unable to load product image';
    });

    this.content.appendChild(image);

    this.zoomControls.classList.remove('is-hidden');

    this.preloadNextImage();
  }

  /* =====================================
     SHOPIFY VIDEO
  ===================================== */

  renderVideo(media) {
    if (!media.video) {
      this.renderImageFallback(media);
      return;
    }

    const video = document.createElement('video');

    video.src = media.video;
    video.poster = media.poster;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = 'auto';

    video.setAttribute('controlsList', 'nodownload');

    this.content.appendChild(video);

    this.zoomControls.classList.add('is-hidden');

    video.play().catch(() => {
      // Browser autoplay restrictions:
      // user can start playback using native controls.
    });
  }

  /* =====================================
     EXTERNAL VIDEO
  ===================================== */

  renderExternalVideo(media) {
    if (!media.external) {
      this.renderImageFallback(media);
      return;
    }

    try {
      const url = new URL(media.external);

      url.searchParams.set('autoplay', '1');
      url.searchParams.set('playsinline', '1');

      const iframe = document.createElement('iframe');

      iframe.src = url.toString();
      iframe.title = media.alt || 'Product video';
      iframe.allow =
        'autoplay; encrypted-media; picture-in-picture; fullscreen';

      iframe.allowFullscreen = true;
      iframe.loading = 'eager';

      this.content.appendChild(iframe);
    } catch (error) {
      this.renderImageFallback(media);
    }

    this.zoomControls.classList.add('is-hidden');
  }

  renderImageFallback(media) {
    const image = document.createElement('img');

    image.src = media.poster;
    image.alt = media.alt || '';

    this.content.appendChild(image);

    this.zoomControls.classList.remove('is-hidden');
  }

  /* =====================================
     VIDEO CLEANUP
  ===================================== */

  stopCurrentMedia() {
    const video = this.content.querySelector('video');

    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }

    const iframe = this.content.querySelector('iframe');

    if (iframe) {
      iframe.src = 'about:blank';
    }
  }

  resetMedia() {
    this.stopCurrentMedia();
    this.content.replaceChildren();
    this.resetZoom();
  }

  /* =====================================
     ZOOM
  ===================================== */

  isImage() {
    return this.content.querySelector('img') !== null;
  }

  zoom(amount) {
    if (!this.isImage()) return;

    this.scale = Math.max(
      this.minScale,
      Math.min(this.maxScale, this.scale + amount)
    );

    if (this.scale === 1) {
      this.translateX = 0;
      this.translateY = 0;
    }

    this.applyZoom();
  }

  applyZoom() {
    const image = this.content.querySelector('img');

    if (!image) return;

    image.style.transform = `
      translate(${this.translateX}px, ${this.translateY}px)
      scale(${this.scale})
    `;

    this.stage.classList.toggle(
      'is-zoomed',
      this.scale > 1
    );
  }

  resetZoom() {
    this.scale = 1;
    this.translateX = 0;
    this.translateY = 0;

    this.isDragging = false;
    this.pointerId = null;

    this.applyZoom();
  }

  /* =====================================
     POINTER / DRAG / SWIPE
  ===================================== */

  onPointerDown(event) {
    if (!this.isOpen) return;

    if (event.target.closest('video, iframe, button')) return;

    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    this.startX = event.clientX;
    this.startY = event.clientY;

    this.lastX = event.clientX;
    this.lastY = event.clientY;

    this.pointerId = event.pointerId;
    this.isDragging = true;

    this.stage.setPointerCapture(event.pointerId);

    if (this.scale > 1) {
      this.stage.classList.add('is-dragging');
    }
  }

  onPointerMove(event) {
    if (!this.isDragging) return;

    if (this.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - this.lastX;
    const deltaY = event.clientY - this.lastY;

    if (this.scale > 1) {
      this.translateX += deltaX;
      this.translateY += deltaY;

      this.applyZoom();
    }

    this.lastX = event.clientX;
    this.lastY = event.clientY;
  }

  onPointerUp(event) {
    if (!this.isDragging) return;

    if (this.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - this.startX;
    const deltaY = event.clientY - this.startY;

    this.isDragging = false;
    this.pointerId = null;

    this.stage.classList.remove('is-dragging');

    if (this.scale > 1) return;

    if (Math.abs(deltaX) > 55 &&
        Math.abs(deltaX) > Math.abs(deltaY)) {
      this.navigate(deltaX < 0 ? 1 : -1);
    }
  }

  /* =====================================
     THUMBNAILS
  ===================================== */

  updateThumbnail() {
    const thumbs = this.thumbnails.querySelectorAll('.pg-thumb');

    thumbs.forEach((thumb, index) => {
      const active = index === this.currentIndex;

      thumb.classList.toggle('is-active', active);

      thumb.setAttribute(
        'aria-current',
        active ? 'true' : 'false'
      );

      if (active) {
        thumb.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }
    });
  }

  /* =====================================
     COUNTER / NAVIGATION
  ===================================== */

  updateCounter() {
    this.currentCounter.textContent =
      this.currentIndex + 1;
  }

  updateNavigation() {
    const previous = this.querySelector('[data-pg-prev]');
    const next = this.querySelector('[data-pg-next]');

    const hasMultiple = this.sources.length > 1;

    previous.hidden = !hasMultiple;
    next.hidden = !hasMultiple;
  }

  updateMobilePagination() {
    if (!this.slider) return;

    if (this.sliderFrame) {
        cancelAnimationFrame(this.sliderFrame);
    }

    this.sliderFrame = requestAnimationFrame(() => {
        const slides = this.slider.querySelectorAll('.pg-mobile-slide');

        const sliderRect = this.slider.getBoundingClientRect();
        const sliderCenter = sliderRect.left + sliderRect.width / 2;

        let currentIndex = 0;
        let closestDistance = Infinity;

        slides.forEach((slide, index) => {
        const rect = slide.getBoundingClientRect();
        const slideCenter = rect.left + rect.width / 2;
        const distance = Math.abs(slideCenter - sliderCenter);

        if (distance < closestDistance) {
            closestDistance = distance;
            currentIndex = index;
        }
        });

        const previous = this.querySelector('[data-pg-mobile-prev]');
        const next = this.querySelector('[data-pg-mobile-next]');

        if (previous) {
        previous.disabled = currentIndex === 0;
        previous.hidden = slides.length <= 1;
        }

        if (next) {
        next.disabled = currentIndex >= slides.length - 1;
        next.hidden = slides.length <= 1;
        }
    });
    }

  /* =====================================
     PRELOAD NEXT IMAGE
  ===================================== */

  preloadNextImage() {
    const nextIndex =
      (this.currentIndex + 1) % this.sources.length;

    const nextMedia = this.sources[nextIndex];

    if (!nextMedia || nextMedia.type !== 'image') return;

    const preload = new Image();

    preload.src = nextMedia.full;
  }
}

/* =========================================
   CUSTOM ELEMENT REGISTRATION
========================================= */

if (!customElements.get('product-gallery')) {
  customElements.define('product-gallery', ProductGallery);
}


navigateMobile(direction) {
  if (!this.slider) return;

  const slides = Array.from(
    this.slider.querySelectorAll('.pg-mobile-slide')
  );

  if (!slides.length) return;

  const sliderRect = this.slider.getBoundingClientRect();
  const sliderCenter = sliderRect.left + sliderRect.width / 2;

  // Find the slide currently closest to the slider center
  let currentIndex = 0;
  let closestDistance = Infinity;

  slides.forEach((slide, index) => {
    const rect = slide.getBoundingClientRect();
    const slideCenter = rect.left + rect.width / 2;
    const distance = Math.abs(slideCenter - sliderCenter);

    if (distance < closestDistance) {
      closestDistance = distance;
      currentIndex = index;
    }
  });

  const nextIndex = Math.max(
    0,
    Math.min(slides.length - 1, currentIndex + direction)
  );

  const targetSlide = slides[nextIndex];

  const targetLeft =
    this.slider.scrollLeft +
    targetSlide.getBoundingClientRect().left -
    sliderRect.left;

  this.slider.scrollTo({
    left: targetLeft,
    behavior: 'smooth'
  });
}