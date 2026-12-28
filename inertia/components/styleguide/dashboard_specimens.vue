<script setup lang="ts">
import type { Data } from '@generated/data'
import reef from '~/assets/scenes/reef.svg'
import AgendaRow from '~/components/routine/agenda_row.vue'
import AgendaSheet, { type AgendaGroup } from '~/components/routine/agenda_sheet.vue'
import StepCurve from '~/components/charts/step_curve.vue'
import StepSparkline from '~/components/charts/step_sparkline.vue'
import MeasureTile from '~/components/charts/measure_tile.vue'
import { Badge } from '~/components/ui/badge'
import PhotoThumbnail from '~/components/photos/photo_thumbnail.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'
import VivariumTank from '~/components/vivariums/vivarium_tank.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'

const UNFRAMED = { imageUrl: null, tankShape: 9 / 4, framing: null }
const TANKS = [
  { kind: 'aquarium', waterType: 'fresh', ...UNFRAMED },
  { kind: 'aquarium', waterType: 'salt', ...UNFRAMED },
  { kind: 'terrarium', waterType: null, ...UNFRAMED },
  { kind: 'paludarium', waterType: 'fresh', ...UNFRAMED },
] as const

const SHAPES = [
  { label: 'La plus haute, 0,6', shape: 0.6 },
  { label: 'Cube', shape: 1 },
  { label: 'Deux fois plus longue que haute', shape: 2 },
  { label: 'La plus longue, 3,3', shape: 3.3 },
  { label: 'Sans dimensions, 9:4', shape: 9 / 4 },
]

/** A drawing of 800 × 244 as the photo, on its right part. */
const FRAMED = {
  ...TANKS[0],
  imageUrl: reef,
  tankShape: 1.5,
  framing: { x: 0.7, y: 0.6, height: 0.7, photoRatio: 800 / 244 },
}

const DAY = 86_400_000
/** Fixed, for the server rendering and the hydration to agree. */
const END = Date.parse('2026-12-20T12:00:00Z')
const at = (days: number) => new Date(END - days * DAY).toISOString()

function tile(
  measureType: Data.Tile['measureType'],
  values: number[],
  overrides: Partial<Data.Tile> = {}
): Data.Tile {
  const points = values.map((value, index) => ({
    measuredAt: at((values.length - 1 - index) * 5 + 2),
    value,
  }))
  const [min, max] = [Math.min(...values), Math.max(...values)]
  return {
    measureType,
    targetRange: { alertMin: null, targetMin: null, targetMax: null, alertMax: null },
    status: null,
    dueStatus: null,
    last: points.at(-1) ?? null,
    lastSource: { source: 'manual' },
    variation: values.length > 1 ? values.at(-1)! - values.at(-2)! : null,
    variationPeriod: 'previous',
    sparkline: { start: at(30), end: at(0), points, valueAxis: values.length ? [min, max] : null },
    ...overrides,
  }
}
const range = (targetMin: number | null, targetMax: number | null) => ({
  targetRange: { alertMin: null, targetMin, targetMax, alertMax: null },
})

const tiles: Data.Tile[] = [
  tile({ code: 'temperature', unit: '°C', decimals: 1 }, [24.2, 25.1, 24.6, 26.4, 24.9], {
    ...range(24, 26),
    status: 'on_target',
    variationPeriod: 'day',
    lastSource: { source: 'device', deviceName: 'Sonde' },
  }),
  tile({ code: 'no3', unit: 'mg/L', decimals: 1 }, [12, 18, 24, 30.4, 34.8], {
    ...range(null, 25),
    status: 'watch',
  }),
  tile({ code: 'no2', unit: 'mg/L', decimals: 2 }, [0, 0, 0.1, 0.4], {
    ...range(0, 0),
    status: 'alert',
    dueStatus: 'due',
  }),
  tile({ code: 'gh', unit: '°dGH', decimals: 1 }, [9, 8.5, 8], {
    ...range(4, 10),
    status: 'on_target',
    dueStatus: 'stale',
  }),
  tile({ code: 'kh', unit: '°dKH', decimals: 1 }, []),
]

