if (!customElements.get('global-countdown')) {
  const DAY = 86400;

  // Returns the active window in seconds, or null if nothing is running now.
  window.getCountdownWindow = function (start, end, daily, now = Date.now() / 1000) {
    if (!end || now >= end || (start && now < start)) return null;
    if (!daily || !start) return { end };
    // Daily: same clock hours every day between the start and end dates
    const length = (end - start) % DAY || DAY;
    const from = start + Math.floor((now - start) / DAY) * DAY;
    return now < from + length ? { end: from + length } : null;
  };

  customElements.define('global-countdown', class extends HTMLElement {
    connectedCallback() {
      this.tick();
      this.timer = setInterval(() => this.tick(), 1000);
    }

    disconnectedCallback() {
      clearInterval(this.timer);
    }

    tick() {
      const { start, end, daily } = this.dataset;
      const active = window.getCountdownWindow(Number(start), Number(end), daily === 'true');
      this.hidden = !active;
      if (!active) return;

      const left = Math.ceil(active.end - Date.now() / 1000);
      const showSeconds = this.dataset.seconds === 'true';
      const total = showSeconds ? left : Math.ceil(left / 60) * 60;
      const pad = (n) => String(n).padStart(2, '0');
      let text = `H ${pad(Math.floor(total / 3600))}:M ${pad(Math.floor((total % 3600) / 60))}`;
      if (showSeconds) text += `:S ${pad(total % 60)}`;
      this.textContent = text;
    }
  });
}