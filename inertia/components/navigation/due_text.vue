<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'

/**
 * What a number due means to a screen reader, after the label of the entry
 * that carries it: the number shown is hidden from it.
 */
const props = defineProps<{ due: number | null }>()

const { t } = useI18n()
</script>

<template>
  <span v-if="props.due" class="sr-only">, {{ t('navigation.due', { count: props.due }) }}</span>
</template>
