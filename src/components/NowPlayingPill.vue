<script setup lang="ts">
import { useTimeout } from '@vueuse/core';
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue';

import { type Track, trackPosition, useNowPlaying } from '@/composables/useNowPlaying';

const MORPH_MS = 560;
const MORPH_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
const FADE_OUT_MS = 140;
const FADE_IN_MS = 260;
const LIVE_RADIUS = 18;
const PRELOAD_TIMEOUT_MS = 1500;
const TINT_SAMPLE_SIZE = 16;
const TINT_LIGHTNESS = 70;
const SPIN_STOP_MS = 600;
const REVEAL_TIMEOUT_MS = 1500;

const { track, isStale, isLoaded } = useNowPlaying();
const isRevealTimedOut = useTimeout(REVEAL_TIMEOUT_MS);

const pill = useTemplateRef('pill');
const link = useTemplateRef('link');
const cover = useTemplateRef('cover');
const shown = shallowRef<Track | null>(null);
const tint = ref<string | null>(null);
const isSwapped = ref(false);
const hasCoverError = ref(false);
const isStopped = ref(true);
const hasAppeared = ref(false);

let changeToken = 0;
let stopFrame = 0;

const isRevealed = computed(
  () => hasAppeared.value || isRevealTimedOut.value || (isLoaded.value && track.value === null),
);
const isFrozen = computed(() => isStale.value || !shown.value?.playing);
const pillStyle = computed(() => (tint.value ? { '--tint': tint.value } : {}));
const progressStyle = computed(
  () =>
    shown.value && {
      '--duration': `${shown.value.durationMs}ms`,
      '--delay': `${-trackPosition(shown.value)}ms`,
    },
);

function readTint(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = TINT_SAMPLE_SIZE;
  canvas.height = TINT_SAMPLE_SIZE;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, TINT_SAMPLE_SIZE, TINT_SAMPLE_SIZE);
  const { data } = ctx.getImageData(0, 0, TINT_SAMPLE_SIZE, TINT_SAMPLE_SIZE);

  let red = 0;
  let green = 0;
  let blue = 0;
  let total = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const weight = Math.max(r, g, b) - Math.min(r, g, b) + 1;

    red += r * weight;
    green += g * weight;
    blue += b * weight;
    total += weight;
  }

  const r = red / total / 255;
  const g = green / total / 255;
  const b = blue / total / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  if (delta === 0) return `hsl(0 0% ${TINT_LIGHTNESS}%)`;

  const saturation = delta / (1 - Math.abs(max + min - 1));
  const sector =
    max === r ? (g - b) / delta + 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const hue = (sector % 6) * 60;

  return `hsl(${Math.round(hue)} ${Math.round(saturation * 100)}% ${TINT_LIGHTNESS}%)`;
}

function preload(url: string | null) {
  if (!url) return Promise.resolve(null);

  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;

  return Promise.race([
    image
      .decode()
      .then(() => readTint(image))
      .catch(() => null),
    new Promise<null>((resolve) => {
      setTimeout(resolve, PRELOAD_TIMEOUT_MS, null);
    }),
  ]);
}

function show(next: Track | null, nextTint = tint.value) {
  shown.value = next;
  tint.value = nextTint;
}

async function morph(update: () => void) {
  isSwapped.value = true;

  const element = pill.value;

  if (!element) {
    update();
    return;
  }

  link.value?.style.removeProperty('width');

  const from = element.getBoundingClientRect();
  const fromRadius = shown.value === null ? from.height / 2 : LIVE_RADIUS;

  update();
  await nextTick();

  const to = element.getBoundingClientRect();
  const toRadius = shown.value === null ? to.height / 2 : LIVE_RADIUS;

  const content = link.value;
  if (content) content.style.width = `${content.getBoundingClientRect().width}px`;

  const animation = element.animate(
    [
      {
        width: `${from.width}px`,
        minWidth: `${from.width}px`,
        height: `${from.height}px`,
        borderRadius: `${fromRadius}px`,
      },
      {
        width: `${to.width}px`,
        minWidth: `${to.width}px`,
        height: `${to.height}px`,
        borderRadius: `${toRadius}px`,
      },
    ],
    { duration: MORPH_MS, easing: MORPH_EASING },
  );

  animation.addEventListener('finish', () => content?.style.removeProperty('width'), {
    once: true,
  });
}

