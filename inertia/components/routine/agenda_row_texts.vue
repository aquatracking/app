<script setup lang="ts">
import { ref, useId, useTemplateRef } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useI18n } from '~/composables/use_i18n'

/**
 * The comment, then the instructions of a line of what is to do
 * (docs/features/19-interface-redesign.md, "Lignes"). "Clamped", each is
 * cut at two lines, and a button shows them whole, only when one of them
 * is really cut at this width: known once mounted.
 */
const props = defineProps<{
  comment: string | null
  instructions: string | null
  clamped?: boolean
}>()

const { t } = useI18n()
const id = useId()
const texts = useTemplateRef<HTMLElement>('texts')
const expanded = ref(false)
const cut = ref(false)

useResizeObserver(texts, () => {
  // Once whole, nothing overflows: the button stays, to fold them again
  if (!props.clamped || expanded.value) return
  cut.value = [...texts.value!.children].some((text) => text.scrollHeight > text.clientHeight)
})
</script>

<template>
  <div v-if="props.comment || props.instructions" class="text-sm text-muted-foreground">
    <div :id="id" ref="texts">
      <p
        v-if="props.comment"
        class="break-words whitespace-pre-line"
        :class="{ 'line-clamp-2': props.clamped && !expanded }"
        data-comment
      >
        {{ props.comment }}
      </p>
      <p
        v-if="props.instructions"
        class="break-words whitespace-pre-line"
        :class="{ 'line-clamp-2': props.clamped && !expanded }"
        data-instructions
      >
        {{ props.instructions }}
      </p>
    </div>
    <!-- 44 px to press, without making the line taller -->
    <button
      v-if="props.clamped && cut"
      type="button"
      class="relative cursor-pointer rounded-sm font-medium text-foreground underline underline-offset-4 outline-none after:absolute after:-inset-x-2 after:-inset-y-3 focus-visible:ring-3 focus-visible:ring-ring/50"
      :aria-expanded="expanded"
      :aria-controls="id"
      data-more
      @click="expanded = !expanded"
    >
      {{ t(expanded ? 'routine.row.less' : 'routine.row.more') }}
    </button>
  </div>
</template>
