<script setup lang="ts">
import { useEventListener, useRafFn } from '@vueuse/core';
import { onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Spring, type SpringConfig } from '@/lib/spring';

const INTERACTIVE_SELECTOR = 'a[href], button:not(:disabled)';
const TEXT_SELECTOR = 'input, textarea';
const EMBED_SELECTOR = 'iframe';
const HOVER_SCALE = 2.4;
const MAX_FRAME_SECONDS = 0.05;

const follow: SpringConfig = { stiffness: 420, damping: 36, mass: 0.5 };

const x = new Spring(follow);
const y = new Spring(follow);
const scale = new Spring({ stiffness: 300, damping: 24, mass: 1 });
const springs = [x, y, scale];

const route = useRoute();
const dot = useTemplateRef('dot');

let pointerX = 0;
let pointerY = 0;
let isInside = false;

const { pause, resume } = useRafFn(
  ({ delta }) => {
    const seconds = Math.min(delta / 1000, MAX_FRAME_SECONDS);
    for (const spring of springs) spring.step(seconds);
    dot.value!.style.transform = `translate(${x.value}px, ${y.value}px) scale(${scale.value})`;
    if (springs.every((spring) => spring.isResting)) pause();
  },
  { immediate: false },
);

const matches = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

const scaleFor = (target: EventTarget | null) => {
  if (matches(target, TEXT_SELECTOR)) return 0;
  if (matches(target, INTERACTIVE_SELECTOR)) return HOVER_SCALE;
  return 1;
};

const park = () => {
  isInside = false;
  scale.target = Math.min(scale.target, 1);
  resume();
};

const hide = () => {
  isInside = false;
  scale.target = 0;
  resume();
};

const track = (target: EventTarget | null) => {
  if (matches(target, EMBED_SELECTOR)) return park();

  isInside = true;

  if (scale.isResting && scale.value === 0) {
    x.snap(pointerX);
    y.snap(pointerY);
  } else {
    x.target = pointerX;
    y.target = pointerY;
  }

  scale.target = scaleFor(target);
  resume();
};

const retrack = () => {
  if (isInside) track(document.elementFromPoint(pointerX, pointerY));
};

useEventListener(
  window,
  'pointermove',
  (event: PointerEvent) => {
    if (event.pointerType === 'touch') return hide();
    pointerX = event.clientX;
    pointerY = event.clientY;
    track(event.target);
  },
  { passive: true },
);

useEventListener(document, 'pointerout', ({ relatedTarget }: PointerEvent) => {
  if (relatedTarget === null || matches(relatedTarget, EMBED_SELECTOR)) park();
});

useEventListener(window, 'scroll', retrack, { passive: true });

watch(() => route.fullPath, retrack, { flush: 'post' });

onMounted(() => {
  document.documentElement.dataset.cursor = 'dot';
});

onUnmounted(() => {
  delete document.documentElement.dataset.cursor;
});
</script>

<template>
  <div ref="dot" class="cursor-dot" aria-hidden="true"></div>
</template>

<style scoped>
.cursor-dot {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 10000;
  width: 8px;
  height: 8px;
  margin: -4px 0 0 -4px;
  border-radius: 50%;
  background: #ffffff;
  transform: scale(0);
  pointer-events: none;
}
</style>
