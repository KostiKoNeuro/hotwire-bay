// Key bindings as data (ARCHITECTURE §5). The HUD reads labels from here. Owner: Opus.
export const BINDINGS = {
  forward: { keys: ['KeyW', 'ArrowUp'], label: 'W' },
  back: { keys: ['KeyS', 'ArrowDown'], label: 'S' },
  left: { keys: ['KeyA', 'ArrowLeft'], label: 'A' },
  right: { keys: ['KeyD', 'ArrowRight'], label: 'D' },
  sprint: { keys: ['ShiftLeft', 'ShiftRight'], label: 'Shift' },   // + nitro in a car
  jump: { keys: ['Space'], label: 'Space' },                        // + handbrake in a car
  enter: { keys: ['KeyF', 'KeyE'], label: 'F' },
  fire: { keys: ['Mouse0'], label: 'LMB' },
  aim: { keys: ['Mouse2'], label: 'RMB' },
  recover: { keys: ['KeyR'], label: 'R' },
  radio: { keys: ['KeyQ'], label: 'Q' },
  rearLook: { keys: ['KeyC'], label: 'C' },
  camera: { keys: ['KeyV'], label: 'V' },
  horn: { keys: ['KeyH'], label: 'H' },
  grenade: { keys: ['KeyG'], label: 'G' },
  job: { keys: ['KeyJ'], label: 'J' },                              // round 5: vigilante side job in a police car
  map: { keys: ['KeyM'], label: 'M' },
  pause: { keys: ['Escape', 'KeyP'], label: 'Esc' },
  skip: { keys: ['Enter', 'Space'], label: 'Enter' },
  newGame: { keys: ['KeyN'], label: 'N' },                          // round 7: on the title, start fresh over a save
  overlay: { keys: ['F9'], label: 'F9' },
  weapon1: { keys: ['Digit1'], label: '1' }, weapon2: { keys: ['Digit2'], label: '2' }, weapon3: { keys: ['Digit3'], label: '3' },
  weapon4: { keys: ['Digit4'], label: '4' }, weapon5: { keys: ['Digit5'], label: '5' }, weapon6: { keys: ['Digit6'], label: '6' },
  weaponNext: { keys: ['WheelDown'], label: 'Wheel' }, weaponPrev: { keys: ['WheelUp'], label: 'Wheel' },
};
/** code → [actions] */
export const KEY_TO_ACTIONS = (() => {
  const m = {};
  for (const [a, b] of Object.entries(BINDINGS)) for (const k of b.keys) (m[k] = m[k] || []).push(a);
  return m;
})();
export const keyLabel = (action) => (BINDINGS[action] ? BINDINGS[action].label : action);
