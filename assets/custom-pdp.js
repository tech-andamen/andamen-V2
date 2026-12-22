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

    this.magnifier.style.backgroundImage = `url("${media.full}")`; this.magnifier.style.backgroundSize = `${backgroundWidth}px ${backgroundHeight}px`; this.magnifier.style.backgroundPosition = `${backgroundX}px ${backgroundY}px`;  let left = clientX + 24; let top = clientY + 24;  if (left + size > window.innerWidth) left = clientX - size - 24; if (top + size > window.innerHeight) top = clientY - size - 24;  this.magnifier.style.left = `${Math.max(0, Math.min(left,