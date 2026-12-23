<script setup lang="ts">
import { Button } from '~/components/ui/button'

/**
 * Action that adds something to the page: floating at the bottom of the
 * screen on mobile, above the bottom bar if any, an ordinary button of the header on desktop.
 */
</script>

<template>
  <Button
    data-floating
    class="fixed right-[calc(env(safe-area-inset-right)+1rem)] bottom-[calc(var(--bottom-inset,0px)+1rem)] z-40 h-12 rounded-full px-5 shadow-floating md:static md:h-11 md:rounded-lg md:px-4 md:shadow-none"
  >
    <slot />
  </Button>
</template>