const vivarium: Data.AgendaItem['vivarium'] = {
  id: 'plante',
  name: 'Aquarium planté',
  climate: null,
  volumeLiters: 120,
  isOwner: true,
  ...TANKS[0],
}

function task(
  title: string,
  summary: string,
  overrides: Partial<NonNullable<Data.AgendaItem['task']>>
): Data.AgendaItem {
  return {
    kind: 'recurring',
    vivarium,
    entry: null,
    measure: null,
    codes: null,
    task: {
      id: title,
      vivariumId: vivarium.id,
      title,
      summary,
      category: 'maintenance',
      productName: null,
      task: title,
      inhabitantId: null,
      inhabitantName: '',
      movement: null,
      volumeLiters: null,
      dose: null,
      doseUnit: null,
      quantity: null,
      comment: null,
      instructions: null,
      frequency: 'month',
      interval: 1,
      weekdays: [],
      monthDay: 1,
      monthWeek: null,
      startsOn: '2026-10-01',
      endsOn: null,
      lastDoneOn: null,
      endedOn: null,
      dueOn: '2026-12-01',
      ended: false,
      mark: { status: 'today', days: 0 },
      canComplete: true,
      ...overrides,
    },
  }
}
const measure = (values: NonNullable<Data.AgendaItem['measure']>): Data.AgendaItem => ({
  kind: 'measure',
  vivarium,
  task: null,
  entry: null,
  codes: null,
  measure: values,
})

const items: Data.AgendaItem[] = [
  task('Nettoyage de la pompe', 'Chaque mois, le premier samedi', {
    mark: { status: 'overdue', days: 41 },
    instructions: 'Démonter le rotor et le rincer à l’eau du bac.',
  }),
  task('Engrais liquide · 5 mL', 'Tous les 2 jours', { mark: { status: 'overdue', days: 2 } }),
  task('Taille', 'Chaque mardi', {}),
  task('Contrôle du filtre', 'Chaque mois, le 28', { canComplete: false }),
  measure({
    code: 'gh',
    dueStatus: 'stale',
    lastMeasuredAt: at(60),
    dueAt: null,
    staleInDays: null,
  }),
  measure({ code: 'ph', dueStatus: 'due', lastMeasuredAt: null, dueAt: null, staleInDays: null }),
]

const agendaGroups: AgendaGroup[] = [
  { label: 'overdue', items: items.slice(0, 2) },
  { date: '2026-12-18', items: items.slice(2) },
  { date: '2026-12-19', items: [task('Engrais liquide · 5 mL', 'Tous les 2 jours', {})] },
  {
    date: '2026-12-20',
    items: [
      { ...task('Taille', 'Chaque dimanche', { canComplete: false }), kind: 'projection' },
      {
        kind: 'measures',
        vivarium,
        task: null,
        entry: null,
        measure: null,
        codes: ['kh', 'no3'],
      },
    ],
  },
  {
    date: '2028-06-09',
    items: [task('Vidange complète', 'Tous les 24 mois, le 9', { canComplete: false })],
  },
]
const routineGroups: AgendaGroup[] = [
  { label: 'overdue', items: items.slice(0, 1) },
  { date: '2026-12-22', items: items.slice(2, 4) },
]

const point = (
  days: number,
  count: number,
  movement: Data.EvolutionPoint['movement'],
  difference: number | null = null
): Data.EvolutionPoint => ({ occurredAt: at(days), count, movement, difference })
const curves = [
  {
    counted: true,
    points: [
      point(85, 10, 'arrival'),
      point(64, 9, 'death', -1),
      point(50, 15, 'arrival', 6),
      point(22, 12, 'census', -3),
      point(7, 14, 'arrival', 2),
    ],
  },
  {
    counted: false,
    points: [
      point(400, 30, 'arrival'),
      point(210, 200, 'census'),
      point(90, 1200, 'census'),
      point(30, 1100, 'removal', -100),
    ],
  },
]
</script>

