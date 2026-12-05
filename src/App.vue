<script setup lang="ts">
import { useMediaQuery, useTitle } from '@vueuse/core';
import { useRoute } from 'vue-router';

import AppFooter from '@/components/AppFooter.vue';
import CursorDot from '@/components/CursorDot.vue';
import NavBar from '@/components/NavBar.vue';
import { onAfterLeave, onBeforeLeave } from '@/lib/page-transition';

const route = useRoute();
const isFinePointer = useMediaQuery('(pointer: fine)');

useTitle(() => (route.meta.title ? `${route.meta.title} • Jones Jankovic` : 'Jones Jankovic'));
</script>

<template>
  <NavBar />
  <main>
    <RouterView v-slot="{ Component }">
      <Transition
        name="page"
        mode="out-in"
        type="transition"
        @before-leave="onBeforeLeave"
        @after-leave="onAfterLeave"
      >
        <component :is="Component" :key="route.path" />
      </Transition>
    </RouterView>
  </main>
  <AppFooter />
  <CursorDot v-if="isFinePointer" />
</template>
