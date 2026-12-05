<script setup lang="ts">
import { ref } from 'vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'

/**
 * A text to copy (a token, a YAML block) with a "copy" button. The
 * clipboard needs a secure context (HTTPS, localhost): otherwise the
 * text is selected, ready to copy by hand.
 */
const props = defineProps<{ value: string; label: string; multiline?: boolean; rows?: number }>()

const { t } = useI18n()
const field = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
const copied = ref(false)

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
  <div :class="props.multiline ? 'flex flex-col gap-2' : 'flex gap-2'">
    <textarea
      v-if="props.multiline"
      ref="field"
      :value="props.value"
      :aria-label="props.label"
      readonly
      spellcheck="false"
      :rows="props.rows ?? 12"
      class="min-w-0 resize-y rounded-md border bg-muted/40 p-3 font-mono text-xs"
      @focus="($event.target as HTMLTextAreaElement).select()"
    />
    <input
      v-else
      ref="field"
      :value="props.value"
      :aria-label="props.label"
      readonly
      class="h-9 min-w-0 flex-1 rounded-md border bg-transparent px-3 font-mono text-sm"
      @focus="($event.target as HTMLInputElement).select()"
    />
    <Button
      type="button"
      :variant="props.multiline ? 'outline' : 'default'"
      :class="props.multiline ? 'self-end' : ''"
      @click="copy"
    >
      {{
        copied
          ? t('devices.token.copied')
          : props.multiline
            ? t('devices.guide.copy')
            : t('devices.token.copy')
      }}
    </Button>
  </div>
</template>
