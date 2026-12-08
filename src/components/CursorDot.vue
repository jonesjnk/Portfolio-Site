<script setup lang="ts">
import { useEventListener, useRafFn } from '@vueuse/core';
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Spring, type SpringConfig } from '@/lib/spring';

const INTERACTIVE_SELECTOR = 'a[href], button:not(:disabled)';
const TEXT_SELECTOR = 'input, textarea';
const EMBED_SELECTOR = 'iframe';
const DOT_SIZE = 8;
const HOVER_SIZE = 20;
const PRESS_SCALE = 0.7;
const MAX_FRAME_SECONDS = 0.05;
const VIEW_BOX = `${-HOVER_SIZE / 2} ${-HOVER_SIZE / 2} ${HOVER_SIZE} ${HOVER_SIZE}`;

const follow: SpringConfig = { stiffness: 420, damping: 36, mass: 0.5 };

const x = new Spring(follow);
const y = new Spring(follow);
const size = new Spring({ stiffness: 400, damping: 40, mass: 1 });
const press = new Spring({ stiffness: 1600, damping: 80, mass: 1 }, 1);
const springs = [x, y, size, press];

const route = useRoute();
const dot = useTemplateRef('dot');
const circle = useTemplateRef('circle');

let pointerX = 0;
let pointerY = 0;
let isInside = false;

const { pause, resume } = useRafFn(
  ({ delta }) => {
    const seconds = Math.min(delta / 1000, MAX_FRAME_SECONDS);
    for (const spring of springs) spring.step(seconds);

    circle.value!.setAttribute('r', String((size.value * press.value) / 2));
    dot.value!.style.transform = `translate(${x.value}px, ${y.value}px)`;

    if (springs.every((spring) => spring.isResting)) pause();
  },
  { immediate: false },
);

const matches = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

const sizeFor = (target: EventTarget | null) => {
  if (matches(target, TEXT_SELECTOR)) return 0;
  if (matches(target, INTERACTIVE_SELECTOR)) return HOVER_SIZE;
  return DOT_SIZE;
};

const release = () => {
  press.target = 1;
  resume();
};

const park = () => {
  isInside = false;
  size.target = Math.min(size.target, DOT_SIZE);
  release();
};

const hide = () => {
  isInside = false;
  size.target = 0;
  release();
};

const track = (target: EventTarget | null) => {
  if (matches(target, EMBED_SELECTOR)) return park();

  isInside = true;

  if (size.isResting && size.value === 0) {
    x.snap(pointerX);
    y.snap(pointerY);
  } else {
    x.target = pointerX;
    y.target = pointerY;
  }

  size.target = sizeFor(target);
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

useEventListener(
  window,
  'pointerdown',
  (event: PointerEvent) => {
    if (event.pointerType === 'touch' || event.button !== 0 || !isInside) return;
    press.target = PRESS_SCALE;
    resume();
  },
  { passive: true },
);

useEventListener(window, ['pointerup', 'pointercancel', 'blur'], release, { passive: true });

useEventListener(document, 'pointerout', ({ relatedTarget }: PointerEvent) => {
  if (relatedTarget === null || matches(relatedTarget, EMBED_SELECTOR)) park();
});

useEventListener(window, 'scroll', retrack, { passive: true });

watch(() => route.fullPath, retrack, { flush: 'post' });

onMounted(() => {
  document.documentElement.dataset.cursor = 'dot';
});

onBeforeUnmount(() => {
  delete document.documentElement.dataset.cursor;
});
</script>

<template>
  <svg
    ref="dot"
    class="cursor-dot"
    :width="HOVER_SIZE"
    :height="HOVER_SIZE"
    :viewBox="VIEW_BOX"
    aria-hidden="true"
  >
    <circle ref="circle" r="0" />
  </svg>
</template>

<style scoped>
.cursor-dot {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 10000;
  translate: -50% -50%;
  fill: #ffffff;
  pointer-events: none;
  contain: strict;
}
</style>
