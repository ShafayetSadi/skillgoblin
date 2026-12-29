// Maps a keydown to a player action. Kept free of DOM side effects so the
// rules about when NOT to steal a key from the page can be unit tested.
const KEY_ACTIONS = {
  k: 'toggle-play',
  ' ': 'toggle-play',
  j: 'skip-back',
  arrowleft: 'skip-back',
  l: 'skip-forward',
  arrowright: 'skip-forward',
  f: 'toggle-fullscreen',
  m: 'toggle-mute',
  c: 'toggle-captions',
  '<': 'slower',
  '>': 'faster',
};
const REPEATABLE = new Set(['skip-back', 'skip-forward']);
const NATIVE_SPACE = 'button, a[href], summary, [role="button"], [role="link"]';
const NON_TEXT_INPUTS = new Set(['range', 'checkbox', 'radio', 'button']);

export function playerShortcut(event) {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = String(event.key || '').toLowerCase();
  const action = Object.hasOwn(KEY_ACTIONS, key) ? KEY_ACTIONS[key] : null;
  if (!action) return null;
  if (event.repeat && !REPEATABLE.has(action)) return null;

  const target = event.target;
  if (typeof target?.closest !== 'function') return action;
  if (target.isContentEditable || target.closest('textarea, select, [contenteditable="true"]')) return null;
  if (key === ' ' && target.closest(NATIVE_SPACE)) return null;
  const input = target.closest('input');
  if (input) {
    if (!NON_TEXT_INPUTS.has(input.type)) return null;
    // Arrows adjust a slider such as volume. The seek bar opts in to the
    // player's 10-second skip instead of its own very fine step.
    if (key.startsWith('arrow') && !input.hasAttribute('data-player-seek')) return null;
    if (key === ' ' && input.type !== 'range') return null;
  }
  return action;
}

export function formatTime(value) {
  const total = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}
