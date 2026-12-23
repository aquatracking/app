<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { Input } from '~/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '~/components/ui/input-group'

defineOptions({ inheritAttrs: false })

/**
 * Text field of a quantity, its unit at the right inside the field
 * (docs/ui.md). Takes the attributes of an input; `class` is the one of
 * the field. A quantity without unit is a plain field.
 */
const props = defineProps<{
  id: string
  unit?: string | null
  defaultValue?: string | number
  class?: HTMLAttributes['class']
}>()

const model = defineModel<string | number>()
</script>

<template>
  <InputGroup v-if="props.unit" :class="props.class">
    <InputGroupInput
      v-bind="$attrs"
      :id="props.id"
      v-model="model"
      :default-value="props.defaultValue"
      :aria-describedby="`${props.id}-unit`"
    />
    <InputGroupAddon align="inline-end">
      <InputGroupText :id="`${props.id}-unit`" class="whitespace-nowrap">{{
        props.unit
      }}</InputGroupText>
    </InputGroupAddon>
  </InputGroup>
  <Input
    v-else
    v-bind="$attrs"
    :id="props.id"
    v-model="model"
    :default-value="props.defaultValue"
    :class="props.class"
  />
</template>