async function switchTrack(next: Track) {
  const token = changeToken;
  const ready = preload(next.art);
  const fadeOut = link.value?.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: FADE_OUT_MS,
    easing: 'ease-in',
    fill: 'forwards',
  });

  const [, nextTint] = await Promise.all([fadeOut?.finished.catch(() => null), ready]);

  if (token !== changeToken) {
    fadeOut?.cancel();
    return;
  }

  await morph(() => show(next, nextTint));

  for (const animation of link.value?.getAnimations() ?? []) animation.cancel();
  link.value?.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: FADE_IN_MS,
    easing: 'ease-out',
  });
}

async function appear(next: Track) {
  const token = changeToken;
  const nextTint = await preload(next.art);

  if (token !== changeToken) return;

  if (isRevealed.value) {
    await morph(() => show(next, nextTint));
  } else {
    show(next, nextTint);
    hasAppeared.value = true;
  }
}

watch(
  track,
  (next) => {
    changeToken += 1;
    const current = shown.value;

    if (next === null) {
      if (current !== null) morph(() => show(null));
    } else if (current === null) {
      appear(next);
    } else if (current.url === next.url) {
      show(next);
    } else {
      switchTrack(next);
    }
  },
  { flush: 'sync' },
);

watch(
  () => shown.value?.art,
  () => {
    hasCoverError.value = false;
  },
);

watch(
  isFrozen,
  (frozen) => {
    cancelAnimationFrame(stopFrame);

    const spin = cover.value?.getAnimations()[0];
    if (spin) spin.playbackRate = 1;

    if (!frozen || !spin) {
      isStopped.value = frozen;
      return;
    }

    let start: number | undefined;
    const slow = (now: number) => {
      start ??= now;
      const progress = Math.min((now - start) / SPIN_STOP_MS, 1);
      spin.playbackRate = 1 - progress;

      if (progress < 1) {
        stopFrame = requestAnimationFrame(slow);
      } else {
        isStopped.value = true;
        spin.playbackRate = 1;
      }
    };

    stopFrame = requestAnimationFrame(slow);
  },
  { immediate: true },
);
</script>

<template>
  <div class="pill-slot">
    <div
      ref="pill"
      class="pill"
      :class="{
        live: shown,
        paused: shown && !shown.playing,
        swapped: isSwapped,
        revealed: isRevealed,
      }"
      :style="pillStyle"
    >
      <a
        v-if="shown"
        ref="link"
        class="pill-live"
        :href="shown.url"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="`${shown.playing ? 'Listening to' : 'Paused on'} ${shown.title} by ${shown.artist} on Spotify`"
      >
        <span v-if="shown.art && !hasCoverError" class="pill-art" :class="{ stopped: isStopped }">
          <img
            ref="cover"
            class="pill-cover"
            :src="shown.art"
            alt=""
            width="40"
            height="40"
            crossorigin="anonymous"
            decoding="sync"
            @error="hasCoverError = true"
          />
          <span class="pill-eq" aria-hidden="true">
            <svg class="pill-eq-bars" viewBox="-5 -9 10 18" width="10" height="18">
              <line
                v-for="x in [-4, 0, 4]"
                :key="x"
                class="pill-eq-bar"
                :x1="x"
                y1="-8"
                :x2="x"
                y2="8"
              />
            </svg>
          </span>
        </span>
        <span class="pill-text">
          <span class="pill-title">{{ shown.title }}</span>
          <span class="pill-artist">{{ shown.artist }}</span>
          <span
            :key="shown.id"
            class="pill-progress"
            :class="{ frozen: isFrozen }"
            :style="progressStyle"
            aria-hidden="true"
          >
            <span class="pill-bar">
              <span class="pill-fill"></span>
            </span>
            <span class="pill-thumb"></span>
          </span>
        </span>
      </a>
      <span v-else class="pill-idle">Student | Australia</span>
    </div>
  </div>
</template>

<style scoped>
.pill-slot {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  width: 100%;
  height: 58px;
  margin-bottom: -10px;
  pointer-events: none;
}

