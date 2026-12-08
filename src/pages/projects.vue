<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core';
import { nextTick, onBeforeUnmount, shallowRef, useTemplateRef } from 'vue';

import ArrowIcon from '@/components/ArrowIcon.vue';

definePage({ meta: { title: 'Projects' } });

type Motion = 'reset' | 'snap' | 'show' | 'shrink';

interface Glider {
  top: number;
  bottom: number;
  motion: Motion;
}

const BAR_INSET = 14;
const LEAVE_DELAY_MS = 60;
const SHRINK_MS = 180;

const MOTION_SCALE: Record<Motion, number> = { reset: 0, snap: 1, show: 1, shrink: 0 };

const projects = [
  {
    name: 'BetterSEQTA+',
    description:
      'Redesigning SEQTA with custom themes, live wallpapers, and quality-of-life upgrades.',
    repo: 'BetterSEQTA/BetterSEQTA-Plus',
  },
  {
    name: 'DesQTA',
    description: 'A port of the SEQTA website and BetterSEQTA+ interface to native desktop.',
    repo: 'BetterSEQTA/DesQTA',
  },
  {
    name: 'Portfolio Site',
    description: 'This very site — my home for projects, experiments, and games.',
    repo: 'jonesjnk/Portfolio-Site',
  },
  {
    name: 'Arduino Buzzer Music',
    description:
      'A collection of iconic melodies and soundtracks recreated using Arduino and a passive buzzer.',
    repo: 'jonesjnk/Arduino-Buzzer-Music',
  },
];

const owner = (repo: string) => repo.slice(0, repo.indexOf('/'));

const panel = useTemplateRef('panel');
const glider = shallowRef<Glider | null>(null);

let target: HTMLElement | null = null;
let isShown = false;
let hiddenAt = Number.NEGATIVE_INFINITY;
let leaveTimer: ReturnType<typeof setTimeout> | undefined;

function measure(row: HTMLElement, motion: Motion): Glider {
  const height = panel.value?.clientHeight ?? 0;
  const below = height - row.offsetTop - row.offsetHeight;
  const length = row.offsetHeight - BAR_INSET * 2;
  const inset = BAR_INSET + (length * (1 - MOTION_SCALE[motion])) / 2;

  return { top: row.offsetTop + inset, bottom: below + inset, motion };
}

async function glideTo(row: HTMLElement) {
  clearTimeout(leaveTimer);
  if (isShown && row === target) return;

  const isVisible = isShown || performance.now() - hiddenAt < SHRINK_MS;
  target = row;
  isShown = true;

  if (!isVisible) {
    glider.value = measure(row, 'reset');
    await nextTick();
    panel.value?.getBoundingClientRect();
    if (!isShown || target !== row) return;
  }

  glider.value = measure(row, 'show');
}

function release() {
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => {
    if (target === null) return;
    isShown = false;
    hiddenAt = performance.now();
    glider.value = measure(target, 'shrink');
  }, LEAVE_DELAY_MS);
}

function onPointerEnter(event: PointerEvent) {
  glideTo(event.currentTarget as HTMLElement);
}

function onFocus(event: FocusEvent) {
  const row = event.currentTarget as HTMLElement;
  if (row.matches(':focus-visible')) glideTo(row);
}

useResizeObserver(panel, () => {
  if (isShown && target !== null) glider.value = measure(target, 'snap');
});

onBeforeUnmount(() => clearTimeout(leaveTimer));
</script>

