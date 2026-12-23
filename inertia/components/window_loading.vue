<script setup lang="ts">
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'

/**
 * What a window shows while its data loads ("provideWindowData"), or when
 * it could not be loaded without network.
 */
const props = defineProps<{ failed: boolean }>()
const emit = defineEmits<{ retry: [] }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col items-start gap-3 text-sm text-muted-foreground" aria-live="polite">
    <template v-if="props.failed">
      <p>{{ t('app.offline.title') }}</p>
      <Button type="button" variant="secondary" @click="emit('retry')">
        {{ t('app.offline.retry') }}
      </Button>
    </template>
    <p v-else>{{ t('routine.agenda.loading') }}</p>
  </div>
</template>
