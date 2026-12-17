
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

    this.magnifierZoom = 2.5;
    this.magnifierSize = 400;
    this.magnifierPointer = null;
    this.activeMagnifierMedia = null;
  }

  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;

    this.sources = Array.from(this.querySelectorAll('.pg-source-item')).map(item => ({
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
    this.currentCounter = this.querySelector('[data-pg-lightbox-current]');
    this.slider = this.querySelector('[data-pg-slider]');
    this.dots = this.querySelector('[data-pg-dots]');
    this.zoomControls = this.querySelector('[data-pg-zoom-controls]');

    this.desktopGrid = this.querySelector('.pg-desktop-grid');
    this.magnifierImage = new Image();

    if (!this.lightbox || !this.stage || !this.content) return;

    this.buildThumbnails();
    this.buildMagnifier();
    this.buildCompactGallery();
    this.bindEvents();
  }

  buildMagnifier() {
    this.desktopGrid = this.querySelector('.pg-desktop-grid');

    if (!this.desktopGrid) {
      console.warn('Product Gallery: Desktop grid not found');
      return;
    }

    this.magnifier = document.createElement('div');
    this.magnifier.className = 'pg-magnifier';

    Object.assign(this.magnifier.style, {
      position: 'fixed',
      width: '400px',
      height: '400px',
      zIndex: '999999',
      pointerEvents: 'none',
      backgroundRepeat: 'no-repeat',
      backgroundColor: '#fff',
      border: '1px solid #ddd',
      boxShadow: '0 8px 30px rgba(0,0,0,.15)',
      opacity: '0',
      visibility: 'hidden'
    });

    document.body.appendChild(this.magnifier);

    console.log('Product Gallery: Magnifier initialized', this.magnifier);

    this.desktopGrid.addEventListener('pointermove', event => {
      const item = event.target.closest('.pg-grid-item');

      if (!item || !this.desktopGrid.contains(item)) {
        this.hideMagnifier();
        return;
      }

      const index = Number(item.dataset.pgOpen);
      const media = this.sources.find(source => source.index === index);

      if (!media || media.type !== 'image' || !media.full) {
        this.hideMagnifier();
        return;
      }

      this.updateMagnifier(item, media, event);
    });

    this.desktopGrid.addEventListener('pointerleave', () => {
      this.hideMagnifier();
    });
  }

  updateMagnifier(item, media, event) {
    if (!this.magnifierImage) {
      this.magnifierImage = new Image();
    }

    const image = this.magnifierImage;

    this.magnifierPointer = {
      item,
      media,
      clientX: event.clientX,
      clientY: event.clientY
    };

    if (image.src !== media.full) {
      this.activeMagnifierMedia = media.full;

      image.onload = () => {
        if (this.activeMagnifierMedia === media.full) {
          this.renderMagnifier();
        }
      };

      image.src = media.full;
      return;
    }

    this.renderMagnifier();
  }

  renderMagnifier() {
    const pointer = this.magnifierPointer;
    const image = this.magnifierImage;

    if (!pointer || !image.complete || !image.naturalWidth) return;

    const { item, media, clientX, clientY } = pointer;
    const rect = item.getBoundingClientRect();
    const size = 400;
    const zoom = 2.5;

    const scale = Math.max(
      rect.width / image.naturalWidth,
      rect.height / image.naturalHeight
    );

    const renderedWidth = image.naturalWidth * scale;
    const renderedHeight = image.naturalHeight * scale;

    const backgroundWidth = renderedWidth * zoom;
    const backgroundHeight = renderedHeight * zoom;

    const pointerX = clientX - rect.left;
    const pointerY = clientY - rect.top;

    const imageX = (pointerX + (renderedWidth - rect.width) / 2) * zoom;
    const imageY = (pointerY + (renderedHeight - rect.height) / 2) * zoom;

    const backgroundX = Math.max(size - backgroundWidth, Math.min(0, size / 2 - imageX));
    const backgroundY = Math.max(size - backgroundHeight, Math.min(0, size / 2 - imageY));

    this.magnifier.style.backgroundImage = `url("${media.full}")`;
    this.magnifier.style.backgroundSize = `${backgroundWidth}px ${backgroundHeight}px`;
    this.magnifier.style.backgroundPosition = `${backgroundX}px ${backgroundY}px`;

    let left = clientX + 24;
    let top = clientY + 24;

    if (left + size > window.innerWidth) left = clientX - size - 24;
    if (top + size > window.innerHeight) top = clientY - size - 24;

    this.magnifier.style.left = `${Math.max(0, Math.min(left, window.innerWidth - size))}px`;
    this.magnifier.style.top = `${Math.max(0, Math.min(top, window.innerHeight - size))}px`;

    this.magnifier.style.opacity = '1';
    this.magnifier.style.visibility = 'visible';
  }

  hideMagnifier() {
    if (!this.magnifier) return;

    this.magnifier.style.opacity = '0';
    this.magnifier.style.visibility = 'hidden';
  }


  buildCompactGallery() {
    this.mobileGallery = this.querySelector('[data-pg-mobile]');
    this.mobileThumbnails = this.querySelector('[data-pg-mobile-thumbnails]');

    if (!this.mobileGallery || !this.mobileThumbnails) return;

    this.mobileThumbButtons = Array.from(
      this.mobileThumbnails.querySelectorAll('[data-pg-mobile-thumb]')
    );

    this.mobileThumbButtons.forEach(button => {
      button.addEventListener('click', () => {
        const index = Number(button.dataset.pgMobileThumb);

        this.openLightbox(index, button);
      });
    });

    this.mobileGalleryObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          this.setCompactGallery(!entry.isIntersecting);
        });
      },
      {
        threshold: 0,
        rootMargin: '-80px 0px 0px 0px'
      }
    );

    this.mobileGalleryObserver.observe(this.mobileGallery);
  }

  setCompactGallery(compact) {
    if (!this.mobileGallery) return;

    if (window.innerWidth > 749) {
      this.mobileGallery.classList.remove('is-compact');
      return;
    }

    this.mobileGallery.classList.toggle('is-compact', compact);

    if (compact) {
      this.updateCompactThumbnail(this.currentMobileIndex());
    }
  }

  currentMobileIndex() {
    if (!this.slider) return 0;

    const slides = Array.from(
      this.slider.querySelectorAll('.pg-mobile-slide')
    );

    const sliderCenter =
      this.slider.getBoundingClientRect().left +
      this.slider.getBoundingClientRect().width / 2;

    let closestIndex = 0;
    let closestDistance = Infinity;

    slides.forEach((slide, index) => {
      const rect = slide.getBoundingClientRect();
      const distance = Math.abs(
        rect.left + rect.width / 2 - sliderCenter
      );

      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });

    return closestIndex;
  }

  updateCompactThumbnail(index) {
    if (!this.mobileThumbButtons) return;

    this.mobileThumbButtons.forEach((button, buttonIndex) => {
      button.classList.toggle('is-active', buttonIndex === index);
    });

    const active = this.mobileThumbButtons[index];

    active?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center'
    });
  }


  buildThumbnails() {
    if (!this.thumbnails) return;

    const fragment = document.createDocumentFragment();

    this.sources.forEach((media, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pg-thumb';
      button.dataset.index = index;
      button.setAttribute('aria-label', `View media ${index + 1}`);

      const img = document.createElement('img');
      img.src = media.thumb || media.poster || '';
      img.alt = media.alt || '';
      img.loading = 'lazy';

      button.appendChild(img);

      if (media.type === 'video' || media.type === 'external_video') {
        const indicator = document.createElement('span');
        indicator.className = 'pg-thumb-video';
        indicator.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><path d="M9 5.5L19 12L9 18.5V5.5Z" fill="currentColor"/></svg>';
        button.appendChild(indicator);
      }

      fragment.appendChild(button);
    });

    this.thumbnails.replaceChildren(fragment);
  }

  bindEvents() {
    this.addEventListener('click', event => {
      const trigger = event.target.closest('[data-pg-open]');

      if (!trigger || !this.contains(trigger)) return;

      event.preventDefault();
      this.openLightbox(Number(trigger.dataset.pgOpen), trigger);
    });

    this.lightbox.addEventListener('click', event => {
      if (event.target.closest('[data-pg-close]')) {
        this.closeLightbox();
      }
    });

    this.querySelector('[data-pg-prev]')?.addEventListener('click', () => this.navigate(-1));
    this.querySelector('[data-pg-next]')?.addEventListener('click', () => this.navigate(1));

    this.thumbnails?.addEventListener('click', event => {
      const thumb = event.target.closest('.pg-thumb');
      if (thumb) this.showMedia(Number(thumb.dataset.index));
    });

    this.querySelector('[data-pg-zoom-in]')?.addEventListener('click', () => this.zoom(0.5));
    this.querySelector('[data-pg-zoom-out]')?.addEventListener('click', () => this.zoom(-0.5));

    this.handleKeydown = event => {
      if (!this.isOpen) return;

      switch (event.key) {
        case 'Escape':
          this.closeLightbox();
          break;
        case 'ArrowRight':
          this.navigate(1);
          break;
        case 'ArrowLeft':
          this.navigate(-1);
          break;
        case '+':
        case '=':
          this.zoom(0.5);
          break;
        case '-':
          this.zoom(-0.5);
          break;
      }
    };

    document.addEventListener('keydown', this.handleKeydown);

    this.stage.addEventListener('wheel', event => {
      if (!this.isOpen || !this.isImage()) return;
      event.preventDefault();
      this.zoom(event.deltaY < 0 ? 0.25 : -0.25);
    }, { passive: false });

    this.stage.addEventListener('dblclick', () => {
      if (this.isImage()) this.zoom(this.scale > 1 ? -3 : 1);
    });

    this.stage.addEventListener('pointerdown', event => this.onPointerDown(event));
    this.stage.addEventListener('pointermove', event => this.onPointerMove(event));
    this.stage.addEventListener('pointerup', event => this.onPointerUp(event));
    this.stage.addEventListener('pointercancel', event => this.onPointerUp(event));

    if (this.slider) {
      this.buildMobileDots();

      this.slider.addEventListener('scroll', () => this.updateMobilePagination(), { passive: true });

      this.querySelector('[data-pg-mobile-prev]')?.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        this.navigateMobile(-1);
      });

      this.querySelector('[data-pg-mobile-next]')?.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        this.navigateMobile(1);
      });

      window.addEventListener('resize', this.handleSliderResize = () => this.updateMobilePagination());

      this.updateMobilePagination();
    }
  }

  buildMobileDots() {
    if (!this.dots || !this.slider) return;

    const fragment = document.createDocumentFragment();
    const slides = this.slider.querySelectorAll('.pg-mobile-slide');

    slides.forEach((slide, index) => {
      const dot = document.createElement('button');

      dot.type = 'button';
      dot.className = 'pg-mobile-dot';
      dot.dataset.index = index;
      dot.setAttribute('aria-label', `Go to image ${index + 1}`);
      dot.setAttribute('aria-current', index === 0 ? 'true' : 'false');

      dot.addEventListener('click', () => {
        this.slider.scrollTo({
          left: this.slider.scrollLeft +
            slide.getBoundingClientRect().left -
            this.slider.getBoundingClientRect().left,
          behavior: 'smooth'
        });
      });

      fragment.appendChild(dot);
    });

    this.dots.replaceChildren(fragment);
  }

  openLightbox(index, trigger) {
    if (this.isOpen || !this.sources[index]) return;

    this.hideMagnifier();

    this.isOpen = true;
    this.previousFocus = trigger || document.activeElement;
    this.lightbox.hidden = false;
    this.lightbox.setAttribute('aria-hidden', 'false');

    document.body.classList.add('pg-lock-scroll');

    this.showMedia(index);

    requestAnimationFrame(() => {
      this.lightbox.classList.add('is-open');
      this.querySelector('[data-pg-close]')?.focus({ preventScroll: true });
    });
  }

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
      if (!this.isOpen) this.lightbox.hidden = true;
      if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true });
    }, 300);
  }

  navigate(direction) {
    const total = this.sources.length;
    if (!total) return;

    const nextIndex = (this.currentIndex + direction + total) % total;
    this.showMedia(nextIndex, direction);
  }

  showMedia(index, direction = 1) {
    const media = this.sources.find(source => source.index === index);
    if (!media) return;

    this.currentIndex = index;
    this.transitionDirection = direction;

    this.resetZoom();
    this.stopCurrentMedia();
    this.content.replaceChildren();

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
    this.zoomControls?.classList.remove('is-hidden');

    this.preloadNextImage();
  }

  renderVideo(media) {
    if (!media.video) {
      this.renderImageFallback(media);
      return;
    }

    const video = document.createElement('video');

    video.src = media.video;
    video.poster = media.poster || '';
    video.autoplay = true;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';

    this.content.appendChild(video);
    this.zoomControls?.classList.remove('is-hidden');

    video.play().catch(() => {});
  }

  renderExternalVideo(media) {
    if (!media.external) {
      this.renderImageFallback(media);
      return;
    }

    try {
      const url = new URL(media.external);

      url.searchParams.set('autoplay', '1');
      url.searchParams.set('mute', '1');
      url.searchParams.set('playsinline', '1');
      url.searchParams.set('controls', '0');

      const iframe = document.createElement('iframe');

      iframe.src = url.toString();
      iframe.title = media.alt || 'Product video';
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen = true;
      iframe.loading = 'eager';

      this.content.appendChild(iframe);
    } catch {
      this.renderImageFallback(media);
    }

    this.zoomControls?.classList.add('is-hidden');
  }

  renderImageFallback(media) {
    const image = document.createElement('img');

    image.src = media.poster || media.full || '';
    image.alt = media.alt || '';

    this.content.appendChild(image);
    this.zoomControls?.classList.remove('is-hidden');
  }

  stopCurrentMedia() {
    this.content.querySelectorAll('video').forEach(video => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    });

    this.content.querySelectorAll('iframe').forEach(iframe => {
      iframe.src = 'about:blank';
    });
  }

  resetMedia() {
    this.stopCurrentMedia();
    this.content.replaceChildren();
    this.resetZoom();
  }

  isImage() {
    return this.content.querySelector('img') !== null;
  }

  zoom(amount) {
    if (!this.isImage()) return;

    this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale + amount));

    if (this.scale === 1) {
      this.translateX = 0;
      this.translateY = 0;
    }

    this.applyZoom();
  }

  applyZoom() {
    const image = this.content.querySelector('img');
    if (!image) return;

    image.style.transform = `translate(${this.translateX}px, ${this.translateY}px) scale(${this.scale})`;
    this.stage.classList.toggle('is-zoomed', this.scale > 1);
  }

  resetZoom() {
    this.scale = 1;
    this.translateX = 0;
    this.translateY = 0;
    this.isDragging = false;
    this.pointerId = null;

    this.applyZoom();
  }

  onPointerDown(event) {
    if (!this.isOpen || event.target.closest('video, iframe, button')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    this.startX = this.lastX = event.clientX;
    this.startY = this.lastY = event.clientY;
    this.pointerId = event.pointerId;
    this.isDragging = true;

    this.stage.setPointerCapture(event.pointerId);

    if (this.scale > 1) this.stage.classList.add('is-dragging');
  }

  onPointerMove(event) {
    if (!this.isDragging || this.pointerId !== event.pointerId) return;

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
    if (!this.isDragging || this.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - this.startX;
    const deltaY = event.clientY - this.startY;

    this.isDragging = false;
    this.pointerId = null;

    this.stage.classList.remove('is-dragging');

    if (this.scale > 1) return;

    if (Math.abs(deltaX) > 55 && Math.abs(deltaX) > Math.abs(deltaY)) {
      this.navigate(deltaX < 0 ? 1 : -1);
    }
  }

  updateThumbnail() {
    if (!this.thumbnails) return;

    this.thumbnails.querySelectorAll('.pg-thumb').forEach((thumb, index) => {
      const active = index === this.currentIndex;

      thumb.classList.toggle('is-active', active);
      thumb.setAttribute('aria-current', active ? 'true' : 'false');

      if (active) {
        thumb.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }
    });
  }

  updateCounter() {
    if (this.currentCounter) {
      this.currentCounter.textContent = this.currentIndex + 1;
    }
  }

  updateNavigation() {
    const hasMultiple = this.sources.length > 1;
    const previous = this.querySelector('[data-pg-prev]');
    const next = this.querySelector('[data-pg-next]');

    if (previous) previous.hidden = !hasMultiple;
    if (next) next.hidden = !hasMultiple;
  }

  navigateMobile(direction) {
    if (!this.slider) return;

    const slides = Array.from(this.slider.querySelectorAll('.pg-mobile-slide'));
    if (slides.length <= 1) return;

    const sliderRect = this.slider.getBoundingClientRect();
    const sliderCenter = sliderRect.left + sliderRect.width / 2;

    let currentIndex = 0;
    let closestDistance = Infinity;

    slides.forEach((slide, index) => {
      const rect = slide.getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - sliderCenter);

      if (distance < closestDistance) {
        closestDistance = distance;
        currentIndex = index;
      }
    });

    const nextIndex = Math.max(0, Math.min(slides.length - 1, currentIndex + direction));
    const targetSlide = slides[nextIndex];

    const targetLeft = this.slider.scrollLeft +
      targetSlide.getBoundingClientRect().left -
      sliderRect.left;

    this.slider.scrollTo({
      left: targetLeft,
      behavior: 'smooth'
    });
  }

  updateMobilePagination() {
    if (!this.slider) return;

    cancelAnimationFrame(this.sliderFrame);

    this.sliderFrame = requestAnimationFrame(() => {
      const slides = Array.from(this.slider.querySelectorAll('.pg-mobile-slide'));
      if (!slides.length) return;

      const sliderRect = this.slider.getBoundingClientRect();
      const sliderCenter = sliderRect.left + sliderRect.width / 2;

      let currentIndex = 0;
      let closestDistance = Infinity;

      slides.forEach((slide, index) => {
        const rect = slide.getBoundingClientRect();
        const distance = Math.abs(rect.left + rect.width / 2 - sliderCenter);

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
        next.disabled = currentIndex === slides.length - 1;
        next.hidden = slides.length <= 1;
      }

      this.dots?.querySelectorAll('.pg-mobile-dot').forEach((dot, index) => {
        const active = index === currentIndex;

        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-current', active ? 'true' : 'false');
      });
    });

    this.updateCompactThumbnail(currentIndex);
  }

  preloadNextImage() {
    if (!this.sources.length) return;

    const nextIndex = (this.currentIndex + 1) % this.sources.length;
    const nextMedia = this.sources.find(source => source.index === nextIndex);

    if (nextMedia?.type === 'image' && nextMedia.full) {
      const preload = new Image();
      preload.src = nextMedia.full;
    }
  }

  disconnectedCallback() {
    document.removeEventListener('keydown', this.handleKeydown);

    if (this.handleSliderResize) {
      window.removeEventListener('resize', this.handleSliderResize);
    }

    if (this.desktopGrid) {
      this.desktopGrid.removeEventListener('pointermove', this.handleMagnifierMove);
      this.desktopGrid.removeEventListener('pointerleave', this.handleMagnifierLeave);
    }

    cancelAnimationFrame(this.sliderFrame);
    document.body.classList.remove('pg-lock-scroll');

    this.magnifier?.remove();
    this.mobileGalleryObserver?.disconnect();
  }
}

if (!customElements.get('product-gallery')) {
  customElements.define('product-gallery', ProductGallery);
}

const gallery = document.querySelector(
  '.product-info > .row > .product-gallery.col-12.col-lg-7 > product-gallery'
);

if (gallery) {
  let ticking = false;

  window.addEventListener('scroll', () => {
    if (ticking) return;

    window.requestAnimationFrame(() => {
      gallery.classList.toggle('is-scrolling', window.scrollY > 40);
      ticking = false;
    });

    ticking = true;
  }, { passive: true });
}