<template>
  <div class="content-wrap projects-page">
    <h1 class="page-title animate">Projects</h1>
    <p class="page-subtitle animate">A collection of projects I have made and contributed to.</p>

    <div ref="panel" class="project-panel animate">
      <span
        v-if="glider"
        class="project-glider"
        :class="glider.motion"
        :style="{ top: `${glider.top}px`, bottom: `${glider.bottom}px` }"
        aria-hidden="true"
      ></span>
      <a
        v-for="(project, index) in projects"
        :key="project.repo"
        class="project-row"
        :style="{ animationDelay: `${0.1 + index * 0.05}s` }"
        :href="`https://github.com/${project.repo}`"
        target="_blank"
        rel="noopener noreferrer"
        @pointerenter="onPointerEnter"
        @pointerleave="release"
        @focus="onFocus"
        @blur="release"
      >
        <span class="project-row-inner">
          <img
            class="project-logo"
            :src="`https://avatars.githubusercontent.com/${owner(project.repo)}?s=92`"
            alt=""
            width="46"
            height="46"
          />
          <span class="project-info">
            <span class="project-name">{{ project.name }}</span>
            <span class="project-desc">{{ project.description }}</span>
          </span>
          <ArrowIcon class="project-row-arrow" />
        </span>
      </a>
    </div>
  </div>
</template>

<style scoped>
.projects-page {
  width: min(92%, 840px);
  padding-bottom: 56px;
}

.project-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  margin-top: 16px;
  padding: 4px 32px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  box-shadow: 0 24px 50px rgba(4, 6, 16, 0.45);
  animation-delay: 0.1s;
}

.project-row {
  position: relative;
  display: flex;
  padding: 22px 4px;
  text-align: left;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  animation: pull-up 0.7s cubic-bezier(0.33, 1, 0.68, 1) both;
  user-select: none;
}

.project-row:last-child {
  border-bottom: none;
}

.project-row:focus-visible {
  border-radius: 12px;
}

.project-row-inner {
  display: flex;
  align-items: center;
  gap: 18px;
  flex: 1;
  min-width: 0;
  transition: transform 0.3s cubic-bezier(0.23, 1, 0.32, 1);
}

.project-row:is(:hover, :focus-visible) .project-row-inner {
  transform: translateX(16px);
}

.project-glider {
  --glide: 0.3s cubic-bezier(0.23, 1, 0.32, 1);

  position: absolute;
  left: 18px;
  width: 3px;
  background: #ffffff;
  border-radius: 2px;
  opacity: 0;
  pointer-events: none;
}

.project-glider:is(.snap, .show) {
  opacity: 1;
}

.project-glider.show {
  transition:
    top var(--glide),
    bottom var(--glide),
    opacity 0.15s ease;
}

.project-glider.shrink {
  transition:
    top var(--glide),
    bottom var(--glide),
    opacity 0.18s ease-out;
}

.project-logo {
  flex-shrink: 0;
  width: 46px;
  height: 46px;
  object-fit: cover;
  border-radius: 12px;
  transition: transform 0.4s cubic-bezier(0.23, 1, 0.32, 1);
}

.project-row:is(:hover, :focus-visible) .project-logo {
  transform: rotate(-8deg) scale(1.05);
}

.project-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.project-name {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.project-desc {
  color: #94a3b8;
  font-size: 15px;
  line-height: 1.5;
  transition: color 0.3s ease;
}

.project-row:is(:hover, :focus-visible) .project-desc {
  color: #cbd5e1;
}

.project-row-arrow {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin-right: 24px;
  color: #3a4f6a;
  opacity: 0;
  transform: translateX(-6px);
  transition:
    opacity 0.3s ease,
    transform 0.3s ease,
    color 0.3s ease;
}

.project-row:is(:hover, :focus-visible) .project-row-arrow {
  color: #87cefa;
  opacity: 1;
  transform: translateX(0);
}

@keyframes pull-up {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@media (width <= 720px) {
  .projects-page {
    width: min(95%, 840px);
    padding-bottom: 44px;
  }

  .project-panel {
    padding: 4px 18px;
  }

  .project-row {
    padding: 18px 2px;
  }

  .project-row-inner {
    gap: 14px;
  }

  .project-row:is(:hover, :focus-visible) .project-row-inner {
    transform: translateX(12px);
  }

  .project-glider {
    left: 8px;
  }

  .project-logo {
    width: 40px;
    height: 40px;
    border-radius: 10px;
  }
}

@media (width <= 480px) {
  .project-row-arrow {
    display: none;
  }
}
</style>
