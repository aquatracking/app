<script setup lang="ts">
/**
 * Shows the flash `notification` of the Inertia middleware as a toast,
 * and a "no connection" toast when an Inertia visit gets no response
 * (docs/features/09-pwa.md): the page and the form input stay as they
 * were, so sending the form again is enough.
 */
import { onMounted, onUnmounted, watch } from 'vue'
import { toast } from 'vue-sonner'
import { router, usePage } from '@inertiajs/vue3'
import { Toaster } from '~/components/ui/sonner'
import { useI18n } from '~/composables/use_i18n'

const page = usePage()
const { t } = useI18n()

/**
 * Browser only: during SSR, vue-sonner would keep the toast in a
 * module-level store shared by every request.
 */
if (!import.meta.env.SSR) {
  watch(
    () => page.flash.notification,
    (notification) => {
      if (!notification) return
      if (notification.type === 'error') toast.error(notification.message)
      else toast.success(notification.message)
    },
    { immediate: true }
  )
}

let stopListening: (() => void) | undefined

onMounted(() => {
  stopListening = router.on('networkError', (event) => {
    // By name rather than instanceof: the class must come from the copy of
    // @inertiajs/core that @inertiajs/vue3 uses, which may not be ours.
    if (event.detail.error.name !== 'HttpNetworkError') return
    toast.error(t('app.offline.notification'))
    return false
  })
})

onUnmounted(() => stopListening?.())
</script>

<template>
  <!-- Above the bottom bar of a vivarium -->
  <Toaster
    position="bottom-center"
    :mobile-offset="{ bottom: 'calc(var(--bottom-inset, 0px) + 1rem)' }"
    theme="system"
  />
</template>
