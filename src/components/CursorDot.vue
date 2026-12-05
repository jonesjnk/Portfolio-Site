<script setup lang="ts">
import { useEventListener, useRafFn } from '@vueuse/core';
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Spring, type SpringConfig } from '@/lib/spring';

const INTERACTIVE_SELECTOR = 'a[href], button:not(:disabled)';
const NATIVE_SELECTOR = 'iframe, input, textarea';
const HOVER_SCALE = 2.4;
const MAX_FRAME_SECONDS = 0.05;

const follow: SpringConfig = { stiffness: 420, damping: 36, mass: 0.5 };

const x = new Spring(follow);
const y = new Spring(follow);
const scale = new Spring({ stiffness: 300, damping: 24, mass: 1 }, 1);
const springs = [x, y, scale];

const route = useRoute();
const dot = useTemplateRef('dot');
const isVisible = ref(false);

let pointerX = 0;
let pointerY = 0;

const render = () => {
  dot.value!.style.transform = `translate(${x.value}px, ${y.value}px) scale(${scale.value})`;
};

const { pause, resume } = useRafFn(
  ({ delta }) => {
    const seconds = Math.min(delta / 1000, MAX_FRAME_SECONDS);
    for (const spring of springs) spring.step(seconds);
    render();
    if (springs.every((spring) => spring.isResting)) pause();
  },
  { immediate: false },
);

const matches = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

const hide = () => {
  isVisible.value = false;
  pause();
};

const track = (target: EventTarget | null) => {
  if (matches(target, NATIVE_SELECTOR)) return hide();

  scale.target = matches(target, INTERACTIVE_SELECTOR) ? HOVER_SCALE : 1;

  if (isVisible.value) {
    x.target = pointerX;
    y.target = pointerY;
    resume();
    return;
  }

  x.snap(pointerX);
  y.snap(pointerY);
  scale.snap();
  render();
  isVisible.value = true;
};

const retrack = () => {
  if (isVisible.value) track(document.elementFromPoint(pointerX, pointerY));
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
  if (relatedTarget === null || matches(relatedTarget, NATIVE_SELECTOR)) hide();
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
  <div ref="dot" class="cursor-dot" :class="{ visible: isVisible }" aria-hidden="true"></div>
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
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.cursor-dot.visible {
  opacity: 1;
}
</style>
