// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { formatTime, playerShortcut } from '../../utils/playerShortcuts.js';

function press(key, html = '<div></div>', init = {}) {
  document.body.innerHTML = html;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  let action;
  const read = e => { action = playerShortcut(e); };
  document.addEventListener('keydown', read, { once: true });
  document.body.firstElementChild.dispatchEvent(event);
  return action;
}

describe('playerShortcut', () => {
  it.each([
    [' ', 'toggle-play'], ['k', 'toggle-play'], ['K', 'toggle-play'],
    ['j', 'skip-back'], ['ArrowLeft', 'skip-back'],
    ['l', 'skip-forward'], ['ArrowRight', 'skip-forward'],
    ['f', 'toggle-fullscreen'], ['m', 'toggle-mute'], ['c', 'toggle-captions'],
    ['<', 'slower'], ['>', 'faster'],
  ])('maps %s to %s', (key, action) => expect(press(key)).toBe(action));

  it('ignores unknown keys and browser shortcuts', () => {
    expect(press('x')).toBeNull();
    expect(press('constructor')).toBeNull();
    expect(press('f', undefined, { ctrlKey: true })).toBeNull();
    expect(press('l', undefined, { metaKey: true })).toBeNull();
    expect(press('ArrowLeft', undefined, { altKey: true })).toBeNull();
  });

  it.each(['<input type="search">', '<input>', '<textarea></textarea>', '<select></select>'])(
    'leaves typing in %s alone', html => {
      expect(press('k', html)).toBeNull();
      expect(press(' ', html)).toBeNull();
    });

  it('lets Space activate a focused control but keeps letter shortcuts', () => {
    expect(press(' ', '<button></button>')).toBeNull();
    expect(press(' ', '<input type="checkbox">')).toBeNull();
    expect(press('k', '<button></button>')).toBe('toggle-play');
  });

  it('skips with arrows on the seek bar but not on other sliders', () => {
    expect(press('ArrowLeft', '<input type="range" data-player-seek>')).toBe('skip-back');
    expect(press('ArrowLeft', '<input type="range">')).toBeNull();
  });

  it('repeats only skips while a key is held', () => {
    expect(press('l', undefined, { repeat: true })).toBe('skip-forward');
    expect(press('k', undefined, { repeat: true })).toBeNull();
  });
});

describe('formatTime', () => {
  it.each([[0, '0:00'], [9.9, '0:09'], [854, '14:14'], [3661, '1:01:01'], [NaN, '0:00'], [Infinity, '0:00']])(
    'formats %s as %s', (value, text) => expect(formatTime(value)).toBe(text));
});
