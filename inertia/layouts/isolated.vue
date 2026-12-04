<script setup lang="ts">
import { Fish } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'
import FlashNotification from '~/components/flash_notification.vue'

/**
 * Layout of the pages outside the navigation (docs/ui.md): sign-in,
 * sign-up, password reset, installation and OAuth consent. A narrow
 * column centered on the screen, under the name of the application.
 */
const { t } = useI18n()
</script>

<template>
  <!-- Default document title ("AquaTracking"), replaced by a page's own <Head> -->
  <Head title="" />
  <div class="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-4 sm:p-8">
    <div class="flex items-center gap-2 font-semibold">
      <span
        class="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"
      >
        <Fish class="size-4" />
      </span>
      {{ t('app.name') }}
    </div>
    <main class="w-full max-w-md">
      <slot />
    </main>
    <FlashNotification />
  </div>
</template>
