<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import type { TankShapes } from '~/composables/use_dimensions_sketch'
import VivariumForm from '~/components/vivariums/vivarium_form.vue'
import { Card, CardContent } from '~/components/ui/card'
import PageHeader from '~/components/page_header.vue'
import SettingsSection from '~/components/settings_section.vue'

defineOptions({ layout: AppLayout })

const props = defineProps<{
  today: string
  kinds: Data.VivariumKind[]
  waterTypes: NonNullable<Data.Vivarium['waterType']>[]
  climates: NonNullable<Data.Vivarium['climate']>[]
  tankShapes: TankShapes
}>()

const { t } = useI18n()
</script>

<template>
  <Head :title="t('vivariums.form.create_title')" />
  <PageHeader
    :title="t('vivariums.form.create_title')"
    :description="t('vivariums.settings.create_description')"
  />
  <SettingsSection
    :title="t('vivariums.settings.information.title')"
    :description="t('vivariums.form.kind_hint')"
  >
    <Card class="text-base">
      <CardContent>
        <VivariumForm
          :today="props.today"
          :kinds="props.kinds"
          :water-types="props.waterTypes"
          :climates="props.climates"
          :tank-shapes="props.tankShapes"
        />
      </CardContent>
    </Card>
  </SettingsSection>
</template>