.pill {
  position: relative;
  overflow: hidden;
  max-width: min(calc(100vw - 40px), 384px);
  padding: 6px 14px;
  font-family: var(--font-satoshi);
  font-size: 12px;
  letter-spacing: 0.04em;
  color: #64a8ff;
  background: rgba(58, 123, 213, 0.28);
  border-radius: 999px;
  border: 1px solid rgba(58, 123, 213, 0.44);
  opacity: 0;
  pointer-events: auto;
  user-select: none;
  transition:
    opacity 0.3s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.pill.revealed {
  opacity: 1;
}

.pill.live {
  min-width: min(192px, calc(100vw - 40px));
  padding: 0;
  background: color-mix(in srgb, var(--tint) 30%, transparent);
  border-radius: 18px;
  border-color: color-mix(in srgb, var(--tint) 46%, transparent);
}

.pill:has(.pill-live:focus-visible) {
  outline: 2px solid var(--tint);
  outline-offset: 3px;
}

.pill-idle {
  display: block;
  white-space: nowrap;
}

.pill-live {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 8px 18px 8px 8px;
}

.pill-live:not(:has(.pill-art)) {
  padding-left: 18px;
}

.pill-live:focus-visible {
  outline: none;
}

.pill-art {
  position: relative;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  overflow: hidden;
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}

.pill-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: record-spin 8s linear infinite;
}

.stopped .pill-cover {
  animation-play-state: paused;
}

@property --level {
  syntax: '<number>';
  inherits: false;
  initial-value: 0.25;
}

@property --pause {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}

.pill-eq {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: radial-gradient(circle, rgba(0, 0, 0, 0.42), transparent 72%);
  transition:
    opacity 0.2s ease,
    background-color 0.4s ease,
    --pause 0.45s cubic-bezier(0.65, 0, 0.35, 1);
}

.pill-eq-bars {
  overflow: visible;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.4));
}

.pill-eq-bar {
  stroke: #f4f7fb;
  stroke-width: calc(2px + 2px * var(--pause));
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
  transform: scaleY(calc(var(--level) + (0.75 - var(--level)) * var(--pause)));
  animation: eq-side 1.15s ease-in-out -0.4s infinite alternate;
}

.pill-eq-bar:nth-child(2) {
  stroke-width: calc(2px - 2px * var(--pause));
  transform: scaleY(calc(var(--level) * (1 - var(--pause))));
  animation: eq-middle 0.95s ease-in-out -0.7s infinite alternate;
}

.pill-eq-bar:nth-child(3) {
  animation-duration: 1.4s;
  animation-delay: -0.2s;
}

.paused .pill-eq {
  --pause: 1;
  background-color: rgba(0, 0, 0, 0.32);
}

.pill:not(.paused) .stopped .pill-eq {
  opacity: 0;
}

.paused .pill-eq-bar,
.stopped .pill-eq-bar {
  animation-play-state: paused;
}

.pill-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.pill-title,
.pill-artist {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pill-title {
  font-size: 13px;
  font-weight: 700;
  line-height: 16px;
  letter-spacing: 0.02em;
  color: #cbd5e1;
}

.pill-artist {
  line-height: 15px;
  color: #94a3b8;
}

.pill-progress {
  position: relative;
  margin-top: 6px;
}

.pill-bar {
  display: block;
  height: 3px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 999px;
}

.pill-fill,
.pill-thumb {
  transform: translateX(-100%);
  animation: track-progress var(--duration) linear var(--delay) both;
}

.pill-fill {
  display: block;
  height: 100%;
  background: var(--tint);
  border-radius: inherit;
}

.pill-thumb {
  position: absolute;
  inset: 0;
}

.pill-thumb::after {
  content: '';
  position: absolute;
  top: 50%;
  right: 0;
  width: 7px;
  height: 7px;
  background: #f4f7fb;
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  transform: translate(50%, -50%);
}

.frozen .pill-fill,
.frozen .pill-thumb {
  animation-play-state: paused;
}

.swapped .pill-idle,
.swapped .pill-live {
  animation: swap-in 0.3s ease-out 0.14s both;
}

@keyframes track-progress {
  to {
    transform: translateX(0);
  }
}

@keyframes eq-side {
  0% {
    --level: 0.25;
  }

  35% {
    --level: 0.625;
  }

  65% {
    --level: 0.375;
  }

  100% {
    --level: 0.5625;
  }
}

@keyframes eq-middle {
  0% {
    --level: 0.6875;
  }

  35% {
    --level: 1;
  }

  65% {
    --level: 0.75;
  }

  100% {
    --level: 0.9375;
  }
}

@keyframes record-spin {
  to {
    transform: rotate(1turn);
  }
}

@keyframes swap-in {
  from {
    opacity: 0;
  }
}

@media (hover: hover) {
  .pill.live:hover {
    background: color-mix(in srgb, var(--tint) 38%, transparent);
    border-color: color-mix(in srgb, var(--tint) 62%, transparent);
  }
}

@media (width <= 720px) {
  .pill-slot {
    margin-bottom: 8px;
  }
}
</style>
