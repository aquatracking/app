<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import CopyField from '~/components/devices/copy_field.vue'
import { homeAssistantYaml, type GuideParameter } from '~/components/devices/home_assistant_yaml'

/**
 * The Home Assistant guide (docs/features/12-sensors.md#guide-home-assistant),
 * for the owner: the YAML to copy, with the URL of the instance and,
 * once shown, the token of the sensor, and the tracked parameters with
 * their code and unit.
 */
const props = defineProps<{
  url: string
  parameters: GuideParameter[]
  name?: string
  token?: string
}>()

const { t } = useI18n()
const { typeLabel } = useMeasures()

const yaml = computed(() =>
  homeAssistantYaml({
    url: props.url,
    token: props.token ?? t('devices.guide.token_placeholder'),
    name: props.name ?? t('devices.link'),
    parameters: props.parameters,
  })
)
</script>

<template>
  <div class="flex flex-col gap-3 text-sm">
    <p class="text-muted-foreground">{{ t('devices.guide.intro') }}</p>
    <CopyField :value="yaml" :label="t('devices.guide.title')" multiline />
    <p class="text-muted-foreground">{{ t('devices.guide.existing') }}</p>
    <p class="text-muted-foreground">{{ t('devices.guide.triggers') }}</p>
    <template v-if="props.parameters.length > 0">
      <p class="text-muted-foreground">{{ t('devices.guide.parameters') }}</p>
      <ul class="flex flex-wrap gap-2">
        <li
          v-for="parameter in props.parameters"
          :key="parameter.code"
          class="rounded-md border px-2 py-1"
        >
          {{ typeLabel(parameter) }} · <code>{{ parameter.code }}</code><template
            v-if="parameter.unit"
          >
            · {{ parameter.unit }}</template
          >
        </li>
      </ul>
    </template>
    <p v-else class="text-muted-foreground">{{ t('devices.guide.no_parameters') }}</p>
    <p class="text-muted-foreground">{{ t('devices.guide.result') }}</p>
  </div>
</template>
