<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useIsMobile } from '~/composables/use_is_mobile'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '~/components/ui/drawer'

/**
 * A short form over the page (docs/ui.md): a window on desktop, a panel
 * from the bottom of the screen on mobile. "trigger" is the button that
 * opens it, if any, "picture" goes beside the title. The content scrolls under the title; its buttons go
 * in a DialogFooter, at the end of the form, which stays in view.
 */
const props = defineProps<{ title: string; description?: string }>()
const open = defineModel<boolean>('open', { default: false })

const isMobile = useIsMobile()

/**
 * What had focus when the window opened gets it back when it closes: a
 * Drawer only knows its own trigger. From a menu, whose item is gone by
 * then, it is the button of the menu, that labels it.
 */
const opener = shallowRef<HTMLElement | null>(null)
watch(open, (isOpen) => {
  if (!isOpen) return
  const active = document.activeElement
  const menu = active?.closest('[role="menu"]')
  const element = menu
    ? document.getElementById(menu.getAttribute('aria-labelledby') ?? '')
    : active
  opener.value = element instanceof HTMLElement && element !== document.body ? element : null
})

/**
 * Unless something else took focus meanwhile.
 */
function returnFocus(event: Event) {
  const active = document.activeElement
  const moved = active !== document.body && !(event.target as HTMLElement).contains(active)
  if (moved || !opener.value?.isConnected) return
  event.preventDefault()
  opener.value.focus()
}

/**
 * The scroll padding keeps a focused field, or its error, above the footer.
 */
const BODY =
  'min-h-0 flex-1 scroll-pb-24 overflow-y-auto overscroll-contain px-4 pt-1 not-has-data-[slot=dialog-footer]:pb-[calc(1rem+env(safe-area-inset-bottom))]'

/**
 * A refused form shows its messages below the fields, maybe out of view or
 * behind the footer: the first one is scrolled into view once rendered, with its field.
 */
const body = useTemplateRef<HTMLElement>('body')

function showFirstError() {
  requestAnimationFrame(() => {
    const messages = body.value?.querySelectorAll('[data-slot="field-error"]') ?? []
    const first = [...messages].find((message) => message.textContent.trim())
    first?.closest('[data-slot="field"]')?.scrollIntoView({ block: 'nearest' })
    first?.scrollIntoView({ block: 'nearest' })
  })
}

let stopListening: (() => void) | undefined
onMounted(() => {
  stopListening = router.on('error', showFirstError)
})
onBeforeUnmount(() => stopListening?.())

/**
 * Without description, nothing describes the content.
 */
const describedBy = computed(() => (props.description ? {} : { 'aria-describedby': undefined }))
</script>

<template>
  <Drawer v-if="isMobile" v-model:open="open">
    <DrawerTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" />
    </DrawerTrigger>
    <DrawerContent v-bind="describedBy" @close-auto-focus="returnFocus">
      <DrawerHeader class="flex-row items-center gap-3">
        <slot name="picture" />
        <div class="flex min-w-0 flex-col gap-1.5">
          <DrawerTitle>{{ props.title }}</DrawerTitle>
          <DrawerDescription v-if="props.description">{{ props.description }}</DrawerDescription>
        </div>
      </DrawerHeader>
      <div ref="body" :class="BODY">
        <slot />
      </div>
    </DrawerContent>
  </Drawer>
  <Dialog v-else v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" />
    </DialogTrigger>
    <DialogContent v-bind="describedBy" @close-auto-focus="returnFocus">
      <DialogHeader class="flex-row items-center gap-3">
        <slot name="picture" />
        <div class="flex min-w-0 flex-col gap-1.5">
          <DialogTitle>{{ props.title }}</DialogTitle>
          <DialogDescription v-if="props.description">{{ props.description }}</DialogDescription>
        </div>
      </DialogHeader>
      <div ref="body" :class="BODY">
        <slot />
      </div>
    </DialogContent>
  </Dialog>
</template>
