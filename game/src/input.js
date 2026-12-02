// Cinder Circuit — keyboard + mouse input. Importing this file touches nothing:
// listeners attach only when createInput() runs in a browser.
export function createInput() {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    attached: false,

    attach(target) {
      if (this.attached) return;
      if (typeof window === 'undefined' || !target) return;
      this.attached = true;
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
        this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      });
      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      });
      target.addEventListener('mousemove', (e) => {
        const rect = target.getBoundingClientRect();
        this.mouse.x = e.clientX - rect.left;
        this.mouse.y = e.clientY - rect.top;
      });
      target.addEventListener('mousedown', (e) => {
        const rect = target.getBoundingClientRect();
        this.mouse.clicked = true;
        this.mouse.clickX = e.clientX - rect.left;
        this.mouse.clickY = e.clientY - rect.top;
      });
    },

    /** True while the named key is held (accepts 'ArrowUp' or 'w' style names). */
    held(...names) {
      return names.some((n) => this.keys.has(n));
    },

    /** Consume one mouse click, returning its position or null. */
    takeClick() {
      if (!this.mouse.clicked) return null;
      this.mouse.clicked = false;
      return { x: this.mouse.clickX, y: this.mouse.clickY };
    },
  };
  return input;
}

/** Turn raw keys into a drive command: { throttle, brake, steer }. */
export function readDriveInput(input) {
  const up = input.held('ArrowUp', 'w');
  const down = input.held('ArrowDown', 's');
  const left = input.held('ArrowLeft', 'a');
  const right = input.held('ArrowRight', 'd');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}