<template>
  <SpecimenGroup id="bac" title="Bac vu de face">
    <SpecimenRow title="Cuve, meuble et tuiles">
      <div>
        <VivariumTank :vivarium="TANKS[0]" size="large" />
        <div class="cabinet overflow-hidden">
          <div class="-mr-px -mb-px lg:grid lg:grid-cols-2 xl:grid-cols-3">
            <MeasureTile
              v-for="item in tiles"
              :key="item.measureType.code"
              :vivarium-id="vivarium.id"
              :tile="item"
            />
          </div>
        </div>
      </div>
    </SpecimenRow>
    <SpecimenRow title="Petite cuve, une par dessin">
      <ul class="grid grid-cols-2 gap-6 lg:grid-cols-3">
        <li v-for="tank in TANKS" :key="`${tank.kind} ${tank.waterType}`">
          <VivariumTank :vivarium="tank" size="small" />
          <div class="cabinet h-8" />
        </li>
      </ul>
    </SpecimenRow>
    <SpecimenRow title="Formes de la cuve, meubles alignés">
      <ul class="grid grid-cols-2 gap-6 lg:grid-cols-3" data-shapes>
        <li v-for="{ label, shape } in SHAPES" :key="label" class="flex flex-col justify-end">
          <VivariumTank :vivarium="{ ...TANKS[0], tankShape: shape }" size="small" />
          <div class="cabinet px-3 py-1.5 text-sm">{{ label }}</div>
        </li>
      </ul>
    </SpecimenRow>
    <SpecimenRow title="Photo cadrée, dans la cuve et la mini-cuve">
      <div class="flex items-end gap-6" data-framed>
        <div class="w-60">
          <VivariumTank :vivarium="FRAMED" size="small" />
          <div class="cabinet h-8" />
        </div>
        <VivariumMini :vivarium="FRAMED" class="size-20" />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Vignettes de la galerie : couverture, photo, fichier absent">
      <div class="grid max-w-md grid-cols-3 gap-2" data-thumbnails>
        <PhotoThumbnail :src="reef">
          <Badge variant="solid" class="absolute bottom-1.5 left-1.5">Couverture</Badge>
        </PhotoThumbnail>
        <PhotoThumbnail :src="reef" />
        <PhotoThumbnail :src="null" />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Rangées d’agenda">
      <ul class="max-w-md divide-y">
        <AgendaRow
          v-for="item in items"
          :key="item.task?.id ?? item.measure?.code"
          :item="item"
          compact
          :return-to="{ from: 'dashboard' }"
        />
      </ul>
    </SpecimenRow>
    <SpecimenRow title="Agenda, avec le bac">
      <AgendaSheet
        :groups="agendaGroups"
        today="2026-12-18"
        :level="3"
        with-vivarium
        :return-to="{ from: 'agenda' }"
      />
    </SpecimenRow>
    <SpecimenRow title="Onglet Routine">
      <AgendaSheet
        :groups="routineGroups"
        today="2026-12-18"
        :level="3"
        tab="routine"
        :return-to="{ from: 'todo', tab: 'routine' }"
      />
    </SpecimenRow>
    <SpecimenRow title="Prévu, daté dans la ligne">
      <ul class="max-w-72 divide-y">
        <AgendaRow
          v-for="item in items.slice(0, 3)"
          :key="item.task?.id"
          :item="item"
          dated
          :return-to="{ from: 'population' }"
        />
      </ul>
    </SpecimenRow>
    <SpecimenRow title="Courbe en escalier, d’un habitant compté puis non compté">
      <StepCurve
        v-for="curve in curves"
        :key="String(curve.counted)"
        :points="curve.points"
        :end="END"
        :departed="false"
        :counted="curve.counted"
      />
    </SpecimenRow>
    <SpecimenRow title="Mini-courbe en escalier, d’un habitant compté puis non compté">
      <div class="flex gap-6">
        <StepSparkline
          v-for="curve in curves"
          :key="String(curve.counted)"
          class="h-7 w-28"
          :points="curve.points"
          :end="END"
          :counted="curve.counted"
        />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Bac archivé, en lecture seule">
      <AgendaSheet
        :groups="[{ items: routineGroups[1].items }]"
        :today="null"
        :level="3"
        tab="routine"
        read-only
        :return-to="{ from: 'todo', tab: 'routine' }"
      />
    </SpecimenRow>
  </SpecimenGroup>
</template>
