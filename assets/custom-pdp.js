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

    document.body.appendChild(this.lightbox);

    this.buildThumbnails();
    this.buildMagnifier();
    this.bindEvents();
    this.initCollapse();

    this.reopenBtn = this.querySelector('[data-pvp-reopen]');
    this.reopenText = this.querySelector('[data-pvp-reopen-text]');

    this.reopenBtn?.addEventListener('click', () => this.setMobileOpen(true));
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

    this.lightbox.querySelector('[data-pg-prev]')?.addEventListener('click', () => this.navigate(-1));
    this.lightbox.querySelector('[data-pg-next]')?.addEventListener('click', () => this.navigate(1));

    this.thumbnails?.addEventListener('click', event => {
      const thumb = event.target.closest('.pg-thumb');
      if (thumb) this.showMedia(Number(thumb.dataset.index));
    });

    this.lightbox.querySelector('[data-pg-zoom-in]')?.addEventListener('click', () => this.zoom(0.5));
    this.lightbox.querySelector('[data-pg-zoom-out]')?.addEventListener('click', () => this.zoom(-0.5));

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
      this.lightbox.querySelector('[data-pg-close]')?.focus({ preventScroll: true });
    });
  }

  closeLightbox() {
    if (!this.isOpen) return;

    this.isOpen = false;
    this.lightbox.classList.remove('is-open');
    this.lightbox.setAttribute('aria-hidden', 'true');

    this.resetMedia();
    document.body.classList.remove('pg-lock-scroll');
    this.syncMobileTo(this.currentIndex);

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
    const previous = this.lightbox.querySelector('[data-pg-prev]');
    const next = this.lightbox.querySelector('[data-pg-next]');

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

  /* ------------------------------------------------------------------
   * MOBILE: slider <-> thumbnail row, driven directly by scroll position.
   * The slider scrolls with the page as normal. A fixed "dock" takes over
   * from it, so the page layout is never changed.
   * ------------------------------------------------------------------ */
  initCollapse() {
    this.column = this.closest('.product-gallery');
    this.mobile = this.querySelector('.pg-mobile');
    if (!this.column || !this.mobile || !this.slider || this.sources.length < 2) return;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'pg-backdrop';

    this.rail = document.createElement('div');
    this.rail.className = 'pg-rail';

    this.railItems = Array.from(this.slider.querySelectorAll('.pg-mobile-slide')).map((slide, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pg-rail-item';
      button.dataset.pgOpen = index;
      button.setAttribute('aria-label', `View product media ${index + 1}`);

      const img = document.createElement('img');
      img.alt = this.sources[index]?.alt || '';
      img.dataset.src = slide.querySelector('img')?.getAttribute('src')
        || slide.querySelector('video')?.getAttribute('poster')
        || this.sources[index]?.poster || '';
      button.appendChild(img);
      this.rail.appendChild(button);
      return button;
    });

    // The dock sits directly on <body>, so no theme wrapper (overflow, transform,
    // z-index, row height) can stop it sticking or cover it
    this.dock = document.createElement('div');
    this.dock.className = 'pg-dock';
    this.dock.append(this.backdrop, this.rail);
    document.body.appendChild(this.dock);

    this.dock.addEventListener('click', event => {
      const item = event.target.closest('.pg-rail-item');
      if (item) this.openLightbox(Number(item.dataset.pgOpen), item);
    });

    this.mainContent = document.getElementById('MainContent');
    this.progress = 0;
    this.activeSlide = 0;
    this.mobileQuery = window.matchMedia('(max-width: 749px)');

    this.handleCollapseScroll = () => {
      if (this.collapseFrame) return;
      this.collapseFrame = requestAnimationFrame(() => {
        this.collapseFrame = null;
        this.renderCollapse();
      });
    };
    this.handleCollapseLayout = () => this.measureCollapse();

    window.addEventListener('scroll', this.handleCollapseScroll, { passive: true });
    window.addEventListener('resize', this.handleCollapseLayout);
    this.collapseObserver = new ResizeObserver(this.handleCollapseLayout);
    this.collapseObserver.observe(this.mobile);

    this.measureCollapse();
  }

  measureCollapse() {
    const enabled = this.mobileQuery.matches;
    this.column.classList.toggle('pg-collapsible', enabled);

    if (!enabled) {
      this.progress = 0;
      this.column.classList.remove('is-collapsing');
      this.dock.classList.remove('is-collapsing', 'is-collapsed');
      this.mainContent?.classList.remove('pg-thumbs-active');
      this.style.removeProperty('--pg-controls');
      return;
    }

    this.slideWidth = this.slider.clientWidth;
    this.slideHeight = this.mobile.offsetHeight;
    if (!this.slideWidth || !this.slideHeight) return;

    this.dock.style.setProperty('--pg-h', `${this.slideHeight}px`);
    this.dock.style.width = `${this.slideWidth}px`;
    this.railItems.forEach(item => {
      const img = item.firstElementChild;
      if (!img.src) img.src = img.dataset.src;
    });

    this.renderCollapse();
  }

  // Where the bar should stick: below a pinned header if one is visible
  getStickyTop() {
    const manual = parseFloat(getComputedStyle(this.column).getPropertyValue('--pg-sticky-top'));
    if (!Number.isNaN(manual)) return manual;

    let top = 0;
    document.querySelectorAll('.section-header, .shopify-section-header-sticky, sticky-header, body > header')
      .forEach(header => {
        const { position } = getComputedStyle(header);
        if (position !== 'sticky' && position !== 'fixed') return;

        const rect = header.getBoundingClientRect();
        if (rect.top <= 1) top = Math.max(top, rect.bottom);
      });
    return top;
  }

  renderCollapse() {
    if (!this.mobileQuery.matches || !this.slideHeight) return;

    const stickyTop = this.getStickyTop();
    const rect = this.mobile.getBoundingClientRect();
    const barHeight = this.railItems[0].offsetHeight + 20;
    const distance = this.slideHeight - barHeight;
    if (distance <= 0) return;

    const progress = Math.max(0, Math.min(1, (stickyTop - rect.top) / distance));
    const wasOpen = this.progress === 0;
    this.progress = progress;

    this.dock.style.top = `${stickyTop}px`;
    this.dock.style.left = `${rect.left}px`;
    this.dock.style.setProperty('--pg-bar', `${barHeight}px`);
    this.column.classList.toggle('is-collapsing', progress > 0);
    this.dock.classList.toggle('is-collapsing', progress > 0);
    this.dock.classList.toggle('is-collapsed', progress > 0.999);
    this.mainContent?.classList.toggle('pg-thumbs-active', progress > 0);
    this.style.setProperty('--pg-controls', Math.max(0, 1 - progress * 5));
    // Once collapsed the dock is already bar-sized, so no scaling is needed
    this.backdrop.style.transform = progress > 0.999
      ? ''
      : `scaleY(${1 - (progress * distance) / this.slideHeight})`;

    if (progress === 0) return;

    if (wasOpen) {
      this.setActiveSlide(Math.round(this.slider.scrollLeft / this.slideWidth));
    }

    const rest = 1 - progress;
    const scrollLeft = this.rail.scrollLeft;
    const paddingTop = this.railItems[0].offsetTop;

    // Read all positions first, then write (avoids layout thrashing)
    const slots = this.railItems.map(item => item.offsetLeft);
    const thumbWidth = this.railItems[0].offsetWidth;
    const scale = 1 + (this.slideWidth / thumbWidth - 1) * rest;
    const topRadius = (7 * progress) / scale;
    const bottomRadius = (30 - 23 * progress) / scale;

    this.railItems.forEach((item, index) => {
      const fullLeft = (index - this.activeSlide) * this.slideWidth;
      const x = (fullLeft - (slots[index] - scrollLeft)) * rest;
      const y = -paddingTop * rest;

      item.style.transform = progress > 0.999 ? '' : `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      //item.style.borderRadius = `${topRadius}px ${topRadius}px ${bottomRadius}px ${bottomRadius}px`;
    });
  }

  setActiveSlide(index) {
    this.activeSlide = Math.max(0, Math.min(this.railItems.length - 1, index));

    this.railItems.forEach((item, i) => {
      item.classList.toggle('is-active', i === this.activeSlide);
    });

    const active = this.railItems[this.activeSlide];
    this.rail.scrollLeft = active.offsetLeft - (this.rail.clientWidth - active.offsetWidth) / 2;
  }

  // After the lightbox closes, show the image the shopper was last viewing
  syncMobileTo(index) {
    if (!this.rail || !this.mobileQuery.matches) return;

    this.slider.scrollTo({ left: index * this.slideWidth, behavior: 'instant' });
    this.setActiveSlide(index);
    this.renderCollapse();
  }

  destroyCollapse() {
    if (!this.rail) return;

    window.removeEventListener('scroll', this.handleCollapseScroll);
    window.removeEventListener('resize', this.handleCollapseLayout);
    this.collapseObserver.disconnect();
    cancelAnimationFrame(this.collapseFrame);
    this.dock.remove();
    this.mainContent?.classList.remove('pg-thumbs-active');
  }

  disconnectedCallback() {
    this.destroyCollapse();
    this.lightbox?.remove();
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
  }
}

if (!customElements.get('product-gallery')) {
  customElements.define('product-gallery', ProductGallery);
}




class ProductVariantPicker extends HTMLElement {
  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;

    const jsonEl = this.querySelector('[data-pvp-variants]');
    const invEl = this.querySelector('[data-pvp-inventory]');
    this.variants = jsonEl ? JSON.parse(jsonEl.textContent) : [];
    this.inventory = invEl ? JSON.parse(invEl.textContent) : {};

    this.optionsWrap = this.querySelector('[data-pvp-options]');
    this.groups = Array.from(this.querySelectorAll('.pvp-group'));
    this.form = this.querySelector('[data-pvp-form]');
    this.variantIdInput = this.querySelector('[data-pvp-variant-id]');
    this.submitBtn = this.querySelector('[data-pvp-submit]');
    this.submitText = this.querySelector('[data-pvp-submit-text]');
    this.buyNowBtn = this.querySelector('[data-pvp-buy-now]');
    this.reopenBtn = this.querySelector('[data-pvp-reopen]');
    this.reopenText = this.querySelector('[data-pvp-reopen-text]');
    this.guideEl = this.querySelector('[data-pvp-guide]');
    this.guideText = this.querySelector('[data-pvp-guide-text]');
    this.errorEl = this.querySelector('[data-pvp-error]');
    this.productUrl = this.dataset.productUrl || window.location.pathname;
    this.mobileQuery = window.matchMedia('(max-width: 749px)');

    this.addEventListener('change', event => {
      if (event.target.matches('[data-option-input]')) {
        this.onOptionChange(true);
      }
    });

    this.reopenBtn?.addEventListener('click', () => this.setMobileOpen(true));
    this.querySelector('[data-pvp-close]')?.addEventListener('click', () => this.setMobileOpen(false));
    this.querySelector('[data-pvp-backdrop]')?.addEventListener('click', () => this.setMobileOpen(false));

    this.form?.addEventListener('submit', event => this.onSubmit(event));

    this.onOptionChange(false);
  }

  setMobileOpen(open) {
    this.classList.toggle('is-mobile-open', open);
    if (!open && this.guideEl) {
      this.guideEl.classList.remove('is-nudge');
    }
  }

  setBuyNowVisible(visible) {
    if (!this.buyNowBtn) return;
    this.buyNowBtn.hidden = !visible;
  }

  updateReopenTrigger(selected) {
    if (!this.reopenBtn || !this.reopenText) return;

    const visibleParts = this.groups
      .map((group, index) => (group.hidden ? null : selected[index]))
      .filter(Boolean);

    const ready = this.groups.length > 0 && selected.every(val => val !== null);
    this.reopenText.textContent = visibleParts.join('-');
    this.reopenBtn.hidden = !ready;
  }

  updateGuide(missingNames) {
    if (!this.guideEl || !this.guideText) return;

    if (!missingNames.length) {
      this.guideEl.hidden = true;
      this.guideEl.classList.remove('is-nudge');
      return;
    }

    const needsSize = missingNames.includes('size');
    const needsFit = missingNames.includes('fit');

    if (needsSize && needsFit) {
      this.guideText.textContent = 'Please select a size and fit to continue';
    } else if (needsSize) {
      this.guideText.textContent = 'Please select a size to continue';
    } else if (needsFit) {
      this.guideText.textContent = 'Please select a fit to continue';
    } else {
      this.guideText.textContent = `Please select a ${missingNames[0]} to continue`;
    }

    this.guideEl.hidden = false;
  }

  nudgeGuide() {
    if (!this.guideEl) return;
    this.guideEl.hidden = false;
    this.guideEl.classList.remove('is-nudge');
    void this.guideEl.offsetWidth;
    this.guideEl.classList.add('is-nudge');
    this.guideEl.addEventListener('animationend', () => {
      this.guideEl.classList.remove('is-nudge');
    }, { once: true });
  }

  getSelectedOptions() {
    return this.groups.map(group => {
      const checked = group.querySelector('[data-option-input]:checked');
      return checked ? checked.value : null;
    });
  }

  getFirstOptionValue(index) {
    const firstInput = this.groups[index]?.querySelector('[data-option-input]');
    return firstInput ? firstInput.value : null;
  }

  findExactVariant(options) {
    if (!this.groups.length) return this.variants[0] || null;
    if (options.some(val => val === null)) return null;

    return this.variants.find(variant =>
      options.every((val, index) => variant.options[index] === val)
    ) || null;
  }

  findMatchingVariant(partialOptions) {
    return this.variants.find(variant =>
      partialOptions.every((val, index) => val === null || variant.options[index] === val)
    ) || null;
  }

  hasAvailableMatch(partialOptions) {
    return this.variants.some(variant =>
      variant.available &&
      partialOptions.every((val, index) => val === null || variant.options[index] === val)
    );
  }

  getStockLabel(variant) {
    if (!variant || !variant.available) return 'Sold out';

    const inv = this.inventory[String(variant.id)];
    if (!inv || !inv.tracked) return '';
    if (inv.qty > 0 && inv.qty < 10) {
      return `${inv.qty} ${inv.qty === 1 ? 'piece' : 'pieces'}`;
    }
    return '';
  }

  onOptionChange(updateUrl = true) {
    const selected = this.getSelectedOptions();

    selected.forEach((value, index) => {
      const label = this.querySelector(`[data-option-selected="${index}"]`);
      if (label) label.textContent = value || '';
    });

    // Reference options for stock check: uses selected Fit/Color, or defaults to the first Fit/Color
    const stockReference = selected.map((value, index) => {
      if (value !== null) return value;
      const name = this.groups[index]?.dataset.optionName || '';
      return name !== 'size' ? this.getFirstOptionValue(index) : null;
    });

    this.querySelectorAll('[data-option-input]').forEach(input => {
      const optIndex = Number(input.dataset.optionIndex);
      const optName = this.groups[optIndex]?.dataset.optionName || '';
      const testOptions = stockReference.slice();
      testOptions[optIndex] = input.value;

      const available = this.hasAvailableMatch(testOptions);
      const valueWrap = input.closest('.pvp-value');
      valueWrap?.classList.toggle('is-unavailable', !available);

      // Update piece count on each Size row for the active (or first) Fit
      if (optName === 'size') {
        const stockEl = valueWrap?.querySelector('[data-pvp-stock]');
        if (stockEl) {
          const matchedVariant = this.findMatchingVariant(testOptions);
          const label = this.getStockLabel(matchedVariant);
          stockEl.textContent = label;
          stockEl.hidden = !label;
        }
      }
    });

    this.clearError();
    this.updateReopenTrigger(selected);

    if (!this.groups.length) {
      const defaultVariant = this.variants[0];
      const available = Boolean(defaultVariant?.available);
      this.variantIdInput.value = defaultVariant?.id || '';
      this.setButtonState(available ? 'Add to Bag' : 'Sold Out', !available, false);
      this.setBuyNowVisible(available);
      this.updateGuide([]);
      return;
    }

    const missingNames = this.groups
      .filter((_, index) => selected[index] === null)
      .map(group => group.dataset.optionName || '');

    if (missingNames.length > 0) {
      this.variantIdInput.value = '';
      this.setButtonState(this.getPromptLabel(missingNames), false, true);
      this.setBuyNowVisible(false);
      this.updateGuide(missingNames);
      return;
    }

    const currentVariant = this.findExactVariant(selected);

    if (!currentVariant) {
      this.variantIdInput.value = '';
      this.setButtonState('Unavailable', true, false);
      this.setBuyNowVisible(false);
      this.updateGuide([]);
      return;
    }

    this.variantIdInput.value = currentVariant.id;
    this.setButtonState(
      currentVariant.available ? 'Add to Bag' : 'Sold Out',
      !currentVariant.available,
      false
    );
    this.setBuyNowVisible(currentVariant.available);
    this.updateGuide([]);

    if (updateUrl) {
      const url = new URL(this.productUrl, window.location.origin);
      url.searchParams.set('variant', currentVariant.id);
      window.history.replaceState({}, '', url.toString());
    }

    this.dispatchEvent(new CustomEvent('variant:change', {
      bubbles: true,
      detail: { variant: currentVariant }
    }));
  }

  getPromptLabel(missingNames) {
    const needsSize = missingNames.includes('size');
    const needsFit = missingNames.includes('fit');

    if (needsSize && needsFit) return 'Select Size & Fit';
    if (needsSize) return 'Select Size';
    if (needsFit) return 'Select Fit';

    const first = missingNames[0];
    return `Select ${first.charAt(0).toUpperCase()}${first.slice(1)}`;
  }

  setButtonState(text, disabled, incomplete = false) {
    if (this.submitText) this.submitText.textContent = text;
    if (this.submitBtn) {
      this.submitBtn.disabled = disabled;
      this.submitBtn.classList.toggle('is-incomplete', incomplete);
    }
  }

  showError(message) {
    if (!this.errorEl) return;
    this.errorEl.textContent = message;
    this.errorEl.hidden = false;
  }

  clearError() {
    if (!this.errorEl) return;
    this.errorEl.textContent = '';
    this.errorEl.hidden = true;
  }

  async onSubmit(event) {
    event.preventDefault();

    if (!this.variantIdInput?.value) {
      if (this.mobileQuery.matches && !this.classList.contains('is-mobile-open')) {
        this.setMobileOpen(true);
      } else {
        this.nudgeGuide();
      }
      return;
    }

    if (this.submitBtn.disabled) return;

    this.clearError();
    this.submitBtn.disabled = true;
    this.submitBtn.classList.add('is-loading');

    const cartDrawer = document.querySelector('cart-drawer');
    const formData = new FormData(this.form);

    if (cartDrawer && typeof cartDrawer.getSectionsToRender === 'function') {
      const sections = cartDrawer.getSectionsToRender().map(s => s.id);
      formData.append('sections', sections.join(','));
      formData.append('sections_url', window.location.pathname);
    }

    try {
      const response = await fetch(`${window.Shopify?.routes?.root || '/'}cart/add.js`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.description || data.message || 'Could not add item to bag.');
      }

      this.setMobileOpen(false);

      if (cartDrawer && typeof cartDrawer.renderContents === 'function') {
        cartDrawer.renderContents(data);
      } else {
        this.submitText.textContent = 'Added to Bag';
        window.setTimeout(() => {
          this.submitText.textContent = 'Add to Bag';
        }, 1800);
      }

      document.dispatchEvent(new CustomEvent('cart:updated', { detail: data }));
    } catch (err) {
      this.showError(err.message);
    } finally {
      this.submitBtn.classList.remove('is-loading');
      const currentVariant = this.findExactVariant(this.getSelectedOptions());
      this.submitBtn.disabled = !(currentVariant && currentVariant.available);
    }
  }
}

if (!customElements.get('product-variant-picker')) {
  customElements.define('product-variant-picker', ProductVariantPicker);
}

(function () {
  function initProductDescriptions(scope) {
    const wrappers = (scope || document).querySelectorAll('.description');

    wrappers.forEach(function (wrapper) {
      const desc = wrapper.querySelector('.product-description');
      const toggle = wrapper.querySelector('.read-toggle');

      if (!desc || !toggle || desc.dataset.initialized === 'true') return;
      desc.dataset.initialized = 'true';

      const limit = parseInt(desc.dataset.limit, 10) || 100;
      const originalHTML = desc.innerHTML;
      const originalText = desc.textContent.trim();

      if (originalText.length <= limit) {
        toggle.hidden = true;
        return;
      }

      // Create a shortened copy without removing the original HTML formatting.
      const preview = desc.cloneNode(true);
      const walker = document.createTreeWalker(
        preview,
        NodeFilter.SHOW_TEXT
      );

      let remaining = limit;
      let node;
      let lastTextNode = null;

      while ((node = walker.nextNode())) {
        if (remaining <= 0) {
          node.textContent = '';
          continue;
        }

        lastTextNode = node;

        if (node.textContent.length > remaining) {
          node.textContent = node.textContent.slice(0, remaining);
          remaining = 0;
        } else {
          remaining -= node.textContent.length;
        }
      }

      if (lastTextNode) {
        lastTextNode.textContent = lastTextNode.textContent.replace(/\s+$/, '') + '...';
      }

      const previewHTML = preview.innerHTML;
      let expanded = false;

      desc.innerHTML = previewHTML;

      toggle.addEventListener('click', function (event) {
        event.preventDefault();
        expanded = !expanded;

        desc.innerHTML = expanded ? originalHTML : previewHTML;
        toggle.textContent = expanded ? 'Read Less' : 'Read More';
        toggle.setAttribute('aria-expanded', String(expanded));
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initProductDescriptions(document);
    });
  } else {
    initProductDescriptions(document);
  }

  document.addEventListener('shopify:section:load', function (event) {
    initProductDescriptions(event.target);
  });
})();




(function () {
  'use strict';

  var ROOT_SELECTOR = '[data-pdd]';
  var API_URL = '/apps/andamen/delivery-timeline-v-shopify';
  var PIN_STORAGE_KEY = 'user_pincode';

  function safeStorageGet(key) {
    try { return window.localStorage.getItem(key) || ''; }
    catch (error) { return ''; }
  }

  function safeStorageSet(key, value) {
    try { window.localStorage.setItem(key, value); }
    catch (error) {}
  }

  function safeSessionGet(key) {
    try { return window.sessionStorage.getItem(key); }
    catch (error) { return null; }
  }

  function safeSessionSet(key, value) {
    try { window.sessionStorage.setItem(key, value); }
    catch (error) {}
  }

  function formatDate(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  }

  function getPicker(root) {
    var section = root.closest('.shopify-section');
    var picker = section && section.querySelector('product-variant-picker');
    if (picker) return picker;

    return document.querySelector('product-variant-picker');
  }

  function readVariantList(picker) {
    if (!picker) return [];
    var jsonNode = picker.querySelector('[data-pvp-variants]');
    if (!jsonNode) return [];

    try {
      var variants = JSON.parse(jsonNode.textContent || '[]');
      return Array.isArray(variants) ? variants : [];
    } catch (error) {
      console.warn('[Pincode] Could not parse variant JSON.', error);
      return [];
    }
  }

  function getSelectedOptions(picker) {
    if (!picker) return [];

    var checked = picker.querySelectorAll('[data-option-input]:checked');
    var options = [];

    checked.forEach(function (input) {
      var index = parseInt(input.getAttribute('data-option-index'), 10);
      if (!isNaN(index)) options[index] = input.value;
    });

    return options;
  }

  function getCurrentVariant(root) {
    var picker = getPicker(root);
    var variants = readVariantList(picker);

    if (!variants.length) return null;

    var idInput = picker && picker.querySelector('[data-pvp-variant-id], input[name="id"]');
    var currentId = idInput && idInput.value ? String(idInput.value) : '';

    if (!currentId) {
      var productForm = root.closest('.shopify-section') &&
        root.closest('.shopify-section').querySelector('form[action*="/cart/add"]');
      var standardId = productForm && productForm.querySelector('input[name="id"]');
      currentId = standardId && standardId.value ? String(standardId.value) : '';
    }

    if (!currentId) {
      var urlVariant = new URLSearchParams(window.location.search).get('variant');
      currentId = urlVariant || '';
    }

    if (currentId) {
      var exactVariant = variants.find(function (variant) {
        return String(variant.id) === currentId;
      });
      if (exactVariant) return exactVariant;
    }

    var selectedOptions = getSelectedOptions(picker);
    var selectedVariant = null;

    if (selectedOptions.some(function (value) { return !!value; })) {
      selectedVariant = variants.find(function (variant) {
        if (!variant || !Array.isArray(variant.options)) return false;

        return selectedOptions.every(function (value, index) {
          return !value || String(variant.options[index]) === String(value);
        }) && variant.available;
      });

      if (!selectedVariant) {
        selectedVariant = variants.find(function (variant) {
          if (!variant || !Array.isArray(variant.options)) return false;

          return selectedOptions.every(function (value, index) {
            return !value || String(variant.options[index]) === String(value);
          });
        });
      }
    }

    if (selectedVariant) return selectedVariant;

    return variants.find(function (variant) { return variant && variant.available; }) || variants[0] || null;
  }

  function getSku(root) {
    var variant = getCurrentVariant(root);
    if (variant && variant.sku) return String(variant.sku).trim();

    var legacySku = document.getElementById('p_sku');
    if (legacySku && legacySku.value) return legacySku.value.trim();

    return (root.getAttribute('data-default-sku') || '').trim();
  }

  function verifyIndianPincode(pin) {
    var cacheKey = 'pin_valid_' + pin;
    var cached = safeSessionGet(cacheKey);

    if (cached === '1') return Promise.resolve(true);
    if (cached === '0') return Promise.resolve(false);

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeoutId = window.setTimeout(function () {
      if (controller) controller.abort();
    }, 4500);

    var options = controller ? { signal: controller.signal } : {};

    return fetch('https://api.postalpincode.in/pincode/' + encodeURIComponent(pin), options)
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (json) {
        var result = Array.isArray(json) ? json[0] : null;
        if (!result || !result.Status) return null;

        var exists = result.Status === 'Success' &&
          Array.isArray(result.PostOffice) &&
          result.PostOffice.length > 0;

        if (exists || result.Status === 'Error' || result.Status === '404') {
          safeSessionSet(cacheKey, exists ? '1' : '0');
          return exists;
        }

        return null;
      })
      .catch(function () { return null; })
      .finally(function () { window.clearTimeout(timeoutId); });
  }

  function init(root) {
    if (!root || root.dataset.pddInitialized === 'true') return;
    root.dataset.pddInitialized = 'true';

    var input = root.querySelector('[data-pdd-input]') || root.querySelector('#pincode_text');
    var clearButton = root.querySelector('[data-pdd-clear]');
    var checkButton = root.querySelector('[data-pdd-check]') || root.querySelector('#checkPincode');
    var loader = root.querySelector('[data-pdd-loader]') || root.querySelector('.checkPincode_loader');
    var formRow = root.querySelector('[data-pdd-form]');
    var successRow = root.querySelector('[data-pdd-success]');
    var errorRow = root.querySelector('[data-pdd-error-row]');
    var status = root.querySelector('[data-pdd-status]');
    var dateEl = root.querySelector('[data-pdd-date]');
    var prefixEl = root.querySelector('[data-pdd-prefix]');
    var badgeEl = root.querySelector('[data-pdd-badge]');
    var pinEl = root.querySelector('[data-pdd-pin]');
    var errorMessageEl = root.querySelector('[data-pdd-error-message]');
    var errorPinEl = root.querySelector('[data-pdd-error-pin]');
    var changeButtons = root.querySelectorAll('[data-pdd-change]');

    if (!input || !checkButton || !formRow || !successRow || !errorRow) {
      console.warn('[Pincode] Required pincode markup is missing. Check data-pdd-* attributes.', root);
      return;
    }

    var requestSequence = 0;

    function syncClearButton() {
      if (clearButton) {
        clearButton.hidden = !input.value.length;
      }
    }

    function setStatus(message) {
      if (status) status.textContent = message || '';
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }

    function showForm() {
      formRow.hidden = false;
      successRow.hidden = true;
      errorRow.hidden = true;
      root.classList.remove('pdd--success', 'pdd--error');
      syncClearButton();
    }

    function showSuccess(message, pin, isStandard) {
      if (dateEl) dateEl.textContent = message;
      if (prefixEl) prefixEl.textContent = isStandard ? 'Delivery within' : 'Get it by';
      if (badgeEl) badgeEl.hidden = !!isStandard;
      if (pinEl) pinEl.textContent = pin;
      formRow.hidden = true;
      successRow.hidden = false;
      errorRow.hidden = true;
      root.classList.add('pdd--success');
      root.classList.remove('pdd--error');
      setStatus('');
    }

    function showError(message, pin) {
      if (errorMessageEl) errorMessageEl.textContent = message;
      if (errorPinEl) errorPinEl.textContent = pin || '';
      formRow.hidden = true;
      successRow.hidden = true;
      errorRow.hidden = false;
      root.classList.add('pdd--error');
      root.classList.remove('pdd--success');
      setStatus('');
    }

    function setLoading(loading) {
      root.classList.toggle('pdd--loading', loading);
      checkButton.disabled = loading;
      checkButton.setAttribute('aria-busy', loading ? 'true' : 'false');
      if (loader) loader.hidden = !loading;
      if (loading) setStatus('');
    }

    function validPin(pin) {
      return /^[1-9][0-9]{5}$/.test(pin);
    }

    function showStandardDelivery(pin) {
      showSuccess('3 to 5 Days', pin, true);
    }

    function handleNonServiceable(itemData, pin, sequence) {
      var displayMessage = itemData && itemData.dispMessage ? String(itemData.dispMessage) : '';

      if (/invalid/i.test(displayMessage)) {
        if (sequence === requestSequence) showError('Invalid Pincode', pin);
        return Promise.resolve();
      }

      return verifyIndianPincode(pin).then(function (isValid) {
        if (sequence !== requestSequence) return;

        if (isValid === false) showError('Invalid Pincode', pin);
        else showStandardDelivery(pin);
      });
    }

    function runCheck() {
      var pin = String(input.value || '').replace(/\D/g, '').slice(0, 6);
      input.value = pin;
      syncClearButton();

      if (!validPin(pin)) {
        showForm();
        setStatus('Please enter a valid 6-digit pincode');
        input.focus();
        return Promise.resolve();
      }

      var sku = getSku(root);
      if (!sku) {
        showForm();
        setStatus('Unable to identify the product SKU. Please refresh the page and try again.');
        console.error('[Pincode] No SKU found. Check product variant JSON or data-default-sku.', root);
        return Promise.resolve();
      }

      safeStorageSet(PIN_STORAGE_KEY, pin);

      var sequence = ++requestSequence;
      setLoading(true);

      var payload = {
        pincode: pin,
        ndd: false,
        variantSkuList: [sku]
      };

      return fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (response) {
          if (!response.ok) throw new Error('Delivery API returned HTTP ' + response.status);
          return response.json();
        })
        .then(function (response) {
          if (sequence !== requestSequence) return;

          var responseData = response && response.data;
          if (!responseData || typeof responseData !== 'object') {
            showError('EDD Not Available', pin);
            return;
          }

          var skuKeys = Object.keys(responseData).filter(function (key) {
            return key !== 'ndd_charges';
          });

          if (!skuKeys.length) {
            showError('EDD Not Available', pin);
            return;
          }

          var itemData = responseData[sku] || responseData[skuKeys[0]];

          if (!itemData || itemData.status === false ||
              !Array.isArray(itemData.data) || itemData.data.length === 0) {
            return handleNonServiceable(itemData, pin, sequence);
          }

          var deliveryDate = itemData.data[0] && itemData.data[0].bufferedDeliveryDate;
          var formattedDate = deliveryDate ? formatDate(deliveryDate) : '';

          if (!formattedDate) {
            showError('EDD Not Available', pin);
            return;
          }

          showSuccess(formattedDate, pin, false);
        })
        .catch(function (error) {
          if (sequence !== requestSequence) return;
          console.error('[Pincode] Delivery check failed:', error);
          showError('EDD Not Available', pin);
        })
        .finally(function () {
          if (sequence === requestSequence) setLoading(false);
        });
    }

    checkButton.addEventListener('click', runCheck);

    if (clearButton) {
      clearButton.addEventListener('click', function () {
        input.value = '';
        syncClearButton();
        setStatus('');
        input.focus();
      });
    }

    input.addEventListener('input', function () {
      var digits = input.value.replace(/\D/g, '').slice(0, 6);
      if (digits !== input.value) input.value = digits;
      syncClearButton();
      if (status && status.textContent) setStatus('');
    });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        runCheck();
      }
    });

    changeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        requestSequence++;
        setLoading(false);
        showForm();
        setStatus('');
        input.focus();
        try { input.setSelectionRange(input.value.length, input.value.length); }
        catch (error) {}
      });
    });

    var picker = getPicker(root);
    if (picker && typeof MutationObserver !== 'undefined') {
      var variantObserver = new MutationObserver(function () {
        root.dataset.currentSku = getSku(root);
      });
      variantObserver.observe(picker, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['value', 'checked']
      });
      picker.addEventListener('change', function () {
        root.dataset.currentSku = getSku(root);
      });
      picker.addEventListener('variant:change', function () {
        root.dataset.currentSku = getSku(root);
      });
    }

    var savedPin = safeStorageGet(PIN_STORAGE_KEY);
    if (savedPin && validPin(savedPin)) {
      input.value = savedPin;
      syncClearButton();
      runCheck();
    } else {
      setLoading(false);
      showForm();
    }
  }

  function boot() {
    document.querySelectorAll(ROOT_SELECTOR).forEach(init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  document.addEventListener('shopify:section:load', boot);
})();