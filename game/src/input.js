// Keyboard and mouse input, kept separate from the match logic.
// The match only ever sees a plain controls object, which is what makes the
// same logic runnable headlessly for tests and screenshots.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered keys, cleared each frame
    this.released = new Set(); // keys released since the last frame
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this._onKeyDown = (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        this.keys.add(event.code);
        this.pressed.add(event.code);
      }
    };
    this._onKeyUp = (event) => {
      this.keys.delete(event.code);
      this.released.add(event.code);
    };
    this._onMouseMove = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
    };
    this._onMouseDown = (event) => {
      this._onMouseMove(event);
      this.mouse.clicked = true;
      this.mouse.clickX = this.mouse.x;
      this.mouse.clickY = this.mouse.y;
    };
    this._onBlur = () => {
      this.keys.clear();
      this.pressed.clear();
      this.released.clear();
    };
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
  }

  // Movement vector from WASD or the arrow keys, normalised.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  // The plain controls object the match consumes each frame.
  controls() {
    const move = this.moveVector();
    return {
      move,
      shotHeld: this.keys.has('Space'),
      shotReleased: this.released.has('Space'),
      passPressed: this.pressed.has('KeyX'),
      sprintHeld: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      startPressed: this.pressed.has('Enter'),
      rematchPressed: this.pressed.has('KeyR'),
      mutePressed: this.pressed.has('KeyM'),
      click: this.mouse.clicked ? { x: this.mouse.clickX, y: this.mouse.clickY } : null,
      auto: false,
    };
  }

  // Call at the end of each frame: edges fire once, clicks fire once.
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mouse.clicked = false;
  }
}
