<script setup lang="ts">
import { computed } from 'vue'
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
 * opens it, if any.
 */
const props = defineProps<{ title: string; description?: string }>()
const open = defineModel<boolean>('open', { default: false })

const isMobile = useIsMobile()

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
    <DrawerContent class="max-h-[92dvh]" v-bind="describedBy">
      <DrawerHeader class="text-left">
        <DrawerTitle>{{ props.title }}</DrawerTitle>
        <DrawerDescription v-if="props.description">{{ props.description }}</DrawerDescription>
      </DrawerHeader>
      <div class="flex min-h-0 flex-1 flex-col px-4 pb-4">
        <slot />
      </div>
    </DrawerContent>
  </Drawer>
  <Dialog v-else v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" />
    </DialogTrigger>
    <DialogContent class="flex max-h-[90dvh] flex-col sm:max-w-lg" v-bind="describedBy">
      <DialogHeader>
        <DialogTitle>{{ props.title }}</DialogTitle>
        <DialogDescription v-if="props.description">{{ props.description }}</DialogDescription>
      </DialogHeader>
      <slot />
    </DialogContent>
  </Dialog>
</template>
