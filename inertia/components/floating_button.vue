<script setup lang="ts">
import { Button } from '~/components/ui/button'

/**
 * Action that adds something to the page: floating at the bottom of the
 * screen on mobile, an ordinary button of the header on desktop.
 */
</script>

<template>
  <Button
    data-floating
    class="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 h-12 rounded-full px-5 shadow-floating md:static md:h-11 md:rounded-lg md:px-4 md:shadow-none"
  >
    <slot />
  </Button>
</template>
