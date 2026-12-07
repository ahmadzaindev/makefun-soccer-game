// Human input for Nusantara Strike: WASD / arrow keys move, the mouse
// aims, click passes, holding the mouse (or K) charges a shot, E plays a
// through ball, Shift sprints, Q switches player. Input is sampled into a
// plain object each frame so the simulation and the headless tests can
// drive the game without a real keyboard.

export function createInput(canvas) {
  const input = {
    moveX: 0, moveY: 0,
    aimX: 900, aimY: 360,
    sprint: false,
    passPressed: false,
    throughPressed: false,
    shootHeld: false,
    shootReleased: false,
    switchPressed: false,
    tacklePressed: false,
    pausePressed: false,
    mutePressed: false,
    confirmPressed: false,
    clickX: -1, clickY: -1,
    keys: new Set(),
    scripted: null, // tests may set a function returning overrides
  };

  function toGame(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / r.width) * 1280,
      y: ((ev.clientY - r.top) / r.height) * 720,
    };
  }

  canvas.addEventListener('mousemove', (ev) => {
    const p = toGame(ev);
    input.aimX = p.x; input.aimY = p.y;
  });
  canvas.addEventListener('mousedown', (ev) => {
    const p = toGame(ev);
    input.aimX = p.x; input.aimY = p.y;
    input.clickX = p.x; input.clickY = p.y;
    if (ev.button === 0) { input.passPressed = true; input.shootHeld = true; }
    if (ev.button === 2) { input.throughPressed = true; }
  });
  canvas.addEventListener('mouseup', (ev) => {
    if (ev.button === 0) { input.shootHeld = false; input.shootReleased = true; }
  });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    input.keys.add(k);
    if (k === 'j') { input.passPressed = true; input.tacklePressed = true; }
    if (k === 'k') input.shootHeld = true;
    if (k === 'e') input.throughPressed = true;
    if (k === 'q' || k === 'tab') { input.switchPressed = true; ev.preventDefault(); }
    if (k === 'p' || k === 'escape') input.pausePressed = true;
    if (k === 'm') input.mutePressed = true;
    if (k === 'enter' || k === ' ') { input.confirmPressed = true; }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  });
  window.addEventListener('keyup', (ev) => {
    const k = ev.key.toLowerCase();
    input.keys.delete(k);
    if (k === 'k') { input.shootHeld = false; input.shootReleased = true; }
  });

  input.sample = function sample() {
    const k = input.keys;
    let mx = 0, my = 0;
    if (k.has('a') || k.has('arrowleft')) mx -= 1;
    if (k.has('d') || k.has('arrowright')) mx += 1;
    if (k.has('w') || k.has('arrowup')) my -= 1;
    if (k.has('s') || k.has('arrowdown')) my += 1;
    const len = Math.hypot(mx, my) || 1;
    input.moveX = mx / len;
    input.moveY = my / len;
    input.sprint = k.has('shift');
    if (input.scripted) Object.assign(input, input.scripted(input));
    return input;
  };

  input.consume = function consume() {
    input.passPressed = false;
    input.throughPressed = false;
    input.shootReleased = false;
    input.switchPressed = false;
    input.tacklePressed = false;
    input.pausePressed = false;
    input.mutePressed = false;
    input.confirmPressed = false;
    input.clickX = -1; input.clickY = -1;
  };

  return input;
}
