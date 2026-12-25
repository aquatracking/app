<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Copy } from '@lucide/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'

/**
 * A text to copy (a token, a YAML block) with a "copy" button. The
 * clipboard needs a secure context (HTTPS, localhost): otherwise the
 * text is selected, ready to copy by hand. A block keeps its lines, which
 * scroll, with its button in the corner.
 */
const props = defineProps<{ value: string; label: string; multiline?: boolean }>()

const { t } = useI18n()
const field = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
const copied = ref(false)

/**
 * Every line, and one more for the horizontal scrollbar, which some
 * browsers draw over the last one.
 */
const rows = computed(() => props.value.trimEnd().split('\n').length + 1)

async function copy() {
  field.value?.select()
  try {
    await navigator.clipboard.writeText(props.value)
    copied.value = true
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <div
    v-if="props.multiline"
    class="flex items-start rounded-lg bg-muted has-[textarea:focus-visible]:ring-3 has-[textarea:focus-visible]:ring-ring/50"
  >
    <textarea
      ref="field"
      :value="props.value"
      :aria-label="props.label"
      readonly
      spellcheck="false"
      wrap="off"
      :rows="rows"
      class="min-w-0 flex-1 resize-none overflow-x-auto bg-transparent p-3 font-mono text-sm outline-none"
      @focus="($event.target as HTMLTextAreaElement).select()"
    />
    <Button
      type="button"
      variant="ghost"
      size="icon"
      :aria-label="
        copied ? t('devices.token.copied') : t('devices.guide.copy', { name: props.label })
      "
      @click="copy"
    >
      <Check v-if="copied" />
      <Copy v-else />
    </Button>
  </div>
  <div v-else class="flex gap-2">
    <input
      ref="field"
      :value="props.value"
      :aria-label="props.label"
      readonly
      class="h-11 min-w-0 flex-1 rounded-lg border border-input bg-field px-3 font-mono text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      @focus="($event.target as HTMLInputElement).select()"
    />
    <Button type="button" @click="copy">
      {{ copied ? t('devices.token.copied') : t('devices.token.copy') }}
    </Button>
  </div>
</template>
