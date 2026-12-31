if (!customElements.get('announcement-slider')) {
  customElements.define('announcement-slider', class extends HTMLElement {
    connectedCallback() {
      this.index = 0;
      this.onclick = (event) => {
        const arrow = event.target.closest('[data-dir]');
        if (arrow) this.show(this.index + Number(arrow.dataset.dir));
        const code = event.target.closest('[data-code]');
        if (code) this.copy(code);
      };
      this.show(0);
      // Re-check each second so slides appear and expire without a reload
      let elapsed = 0;
      this.timer = setInterval(() => {
        const paused = this.matches(':hover, :focus-within');
        const rotate = this.dataset.autoplay === 'true' && !paused && ++elapsed >= Number(this.dataset.speed);
        if (rotate) elapsed = 0;
        this.show(this.index + (rotate ? 1 : 0));
      }, 1000);
    }

    disconnectedCallback() {
      clearInterval(this.timer);
    }

    show(index) {
      const all = [...this.querySelectorAll('.ab__slide')];
      const live = all.filter((s) => !s.dataset.end || window.getCountdownWindow(
        Number(s.dataset.start), Number(s.dataset.end), s.dataset.daily === 'true'
      )).filter((s) => !s.dataset.start || Date.now() / 1000 >= Number(s.dataset.start));
      this.index = live.length ? (index + live.length) % live.length : 0;
      all.forEach((s) => (s.hidden = s !== live[this.index]));
      this.querySelectorAll('[data-dir]').forEach((b) => (b.hidden = live.length < 2));
    }

    copy(button) {
      navigator.clipboard.writeText(button.dataset.code).then(() => {
        button.textContent = 'Code copied';
        setTimeout(() => (button.textContent = button.dataset.code), 2000);
      });
    }
  });
}