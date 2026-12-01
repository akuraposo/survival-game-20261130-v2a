// Keyboard + mouse input, with no drawing and no game rules in it.
// Movement keys are read every frame; clicks and key presses arrive as
// one-shot actions the game loop consumes, so a click is never lost or
// repeated by a slow frame.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_MUTE = 8;
export const ACTION_BUILD_1 = 16;
export const ACTION_BUILD_2 = 32;
export const ACTION_BUILD_3 = 64;
export const ACTION_CANCEL = 128;

/** Which build slot keys 1/2/3 map to. */
export const BUILD_KEYS = { Digit1: ACTION_BUILD_1, Digit2: ACTION_BUILD_2, Digit3: ACTION_BUILD_3 };

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  // Latest pointer in canvas CSS pixels; main.js converts to world coords.
  let pointer = { x: 0, y: 0, down: false, clicked: false, rightClicked: false };

  function onKeyDown(event) {
    if (event.repeat) return;
    if (MOVE_KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') { actions |= ACTION_CONFIRM; event.preventDefault(); }
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyQ') actions |= ACTION_EAT;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (BUILD_KEYS[event.code]) actions |= BUILD_KEYS[event.code];
    else if (event.code === 'KeyR') actions |= ACTION_CONFIRM;
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    trackPointer(event);
    if (event.button === 0) { pointer.down = true; pointer.clicked = true; }
    if (event.button === 2) pointer.rightClicked = true;
    event.preventDefault();
  }

  function onMouseUp(event) {
    if (event.button === 0) pointer.down = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function onBlur() {
    held.clear();
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onMouseDown);
  window.addEventListener('pointerup', onMouseUp);
  canvas.addEventListener('pointermove', trackPointer);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', onBlur);

  /** Normalised movement direction from the held keys. */
  function direction() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const move = MOVE_KEYS[code];
      if (move) { x += move[0]; y += move[1]; }
    }
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
  }

  /** Actions pressed since the last call; clears them. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** Pointer events since the last call; clears the one-shot flags. */
  function takePointer() {
    const taken = { ...pointer };
    pointer.clicked = false;
    pointer.rightClicked = false;
    return taken;
  }

  return { direction, takeActions, takePointer };
}
