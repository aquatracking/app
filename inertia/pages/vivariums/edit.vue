<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import type { TankShapes } from '~/composables/use_dimensions_sketch'
import SettingsHeader from '~/components/vivariums/settings_header.vue'
import SettingsSection from '~/components/settings_section.vue'
import { Card, CardContent } from '~/components/ui/card'
import { Separator } from '~/components/ui/separator'
import VivariumForm from '~/components/vivariums/vivarium_form.vue'
import VivariumCover from '~/components/vivariums/vivarium_cover.vue'
import ArchiveVivariumDialog from '~/components/vivariums/archive_vivarium_dialog.vue'

defineOptions({ layout: AppLayout })

/**
 * Settings of a vivarium, for its owner (docs/features/04-vivariums.md):
 * its information, its cover, then archiving.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  today: string
  kinds: Data.VivariumKind[]
  waterTypes: NonNullable<Data.Vivarium['waterType']>[]
  climates: NonNullable<Data.Vivarium['climate']>[]
  tankShapes: TankShapes
}>()

const { t } = useI18n()
</script>

<template>
  <Head :title="`${t('navigation.sections.settings')} · ${props.vivarium.name}`" />
  <SettingsHeader :vivarium="props.vivarium" />
  <div>
    <SettingsSection
      :title="t('vivariums.settings.information.title')"
      :description="t('vivariums.settings.information.description')"
    >
      <Card class="text-base">
        <CardContent>
          <VivariumForm
            :vivarium="props.vivarium"
            :today="props.today"
            :kinds="props.kinds"
            :water-types="props.waterTypes"
            :climates="props.climates"
            :tank-shapes="props.tankShapes"
          />
        </CardContent>
      </Card>
    </SettingsSection>
    <Separator />
    <SettingsSection
      :title="t('vivariums.image.title')"
      :description="t('vivariums.settings.image.description')"
    >
      <Card class="text-base">
        <CardContent>
          <VivariumCover :vivarium="props.vivarium" />
        </CardContent>
      </Card>
    </SettingsSection>
    <Separator />
    <SettingsSection
      :title="t('vivariums.settings.archive.title')"
      :description="t('vivariums.settings.archive.description')"
    >
      <Card class="text-base">
        <CardContent>
          <ArchiveVivariumDialog :vivarium="props.vivarium" />
        </CardContent>
      </Card>
    </SettingsSection>
  </div>
</template>
