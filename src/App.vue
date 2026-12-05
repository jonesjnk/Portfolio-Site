<script setup lang="ts">
import { useMediaQuery, useTitle } from '@vueuse/core';
import { useRoute } from 'vue-router';

import AppFooter from '@/components/AppFooter.vue';
import CursorDot from '@/components/CursorDot.vue';
import NavBar from '@/components/NavBar.vue';

const route = useRoute();
const isFinePointer = useMediaQuery('(pointer: fine)');

useTitle(() => (route.meta.title ? `${route.meta.title} • Jones Jankovic` : 'Jones Jankovic'));
</script>

<template>
  <NavBar />
  <main>
    <RouterView />
  </main>
  <AppFooter />
  <CursorDot v-if="isFinePointer" />
</template>
