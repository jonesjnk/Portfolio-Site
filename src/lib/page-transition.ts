import { START_LOCATION, type RouterScrollBehavior } from 'vue-router';

import { jumpTo, lenis } from '@/lib/lenis';

let leaving: Promise<void> | undefined;
let finishLeaving: (() => void) | undefined;

export const onBeforeLeave = () => {
  leaving ??= new Promise((resolve) => {
    finishLeaving = resolve;
  });
};

export const onAfterLeave = () => {
  finishLeaving?.();
  leaving = finishLeaving = undefined;
};

export const scrollBehavior: RouterScrollBehavior = async (to, from, savedPosition) => {
  const top = savedPosition?.top ?? 0;

  if (to.path === from.path && from !== START_LOCATION) {
    lenis.scrollTo(top);
    return;
  }

  await leaving;
  jumpTo(top);
};
