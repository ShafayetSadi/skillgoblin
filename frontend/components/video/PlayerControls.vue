<template>
  <div
    class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/60 to-transparent px-2 sm:px-3 pt-8 pb-1.5 text-white text-sm transition-opacity duration-200 [color-scheme:dark]"
    :class="visible ? 'opacity-100' : 'opacity-0 pointer-events-none'"
    data-testid="player-controls"
  >
    <input
      type="range"
      class="player-range w-full"
      data-testid="player-seek"
      data-player-seek
      aria-label="Seek"
      min="0"
      step="0.1"
      :max="duration || 0"
      :value="position"
      :disabled="!duration"
      :aria-valuetext="`${formatTime(position)} of ${formatTime(duration)}`"
      :style="{ '--played': percent(position), '--buffered': percent(Math.max(buffered, position)) }"
      @input="$emit('seek', Number($event.target.value))"
    >
    <div class="flex items-center gap-0.5 sm:gap-1">
      <button type="button" class="player-button" data-testid="player-play"
        :aria-label="paused ? 'Play' : 'Pause'" :title="paused ? 'Play (K)' : 'Pause (K)'" @click="$emit('toggle-play')">
        <svg class="size-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path :d="paused ? 'M8 5v14l11-7z' : 'M6 5h4v14H6zM14 5h4v14h-4z'" />
        </svg>
      </button>
      <button v-for="skip in SKIPS" :key="skip.delta" type="button" class="player-button" :data-testid="skip.testid"
        :aria-label="skip.label" :title="`${skip.label} (${skip.key})`" @click="$emit('skip', skip.delta)">
        <svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <g :transform="skip.delta > 0 ? 'matrix(-1 0 0 1 24 0)' : undefined">
            <path d="M7.5 5.5A8.5 8.5 0 1 1 3.6 11" /><path d="M8 2 7.2 5.8 11 6.6" />
          </g>
          <text x="12" y="15.8" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">10</text>
        </svg>
      </button>
      <button type="button" class="player-button player-wide-only" data-testid="player-mute"
        :aria-label="muted ? 'Unmute' : 'Mute'" :title="muted ? 'Unmute (M)' : 'Mute (M)'" @click="$emit('toggle-mute')">
        <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
          <path :d="muted ? 'm16 9 5 6m0-6-5 6' : 'M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12'" />
        </svg>
      </button>
      <input type="range" class="player-range player-wide-only w-20" data-testid="player-volume" aria-label="Volume"
        min="0" max="1" step="0.05" :value="muted ? 0 : volume"
        :style="{ '--played': `${(muted ? 0 : volume) * 100}%`, '--buffered': '0%' }"
        @input="$emit('volume', Number($event.target.value))">
      <span class="px-1 tabular-nums whitespace-nowrap text-xs sm:text-sm" data-testid="player-time">
        {{ formatTime(position) }}<span class="player-wide-only text-gray-300"> / {{ formatTime(duration) }}</span>
      </span>

      <div class="ml-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
        <select
          v-if="tracks.length"
          class="player-select sm:max-w-36"
          data-testid="player-subtitle-selector"
          aria-label="Subtitles"
          title="Subtitles (C)"
          :value="trackId"
          @change="$emit('track', $event.target.value)"
        >
          <option value="">CC off</option>
          <option v-for="track in tracks" :key="track.id" :value="track.id">{{ track.label }}</option>
        </select>
        <select
          class="player-select"
          data-testid="player-speed"
          aria-label="Playback speed"
          title="Playback speed (< and >)"
          :value="rate"
          @change="$emit('rate', Number($event.target.value))"
        >
          <option v-for="r in ALLOWED_RATES" :key="r" :value="r">{{ r }}×</option>
        </select>
        <button v-if="pipSupported" type="button" class="player-button player-wide-only" data-testid="player-pip"
          aria-label="Picture-in-picture" :aria-pressed="pipActive"
          :title="pipActive ? 'Exit picture-in-picture' : 'Picture-in-picture'" @click="$emit('toggle-pip')">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor" stroke="none" />
          </svg>
        </button>
        <button type="button" class="player-button" data-testid="player-fullscreen"
          :aria-label="fullscreen ? 'Exit fullscreen' : 'Fullscreen'"
          :title="fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'" @click="$emit('toggle-fullscreen')">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path :d="fullscreen ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'" />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ALLOWED_RATES } from '../../utils/playerPreferences.js';
import { formatTime } from '../../utils/playerShortcuts.js';

const props = defineProps({
  visible: Boolean,
  paused: Boolean,
  position: { type: Number, default: 0 },
  duration: { type: Number, default: 0 },
  buffered: { type: Number, default: 0 },
  muted: Boolean,
  volume: { type: Number, default: 1 },
  rate: { type: Number, default: 1 },
  tracks: { type: Array, default: () => [] },
  trackId: { type: String, default: '' },
  pipSupported: Boolean,
  pipActive: Boolean,
  fullscreen: Boolean,
});
defineEmits(['toggle-play', 'skip', 'seek', 'toggle-mute', 'volume', 'rate', 'track', 'toggle-pip', 'toggle-fullscreen']);

const SKIPS = [
  { delta: -10, label: 'Back 10 seconds', key: 'J', testid: 'player-skip-back' },
  { delta: 10, label: 'Forward 10 seconds', key: 'L', testid: 'player-skip-forward' },
];

function percent(value) {
  return props.duration ? `${Math.min(100, (value / props.duration) * 100)}%` : '0%';
}
</script>

<style scoped>
.player-button {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.375rem;
}
.player-button:hover, .player-button[aria-pressed="true"] { background-color: rgb(255 255 255 / 0.18); }
.player-select {
  height: 2rem;
  border: 0;
  border-radius: 0.375rem;
  background-color: transparent;
  padding: 0 1.5rem 0 0.5rem;
  background-position: right 0.125rem center;
  font-size: 0.8125rem;
  text-overflow: ellipsis;
}
.player-select:hover { background-color: rgb(255 255 255 / 0.18); }
.player-select option { background-color: var(--color-gray-900); color: white; }
.player-button:focus-visible, .player-select:focus-visible, .player-range:focus-visible {
  outline: 2px solid var(--color-primary-300);
  outline-offset: 1px;
}
@media (max-width: 639px) {
  .player-button { width: 2rem; }
  .player-wide-only { display: none; }
  .player-select { width: 2.625rem; padding: 0 0.125rem; background-image: none; text-align: center; }
}

.player-range {
  appearance: none;
  height: 1.25rem;
  background: transparent;
  cursor: pointer;
  border-radius: 0.25rem;
  --track: linear-gradient(to right,
    var(--color-primary-400) var(--played),
    rgb(255 255 255 / 0.55) var(--played) var(--buffered),
    rgb(255 255 255 / 0.25) var(--buffered));
}
.player-range:disabled { cursor: default; }
.player-range::-webkit-slider-runnable-track { height: 0.25rem; border-radius: 1rem; background: var(--track); }
.player-range::-moz-range-track { height: 0.25rem; border-radius: 1rem; background: var(--track); }
.player-range::-webkit-slider-thumb {
  appearance: none;
  width: 0.875rem;
  height: 0.875rem;
  margin-top: -0.3125rem;
  border-radius: 50%;
  background: white;
}
.player-range::-moz-range-thumb { width: 0.875rem; height: 0.875rem; border: 0; border-radius: 50%; background: white; }
</style>
