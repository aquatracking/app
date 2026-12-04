<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import CopyField from '~/components/devices/copy_field.vue'
import { homeAssistantYaml, type GuideParameter } from '~/components/devices/home_assistant_yaml'

/**
 * The Home Assistant guide (docs/features/12-sensors.md#guide-home-assistant),
 * for the owner, in three steps to copy: the token in secrets.yaml, the
 * "rest_command" in configuration.yaml, then an automation in the
 * interface. Filled with the URL of the instance and, once shown, the
 * token and name of the sensor; then the tracked parameters with their
 * code and unit.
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
    name: props.name ?? t('devices.guide.example_name'),
    parameters: props.parameters,
  })
)

const steps = computed(() => [
  { key: 'secrets', yaml: yaml.value.secrets, rows: 2 },
  { key: 'configuration', yaml: yaml.value.configuration, rows: 9 },
  { key: 'automation', yaml: yaml.value.automation, rows: 16 },
])
</script>

<template>
  <div class="flex flex-col gap-3 text-sm">
    <p class="text-muted-foreground">{{ t('devices.guide.intro') }}</p>
    <ol class="flex flex-col gap-4">
      <li v-for="step in steps" :key="step.key" class="flex flex-col gap-2">
        <h3 class="font-medium">{{ t(`devices.guide.steps.${step.key}.title`) }}</h3>
        <p class="text-muted-foreground">{{ t(`devices.guide.steps.${step.key}.description`) }}</p>
        <CopyField
          :value="step.yaml"
          :label="t(`devices.guide.steps.${step.key}.title`)"
          :rows="step.rows"
          multiline
        />
      </li>
    </ol>
    <p class="text-muted-foreground">{{ t('devices.guide.triggers') }}</p>
    <p class="text-muted-foreground">{{ t('devices.guide.reporting') }}</p>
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
