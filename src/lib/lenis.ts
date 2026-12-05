import Lenis from 'lenis';

import 'lenis/dist/lenis.css';

export const lenis = new Lenis({
  lerp: 0.125,
  autoRaf: true,
  allowNestedScroll: true,
  respectReducedMotion: false,
});

export const jumpTo = (top: number) => {
  lenis.resize();
  lenis.scrollTo(top, { immediate: true, force: true });
};
