<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Container, Plus } from '@lucide/vue'
import { VisAxis, VisLine, VisXYContainer } from '@unovis/vue'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { ChartContainer } from '~/components/ui/chart'
import { Separator } from '~/components/ui/separator'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '~/components/ui/empty'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table'
import MeasureState from '~/components/measure_state.vue'
import DueMarkBadge from '~/components/routine/due_mark_badge.vue'
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'

const STATES = ['on_target', 'watch', 'alert', 'due', 'stale'] as const

const MARKS = [
  { status: 'upcoming', days: 3 },
  { status: 'today', days: 0 },
  { status: 'overdue', days: 7 },
  { status: 'overdue', days: 8 },
] as const

const TABS = ['Tout', 'Journal', 'Relevés', 'Capteurs']

const POINTS = [24.1, 24.6, 24.3, 25.2, 24.8, 25.4, 24.9].map((value, day) => ({ day, value }))

/** Unovis draws in the browser only. */
const mounted = ref(false)
onMounted(() => (mounted.value = true))
</script>

<template>
  <SpecimenGroup id="mesures" title="États et étiquettes">
    <SpecimenRow title="État de mesure, en étiquette puis en texte">
      <div class="flex flex-wrap gap-3">
        <MeasureState v-for="state in STATES" :key="state" :state="state" />
      </div>
      <div class="flex flex-wrap gap-x-4 gap-y-2">
        <MeasureState v-for="state in STATES" :key="state" :state="state" text />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Échéance : plus tard, aujourd'hui, en retard, en retard de plus de 7 jours">
      <div class="flex flex-wrap items-center gap-3">
        <DueMarkBadge v-for="mark in MARKS" :key="`${mark.status}-${mark.days}`" :mark="mark" />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Étiquettes">
      <div class="flex flex-wrap gap-3">
        <Badge>Neutre</Badge>
        <Badge variant="outline">Contour</Badge>
        <Badge variant="solid">Pleine</Badge>
        <Badge variant="destructive">Expirée</Badge>
      </div>
    </SpecimenRow>
  </SpecimenGroup>

  <SpecimenGroup id="contenus" title="Contenus">
    <SpecimenRow title="Tiroir">
      <div class="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Température</CardTitle>
            <CardDescription>Dernière mesure il y a 5 minutes</CardDescription>
          </CardHeader>
          <CardContent>
            <p class="text-2xl font-semibold tabular-nums">24,9 °C</p>
          </CardContent>
        </Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia><Container /></EmptyMedia>
            <EmptyDescription>Aucun bac pour le moment.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="secondary"><Plus />Ajouter un bac</Button>
          </EmptyContent>
        </Empty>
      </div>
    </SpecimenRow>
    <SpecimenRow title="Segments">
      <Tabs default-value="Tout">
        <TabsList aria-label="Exemple de segments">
          <TabsTrigger v-for="tab in TABS" :key="tab" :value="tab">{{ tab }}</TabsTrigger>
        </TabsList>
        <TabsContent v-for="tab in TABS" :key="tab" :value="tab">Contenu : {{ tab }}</TabsContent>
      </Tabs>
      <Tabs default-value="1">
        <TabsList aria-label="Segments avec un segment désactivé">
          <TabsTrigger value="1">Actif</TabsTrigger>
          <TabsTrigger value="2" disabled>Désactivé</TabsTrigger>
        </TabsList>
      </Tabs>
    </SpecimenRow>
    <SpecimenRow title="Messages">
      <Alert>
        <AlertTitle>Bac archivé</AlertTitle>
        <AlertDescription>Il est en lecture seule.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertTitle>Capteur muet</AlertTitle>
        <AlertDescription>Aucune mesure reçue depuis deux jours.</AlertDescription>
      </Alert>
    </SpecimenRow>
    <SpecimenRow title="Tableau et séparateur">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Paramètre</TableHead>
            <TableHead class="text-right">Valeur</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>pH</TableCell>
            <TableCell class="text-right tabular-nums">7,2</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Nitrates</TableCell>
            <TableCell class="text-right tabular-nums">12,5 mg/L</TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <Separator />
    </SpecimenRow>
    <SpecimenRow title="Courbe">
      <ChartContainer
        :config="{ value: { label: 'Température', color: 'var(--chart-1)' } }"
        class="aspect-auto h-48"
      >
        <VisXYContainer v-if="mounted" :data="POINTS">
          <VisLine
            :x="(point: (typeof POINTS)[number]) => point.day"
            :y="(point: (typeof POINTS)[number]) => point.value"
            color="var(--color-value)"
          />
          <VisAxis type="y" :num-ticks="3" />
        </VisXYContainer>
      </ChartContainer>
    </SpecimenRow>
  </SpecimenGroup>
</template>
