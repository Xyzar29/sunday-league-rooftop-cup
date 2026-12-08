// input.js — keyboard and mouse state for Sunday League: Rooftop Cup.
// One clear job: listen to the keyboard and the mouse and expose one tidy
// snapshot (keys held, mouse position, clicks, charged shots) to the rest of
// the game. It never moves a player or a ball itself.

const Input = (function buildInput() {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since the last frame was consumed
  const mouse = { x: PITCH_CX, y: PITCH_CY, down: false, clicked: false, released: false };
  let chargeStart = 0; // performance.now() when the shot button went down, else 0
  let shotPower = 0; // 0..1 while the shot button is held

  // Keys we use, so the page never scrolls while the game is played.
  const GAME_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Space', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape',
    'KeyR', 'Enter', 'Tab', 'KeyQ',
  ]);

  function onKeyDown(e) {
    if (!GAME_KEYS.has(e.code)) return;
    if (e.code === 'Tab') e.preventDefault();
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) {
      keys.add(e.code);
      pressed.add(e.code);
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
    mouse.down = false;
    chargeStart = 0;
    shotPower = 0;
  }

  function canvasPos(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }

  function attach(canvas) {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('mousemove', (e) => {
      const p = canvasPos(canvas, e.clientX, e.clientY);
      mouse.x = p.x;
      mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const p = canvasPos(canvas, e.clientX, e.clientY);
      mouse.x = p.x;
      mouse.y = p.y;
      mouse.down = true;
      mouse.clicked = true;
      if (chargeStart === 0) chargeStart = performance.now();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      mouse.down = false;
      mouse.released = true;
      chargeStart = 0;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Movement vector from WASD / arrow keys, normalised, in pitch coordinates.
  function moveVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  function sprinting() {
    return keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  // True once when the key went down since the last consume() call.
  function wasPressed(code) {
    return pressed.has(code);
  }

  function chargeHeld() {
    return mouse.down || keys.has('Space');
  }

  // How hard the shot is, 0..1, growing the longer the button is held.
  function updateCharge(now) {
    if (chargeStart > 0) {
      shotPower = clamp((now - chargeStart) / 900, 0, 1);
    } else if (keys.has('Space')) {
      shotPower = clamp(shotPower + 1 / 54, 0, 1);
    } else {
      shotPower = 0;
    }
    return shotPower;
  }

  function consume() {
    pressed.clear();
    mouse.clicked = false;
    mouse.released = false;
  }

  return {
    keys, mouse, attach, moveVector, sprinting, wasPressed,
    chargeHeld, updateCharge, consume,
    get shotPower() { return shotPower; },
  };
})();
