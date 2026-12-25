<script setup lang="ts">
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'

const COLORS = [
  'background',
  'foreground',
  'card',
  'popover',
  'primary',
  'primary-foreground',
  'primary-hover',
  'secondary',
  'muted',
  'muted-foreground',
  'accent',
  'destructive',
  'destructive-foreground',
  'destructive-hover',
  'status-on-target',
  'status-watch',
  'status-alert',
  'border',
  'input',
  'field',
  'segment',
  'ring',
  'band',
  'tray',
  'tank-glass',
  'tank-lamp',
  'tank-light',
  'overlay',
  'sidebar',
]

const RADII = [
  { name: 'tag', class: 'rounded-tag' },
  { name: 'lg', class: 'rounded-lg' },
  { name: 'segments', class: 'rounded-segments' },
  { name: 'drawer', class: 'rounded-drawer' },
  { name: 'window', class: 'rounded-window' },
]

const SHADOWS = [
  { name: 'segment', class: 'shadow-segment' },
  { name: 'popover', class: 'shadow-popover' },
  { name: 'floating', class: 'shadow-floating' },
]
</script>

<template>
  <SpecimenGroup id="jetons" title="Jetons">
    <SpecimenRow title="Couleurs">
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <li v-for="color in COLORS" :key="color" class="flex items-center gap-2 text-sm">
          <span
            class="size-11 shrink-0 rounded-lg border"
            :style="{ background: `var(--${color})` }"
          />
          <span class="min-w-0 wrap-anywhere">{{ color }}</span>
        </li>
      </ul>
    </SpecimenRow>
    <SpecimenRow title="Rayons">
      <ul class="flex flex-wrap gap-3">
        <li
          v-for="radius in RADII"
          :key="radius.name"
          class="flex h-20 w-28 items-center justify-center border border-input bg-card text-sm"
          :class="radius.class"
        >
          {{ radius.name }}
        </li>
      </ul>
    </SpecimenRow>
    <SpecimenRow title="Ombres, seulement sur ce qui flotte">
      <ul class="flex flex-wrap gap-6">
        <li
          v-for="shadow in SHADOWS"
          :key="shadow.name"
          class="flex h-20 w-28 items-center justify-center rounded-lg bg-popover text-sm"
          :class="shadow.class"
        >
          {{ shadow.name }}
        </li>
      </ul>
    </SpecimenRow>
  </SpecimenGroup>
</template>
