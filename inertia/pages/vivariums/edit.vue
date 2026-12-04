<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import PageHeader from '~/components/page_header.vue'
import SettingsSection from '~/components/settings_section.vue'
import { Separator } from '~/components/ui/separator'
import VivariumForm from '~/components/vivariums/vivarium_form.vue'
import VivariumImageForm from '~/components/vivariums/vivarium_image_form.vue'
import ArchiveVivariumDialog from '~/components/vivariums/archive_vivarium_dialog.vue'

defineOptions({ layout: AppLayout })

/**
 * Settings of a vivarium, for its owner (docs/features/04-vivariums.md):
 * its information, its photo, then archiving in the danger zone.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  today: string
  kinds: Data.VivariumKind[]
  waterTypes: NonNullable<Data.Vivarium['waterType']>[]
  climates: NonNullable<Data.Vivarium['climate']>[]
}>()

const { t } = useI18n()
</script>

<template>
  <Head :title="`${t('navigation.sections.settings')} · ${props.vivarium.name}`" />
  <PageHeader
    :title="t('navigation.sections.settings')"
    :description="t('vivariums.settings.description')"
  />
  <div>
    <SettingsSection
      :title="t('vivariums.settings.information.title')"
      :description="t('vivariums.settings.information.description')"
    >
      <VivariumForm
        :vivarium="props.vivarium"
        :today="props.today"
        :kinds="props.kinds"
        :water-types="props.waterTypes"
        :climates="props.climates"
      />
    </SettingsSection>
    <Separator />
    <SettingsSection
      :title="t('vivariums.image.title')"
      :description="t('vivariums.settings.image.description')"
    >
      <VivariumImageForm :vivarium="props.vivarium" />
    </SettingsSection>
    <Separator />
    <SettingsSection :title="t('vivariums.settings.danger.title')" danger>
      <div
        class="flex flex-col gap-4 rounded-lg border border-destructive/30 p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex flex-col gap-1">
          <p class="font-medium">{{ t('vivariums.settings.danger.archive_title') }}</p>
          <p class="text-sm text-muted-foreground">
            {{ t('vivariums.settings.danger.archive_description') }}
          </p>
        </div>
        <ArchiveVivariumDialog :vivarium="props.vivarium" />
      </div>
    </SettingsSection>
  </div>
</template>
