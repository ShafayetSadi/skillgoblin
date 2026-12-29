<template>
  <div class="bg-black rounded-xl overflow-hidden">
    <!-- Fullscreen targets this wrapper rather than the <video>, so the
         controls, subtitles menu and next-lesson prompt come along. -->
    <div
      ref="stage"
      class="aspect-video relative bg-black"
      :class="{ 'cursor-none': src && !controlsShown }"
      data-testid="player-stage"
      @pointermove="showControls"
      @pointerleave="onPointerLeave"
      @pointerdown.capture="onPointerDown"
      @focusin="showControls"
    >
      <video
        v-if="src"
        ref="player"
        class="absolute inset-0 w-full h-full"
        :class="{ 'captions-raised': captionsRaised }"
        crossorigin="anonymous"
        playsinline
        @timeupdate="onTimeUpdate"
        @ended="onEnded"
        @play="onPlay"
        @pause="onPause"
        @seeking="onSeeking"
        @seeked="$emit('seeked')"
        @progress="syncBuffered"
        @durationchange="syncTime"
        @volumechange="syncVolume"
        @click="onVideoClick"
        @dblclick="toggleFullscreen"
        @waiting="onWaiting"
        @playing="onPlaying"
        @canplay="onCanPlay"
        @error="onError"
        @loadstart="onLoadStart"
        @loadedmetadata="onLoadedMetadata"
      >
        <source :key="src" :src="src" type="video/mp4" @error="onError">
        <track
          v-if="subtitleSrc"
          ref="subtitleTrack"
          :key="subtitleSrc"
          kind="subtitles"
          :src="subtitleSrc"
          :srclang="subtitleLanguage"
          :label="subtitleLabel || subtitleLanguage"
        >
        Your browser does not support the video tag.
      </video>
      <div v-else class="w-full h-full flex items-center justify-center">
        <p class="text-white dark:text-gray-400">{{ placeholderText }}</p>
      </div>

      <!-- Buffering spinner: visible only when the player is stalled waiting
           for data AND there's no terminal error. -->
      <div
        v-if="src && isBuffering && !errorState"
        class="pointer-events-none absolute inset-0 flex items-center justify-center"
        data-testid="player-buffering"
        aria-hidden="true"
      >
        <span class="inline-block h-12 w-12 rounded-full border-4 border-white/30 border-t-white animate-spin"></span>
      </div>

      <!-- Error overlay: covers the entire player area with a retry path so
           the user isn't staring at a frozen frame after a network blip
           or a missing file. The Retry button re-runs <video>.load(),
           which fires loadstart/canplay if the resource recovered. -->
      <div
        v-if="src && errorState"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 text-white text-center px-4 pb-16"
        data-testid="player-error"
        role="alert"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 text-red-400 max-sm:hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3m0 3h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <p class="text-sm font-medium">Could not load this video.</p>
        <button
          type="button"
          data-testid="player-retry"
          class="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 text-sm"
          @click="retryLoad"
        >Retry</button>
      </div>

      <PlayerControls
        v-if="src"
        :inert="nextPrompt ? true : undefined"
        :visible="controlsShown"
        :paused="paused"
        :position="position"
        :duration="duration"
        :buffered="buffered"
        :muted="muted"
        :volume="volume"
        :rate="playbackRate"
        :tracks="trackOptions"
        :track-id="selectedTrackId"
        :pip-supported="pipSupported"
        :pip-active="isPipActive"
        :fullscreen="isFullscreen"
        @toggle-play="togglePlayback"
        @skip="skip"
        @seek="seekTo"
        @toggle-mute="toggleMute"
        @volume="setVolume"
        @rate="setRate"
        @track="selectSubtitleTrack"
        @toggle-pip="togglePip"
        @toggle-fullscreen="toggleFullscreen"
      />

      <div
        v-if="nextPrompt"
        ref="nextPromptEl"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-4 text-center text-white"
        data-testid="player-next-prompt"
      >
        <div class="max-w-full" role="status">
          <p class="text-sm text-gray-300">Next lesson</p>
          <p class="line-clamp-2 text-base sm:text-xl font-semibold">{{ nextPrompt.title }}</p>
        </div>
        <p v-if="nextPrompt.secondsLeft !== null" class="text-sm text-gray-300 tabular-nums" aria-hidden="true">
          Starting in {{ nextPrompt.secondsLeft }}s
        </p>
        <div class="flex gap-2 text-sm font-semibold">
          <button type="button" class="h-10 rounded-lg border border-gray-500 px-4 hover:bg-white/10"
            data-testid="player-next-cancel" @click="cancelNext">Cancel</button>
          <button type="button" class="h-10 rounded-lg bg-primary-600 px-4 hover:bg-primary-500"
            data-testid="player-next-play" @click="playNext">Play now</button>
        </div>
      </div>
    </div>
    <div
      v-if="src"
      class="flex flex-wrap items-center gap-2 sm:gap-3 px-2 sm:px-3 py-2 bg-gray-800 text-gray-100 text-sm"
    >
      <label class="inline-flex min-h-9 items-center gap-2 text-xs cursor-pointer"
        title="Start the next lesson automatically when a video ends">
        <input type="checkbox" class="rounded border-gray-500 bg-gray-900 text-primary-600 checked:bg-primary-600"
          data-testid="player-autoplay-next" :checked="autoplayNext" @change="onAutoplayNextChange">
        Autoplay next
      </label>
      <button
        type="button"
        data-testid="start-from-beginning"
        class="ml-auto inline-flex items-center gap-1 px-2 min-h-9 rounded-md border border-gray-600 hover:border-gray-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 text-xs"
        title="Restart this video from the beginning"
        @click="$emit('start-from-beginning')"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
        </svg>
        <span class="hidden sm:inline">Start from beginning</span><span class="sm:hidden">Restart</span>
      </button>
      <button type="button" class="hidden lg:inline-flex gap-1.5 items-center min-h-9 px-2.5 rounded-md border border-gray-600 text-xs hover:bg-gray-700"
        :aria-pressed="wide" aria-label="Wide player" @click="$emit('toggle-wide')">
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path v-if="wide" d="M16 5v14" />
        </svg>
        {{ wide ? 'Show sidebar' : 'Wide player' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import {
  ALLOWED_RATES,
  getAutoplayNext,
  setAutoplayNext,
  getCcDefault,
  setCcDefault,
  getSubtitleTrackPreference,
  setSubtitleTrackPreference,
  getPlaybackRate,
  setPlaybackRate,
} from '../../utils/playerPreferences.js';
import { playerShortcut } from '../../utils/playerShortcuts.js';
import PlayerControls from './PlayerControls.vue';
import {
  applyTextTrackSelection,
  chooseTextTrack,
  listTextTrackOptions,
} from '../../utils/textTracks.js';

const props = defineProps({
  wide: Boolean,
  src: { type: String, default: '' },
  autoplay: { type: Boolean, default: false },
  currentTime: { type: Number, default: 0 },
  subtitleSrc: { type: String, default: '' },
  subtitleLanguage: { type: String, default: 'en' },
  subtitleLabel: { type: String, default: '' },
  placeholderText: { type: String, default: 'Select a video to start' },
});

const emit = defineEmits(['timeupdate', 'ended', 'pause', 'seeked', 'loadedmetadata', 'start-from-beginning', 'toggle-wide', 'next']);

const player = ref(null);
const subtitleTrack = ref(null);
const playbackRate = ref(1);
const subtitlesEnabled = ref(false);
const trackOptions = ref([]);
const selectedTrackId = ref('');
// Buffering / error / PiP state. All client-side; survives only as long as
// the player is mounted. The buffering flag turns off on `playing`/`canplay`
// (the standard recovery signals) and the error flag turns off on a
// successful retry (loadstart→canplay), so a transient stall doesn't keep
// chrome stuck visible.
const isBuffering = ref(false);
const errorState = ref(null);
const isPipActive = ref(false);
const pipSupported = ref(false);
const stage = ref(null);
const isFullscreen = ref(false);
// Mirrors of the media element, updated from its events.
const paused = ref(true);
const position = ref(0);
const duration = ref(0);
const buffered = ref(0);
const muted = ref(false);
const volume = ref(1);
const SKIP_SECONDS = 10;

// Controls fade out during active playback and always stay up otherwise.
const controlsActive = ref(true);
const controlsShown = computed(() => controlsActive.value || paused.value || !!errorState.value);
const CONTROLS_IDLE_MS = 2500;
let controlsHideTimer = null;
let lastPointerType = 'mouse';
let controlsShownAtPointerDown = true;

// End-of-lesson prompt: { title, secondsLeft }, with secondsLeft null when
// autoplay is off and the learner has to choose.
const NEXT_DELAY_SECONDS = 5;
const nextPrompt = ref(null);
const nextPromptEl = ref(null);
const autoplayNext = ref(true);
let nextTimer = null;

// Track which textTracks list we've registered the addtrack listener on,
// so we attach exactly once and detach the same instance on unmount even
// if the underlying <video> remounts.
let attachedTextTracks = null;
let applyingTrackModes = false;

function attachTrackListener(videoEl) {
  if (!videoEl || !videoEl.textTracks) return;
  if (attachedTextTracks === videoEl.textTracks) return;
  // Detach any previous binding before re-attaching to a new <video>.
  if (attachedTextTracks && typeof attachedTextTracks.removeEventListener === 'function') {
    try {
      attachedTextTracks.removeEventListener('addtrack', onTrackListChanged);
      attachedTextTracks.removeEventListener('removetrack', onTrackListChanged);
      attachedTextTracks.removeEventListener('change', onTrackListChanged);
    } catch {}
  }
  if (typeof videoEl.textTracks.addEventListener === 'function') {
    videoEl.textTracks.addEventListener('addtrack', onTrackListChanged);
    videoEl.textTracks.addEventListener('removetrack', onTrackListChanged);
    videoEl.textTracks.addEventListener('change', onTrackListChanged);
    attachedTextTracks = videoEl.textTracks;
  }
}

function detachTrackListener() {
  if (attachedTextTracks && typeof attachedTextTracks.removeEventListener === 'function') {
    try {
      attachedTextTracks.removeEventListener('addtrack', onTrackListChanged);
      attachedTextTracks.removeEventListener('removetrack', onTrackListChanged);
      attachedTextTracks.removeEventListener('change', onTrackListChanged);
    } catch {}
  }
  attachedTextTracks = null;
}

function applySeek() {
  if (!player.value) return;
  const t = Number(props.currentTime);
  if (!Number.isFinite(t)) return;
  if (Math.abs(player.value.currentTime - t) > 0.25) {
    try { player.value.currentTime = t; } catch {}
  }
}

watch(() => props.src, (newSrc, oldSrc) => {
  if (newSrc === oldSrc || !player.value) return;
  // Reset surface state for the incoming src so the previous video's error
  // overlay or stale spinner doesn't bleed into the new lesson.
  errorState.value = null;
  isBuffering.value = false;
  trackOptions.value = [];
  selectedTrackId.value = '';
  cancelNext();
  position.value = 0;
  duration.value = 0;
  buffered.value = 0;
  player.value.pause();
  player.value.load();
}, { flush: 'post' });

// Attach the addtrack listener once the <video> element actually mounts.
// The element is gated by `v-if="src"`, so it appears only after the parent
// supplies a real src — onMounted of this component fires earlier than that
// on the course-detail page, so onMounted alone misses the binding.
watch(player, (newPlayer) => {
  if (newPlayer) {
    attachTrackListener(newPlayer);
    attachPipListeners(newPlayer);
    // Re-apply the selected subtitle in case tracks were already attached
    // synchronously (e.g. when src + subtitleSrc both render in the same tick).
    refreshTrackOptions();
    syncTime();
    syncVolume();
  } else {
    detachTrackListener();
    detachPipListeners();
    isPipActive.value = false;
  }
});

watch(() => props.currentTime, () => applySeek());

// The authored <track> registers asynchronously. Refresh after Vue has
// replaced the element so it can be preferred over a default embedded track.
watch(() => props.subtitleSrc, async () => {
  await nextTick();
  refreshTrackOptions();
});

function onLoadedMetadata(event) {
  applySeek();
  syncTime();
  if (player.value) {
    player.value.playbackRate = playbackRate.value;
  }
  refreshTrackOptions();
  if (props.autoplay && player.value) {
    play();
  }
  emit('loadedmetadata', event);
}

// HTMLMediaElement event handlers driving the buffering / error overlays.
function onWaiting() {
  if (!errorState.value) isBuffering.value = true;
}
function onPlaying() {
  isBuffering.value = false;
  errorState.value = null;
  showControls();
}
function onCanPlay() {
  isBuffering.value = false;
  // canplay after a retry → the asset recovered, drop the error overlay so
  // the controls become reachable again.
  if (errorState.value) errorState.value = null;
}
function onLoadStart() {
  // A fresh load() (initial src or retry) — clear the previous error so
  // the user isn't told the new attempt has already failed.
  errorState.value = null;
}
function onError() {
  isBuffering.value = false;
  errorState.value = 'load-failed';
}
function retryLoad() {
  if (!player.value) return;
  errorState.value = null;
  // load() re-fires loadstart → metadata → canplay against the same src,
  // which is enough to recover from a transient network blip. For a truly
  // missing file the error event fires again and the overlay reappears.
  try { player.value.load(); } catch {}
}

function clearControlsHideTimer() {
  clearTimeout(controlsHideTimer);
  controlsHideTimer = null;
}

function showControls() {
  controlsActive.value = true;
  clearControlsHideTimer();
  controlsHideTimer = setTimeout(hideControls, CONTROLS_IDLE_MS);
}

function hideControls() {
  // A mouse resting on the bar is about to use it. Touch leaves :hover
  // stuck after a tap, so it can't be trusted there.
  if (lastPointerType === 'mouse' && stage.value?.querySelector('[data-testid=player-controls]:hover')) {
    showControls();
    return;
  }
  clearControlsHideTimer();
  controlsActive.value = false;
}

function onPointerDown(event) {
  lastPointerType = event.pointerType || 'mouse';
  controlsShownAtPointerDown = controlsShown.value;
  showControls();
}

function onPointerLeave(event) {
  // Lifting a finger also fires pointerleave; let the idle timer handle it.
  if (event.pointerType === 'mouse') {
    clearControlsHideTimer();
    controlsActive.value = false;
  }
}

function syncTime() {
  if (!player.value) return;
  position.value = player.value.currentTime || 0;
  duration.value = Number.isFinite(player.value.duration) ? player.value.duration : 0;
  syncBuffered();
}

function syncBuffered() {
  const video = player.value;
  if (!video) return;
  let end = 0;
  for (let i = 0; i < video.buffered.length; i += 1) {
    if (video.buffered.start(i) <= video.currentTime + 0.5) end = video.buffered.end(i);
  }
  buffered.value = end;
}

function syncVolume() {
  if (!player.value) return;
  muted.value = player.value.muted || player.value.volume === 0;
  volume.value = player.value.volume;
}

function onTimeUpdate(event) {
  syncTime();
  emit('timeupdate', event);
}

function onSeeking() {
  // Rewinding from the end means the learner isn't done with this lesson.
  cancelNext();
  syncTime();
}

function onPlay() {
  paused.value = false;
  cancelNext();
  showControls();
}

function onPause(event) {
  paused.value = true;
  emit('pause', event);
}

function onEnded(event) {
  paused.value = true;
  emit('ended', event);
}

function play() {
  // A second selection or a pause can legitimately interrupt play().
  player.value?.play()?.catch(error => {
    if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') onError();
  });
}

function togglePlayback() {
  if (!player.value) return;
  if (player.value.paused || player.value.ended) play();
  else player.value.pause();
}

function onVideoClick() {
  if (lastPointerType === 'mouse') {
    togglePlayback();
  } else if (controlsShownAtPointerDown) {
    // On touch a tap reveals or dismisses the controls instead of pausing.
    clearControlsHideTimer();
    controlsActive.value = false;
  }
}

function seekTo(time) {
  if (!player.value || !duration.value) return;
  player.value.currentTime = Math.min(duration.value, Math.max(0, time));
  position.value = player.value.currentTime;
}

function skip(delta) {
  if (player.value) seekTo(player.value.currentTime + delta);
}

function toggleMute() {
  if (!player.value) return;
  if (muted.value) {
    player.value.muted = false;
    if (player.value.volume === 0) player.value.volume = 1;
  } else {
    player.value.muted = true;
  }
}

function setVolume(value) {
  if (!player.value) return;
  player.value.volume = value;
  player.value.muted = value === 0;
}

function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function onFullscreenChange() {
  isFullscreen.value = !!stage.value && fullscreenElement() === stage.value;
}

async function toggleFullscreen() {
  try {
    if (fullscreenElement()) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    const el = stage.value;
    const request = el?.requestFullscreen || el?.webkitRequestFullscreen;
    if (request) await request.call(el);
    // iPhone Safari can only make the <video> itself fullscreen.
    else player.value?.webkitEnterFullscreen?.();
  } catch (err) {
    console.warn('[player] Fullscreen toggle failed:', err?.message || err);
  }
}

function onKeydown(event) {
  if (!player.value || document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return;
  const action = playerShortcut(event);
  if (!action) {
    if (stage.value?.contains(event.target)) showControls();
    return;
  }
  event.preventDefault();
  showControls();
  if (action === 'toggle-play') togglePlayback();
  else if (action === 'skip-back') skip(-SKIP_SECONDS);
  else if (action === 'skip-forward') skip(SKIP_SECONDS);
  else if (action === 'toggle-fullscreen') toggleFullscreen();
  else if (action === 'toggle-mute') toggleMute();
  else if (action === 'toggle-captions') toggleCaptions();
  else setRate(ALLOWED_RATES[ALLOWED_RATES.indexOf(playbackRate.value) + (action === 'faster' ? 1 : -1)]);
}

// Called by the parent once it has accepted the `ended` event, so a stale
// event from a superseded video never opens the prompt.
async function offerNext(title) {
  cancelNext();
  const focusInside = stage.value?.contains(document.activeElement);
  nextPrompt.value = { title, secondsLeft: autoplayNext.value ? NEXT_DELAY_SECONDS : null };
  if (autoplayNext.value) startNextCountdown();
  await nextTick();
  if (focusInside) nextPromptEl.value?.querySelector('[data-testid=player-next-play]')?.focus();
}

function startNextCountdown() {
  // Use a deadline: background tabs throttle intervals.
  const deadline = Date.now() + NEXT_DELAY_SECONDS * 1000;
  nextTimer = setInterval(() => {
    const secondsLeft = Math.ceil((deadline - Date.now()) / 1000);
    if (secondsLeft <= 0) playNext();
    else nextPrompt.value.secondsLeft = secondsLeft;
  }, 250);
}

function cancelNext() {
  clearInterval(nextTimer);
  nextTimer = null;
  nextPrompt.value = null;
}

function playNext() {
  cancelNext();
  emit('next');
}

function onAutoplayNextChange(event) {
  autoplayNext.value = event.target.checked;
  setAutoplayNext(autoplayNext.value);
  if (!nextPrompt.value) return;
  clearInterval(nextTimer);
  nextPrompt.value.secondsLeft = autoplayNext.value ? NEXT_DELAY_SECONDS : null;
  if (autoplayNext.value) startNextCountdown();
}

// Picture-in-Picture wiring. The button is hidden entirely when the
// browser hasn't shipped the API; the events fire when the user enters PiP
// either via our button or the browser's native context menu.
function onEnterPip() { isPipActive.value = true; }
function onLeavePip() { isPipActive.value = false; }

// Like attachedTextTracks above: remember which element the listeners were
// attached to so we can detach from that exact element (player.value may
// already be nulled by the time we tear down) and never double-attach.
let attachedPipEl = null;

function attachPipListeners(videoEl) {
  if (!videoEl || attachedPipEl === videoEl) return;
  detachPipListeners();
  videoEl.addEventListener('enterpictureinpicture', onEnterPip);
  videoEl.addEventListener('leavepictureinpicture', onLeavePip);
  attachedPipEl = videoEl;
}
function detachPipListeners() {
  if (!attachedPipEl) return;
  try {
    attachedPipEl.removeEventListener('enterpictureinpicture', onEnterPip);
    attachedPipEl.removeEventListener('leavepictureinpicture', onLeavePip);
  } catch {}
  attachedPipEl = null;
}

async function togglePip() {
  if (!player.value) return;
  try {
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else if (typeof player.value.requestPictureInPicture === 'function') {
      await player.value.requestPictureInPicture();
    }
  } catch (err) {
    // User-cancelled or PiP-blocked-by-policy — silent is the right move
    // here; the alternative is a browser-level error dialog the user
    // already sees.
    console.warn('[player] PiP toggle failed:', err?.message || err);
  }
}

function authoredTrackIndex(tracks) {
  const authored = subtitleTrack.value?.track;
  if (!authored || !tracks) return -1;
  for (let index = 0; index < tracks.length; index += 1) {
    if (tracks[index] === authored) return index;
  }
  return -1;
}

function applySelectedTrack() {
  if (!player.value) return;
  const tracks = player.value.textTracks;
  if (!tracks) return;
  applyingTrackModes = true;
  applyTextTrackSelection(tracks, selectedTrackId.value);
  queueMicrotask(() => { applyingTrackModes = false; });
  watchCues(Array.from(tracks).find(track => track.mode === 'showing') || null);
}

// Native controls push captions up out of their way; do the same for ours,
// but only for cues the author left on automatic placement. Chromium and
// Safari expose the caption container to CSS (and Chromium doesn't repaint
// when cue.line changes); Firefox has only cue.line.
const captionsRaised = ref(false);
const autoPlacedCues = new WeakSet();
let cueTrack = null;

function watchCues(track) {
  if (cueTrack !== track) {
    cueTrack?.removeEventListener('cuechange', placeCues);
    cueTrack = track;
    cueTrack?.addEventListener('cuechange', placeCues);
  }
  placeCues();
}

function placeCues() {
  const cues = Array.from(cueTrack?.activeCues || []);
  for (const cue of cues) if (cue.line === 'auto') autoPlacedCues.add(cue);
  if (!CSS.supports('-moz-appearance', 'none')) {
    captionsRaised.value = controlsShown.value && cues.every(cue => autoPlacedCues.has(cue));
    return;
  }
  const height = player.value?.clientHeight;
  const barHeight = stage.value?.querySelector('[data-testid=player-controls]')?.clientHeight || 0;
  if (!height) return;
  // A WebVTT line is a little over 6% of the video height.
  const barLines = Math.ceil(barHeight / (height * 0.06));
  for (const cue of cues) {
    if (!autoPlacedCues.has(cue)) continue;
    const line = controlsShown.value ? -(barLines + cue.text.split('\n').length - 1) : 'auto';
    if (cue.line !== line) cue.line = line;
  }
}
watch(controlsShown, placeCues);

function refreshTrackOptions() {
  if (!player.value?.textTracks) return;
  const tracks = player.value.textTracks;
  const authoredIndex = authoredTrackIndex(tracks);
  const options = listTextTrackOptions(
    tracks,
    typeof navigator !== 'undefined' ? navigator.language : 'en',
    authoredIndex,
  );
  trackOptions.value = options;
  if (!subtitlesEnabled.value) {
    selectedTrackId.value = '';
  } else {
    selectedTrackId.value = chooseTextTrack(
      options,
      getSubtitleTrackPreference(),
      authoredIndex,
    );
  }
  applySelectedTrack();
}

function onTrackListChanged() {
  if (!applyingTrackModes) refreshTrackOptions();
}

function selectSubtitleTrack(id) {
  const option = trackOptions.value.find(track => track.id === id);
  subtitlesEnabled.value = !!option;
  selectedTrackId.value = option?.id || '';
  setCcDefault(!!option);
  if (option) setSubtitleTrackPreference(option.preference);
  applySelectedTrack();
}

function toggleCaptions() {
  if (!trackOptions.value.length) return;
  selectSubtitleTrack(selectedTrackId.value ? '' : chooseTextTrack(
    trackOptions.value,
    getSubtitleTrackPreference(),
    authoredTrackIndex(player.value.textTracks),
  ));
}

function setRate(value) {
  if (!ALLOWED_RATES.includes(value)) return;
  playbackRate.value = value;
  setPlaybackRate(value);
  if (player.value) player.value.playbackRate = value;
}

onMounted(() => {
  subtitlesEnabled.value = getCcDefault();
  playbackRate.value = getPlaybackRate();
  autoplayNext.value = getAutoplayNext();
  window.addEventListener('keydown', onKeydown);
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);
  // Feature-detect PiP up front. Hiding the button entirely on unsupported
  // browsers is friendlier than showing one that fails when clicked.
  pipSupported.value = typeof document !== 'undefined'
    && !!document.pictureInPictureEnabled
    && typeof HTMLVideoElement !== 'undefined'
    && typeof HTMLVideoElement.prototype.requestPictureInPicture === 'function';
  // The addtrack listener is wired in the player ref watcher above so it
  // attaches reliably when the <video> element mounts (which can be after
  // this hook on the course-detail page where src starts empty).
  if (player.value) {
    player.value.playbackRate = playbackRate.value;
    refreshTrackOptions();
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
  clearControlsHideTimer();
  cancelNext();
  cueTrack?.removeEventListener('cuechange', placeCues);
  detachTrackListener();
  detachPipListeners();
});

defineExpose({
  play,
  offerNext,
  pause() { if (player.value) player.value.pause(); },
  getCurrentTime() { return player.value ? player.value.currentTime : 0; },
  getDuration() { return player.value ? player.value.duration : 0; },
  setCurrentTime(time) { if (player.value) player.value.currentTime = time; },
  // Used by the parent to reject stale loadedmetadata events: if a second
  // playVideo lands before the first src finished loading, the now-superseded
  // metadata event would otherwise clear the transition gate against the
  // wrong duration. The parent compares this against the src it asked for.
  getCurrentSrc() { return player.value ? player.value.currentSrc : ''; },
});
</script>

<style scoped>
.captions-raised::-webkit-media-text-track-container { transform: translateY(-4rem); }
</style>
