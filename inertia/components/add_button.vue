<script setup lang="ts">
import { computed } from 'vue'
import { Plus } from '@lucide/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useAddWindow } from '~/composables/use_add_window'
import { useOpenVivarium } from '~/composables/use_open_vivarium'

/**
 * "Add" in the header of the pages of a vivarium that show what it
 * creates (docs/ui.md, "Actions"). On mobile, it is in the bottom bar.
 */
const { t } = useI18n()
const vivarium = useOpenVivarium()
const { openAdd } = useAddWindow()

const shown = computed(() => vivarium.value && !vivarium.value.isArchived)
</script>

<template>
  <Button v-if="shown" class="max-md:hidden" aria-haspopup="dialog" data-add @click="openAdd()">
    <Plus />{{ t('log.add') }}
  </Button>
</template>
