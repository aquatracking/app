<script setup lang="ts">
import { ref } from 'vue'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { Field, FieldDescription, FieldError, FieldLabel } from '~/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '~/components/ui/input-group'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import { Search } from '@lucide/vue'
import UnitInput from '~/components/unit_input.vue'
import DimensionsSketch from '~/components/vivariums/dimensions_sketch.vue'
import type { Dimension, TankShapes } from '~/composables/use_dimensions_sketch'
import CopyField from '~/components/devices/copy_field.vue'
import TimezoneSelect from '~/components/timezone_select.vue'
import SuggestionInput from '~/components/suggestion_input.vue'
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'

const props = defineProps<{ tankShapes: TankShapes }>()

/** Without dimensions, usual, then beyond the bounds of the drawing. */
const SKETCHES: { size: [string, string, string]; active: Dimension | null }[] = [
  { size: ['', '', ''], active: null },
  { size: ['80', '40', '25'], active: 'length' },
  { size: ['1000', '10', '10'], active: 'width' },
  { size: ['10', '1000', '1000'], active: 'height' },
]

const timezone = ref('Europe/Paris')
const product = ref('')
const frequency = ref('week')
const yaml = `rest_command:
  aquatracking:
    url: https://aquatracking.test/api/device/measures
    method: post`
</script>

<template>
  <SpecimenGroup id="champs" title="Champs">
    <div class="grid gap-6 md:grid-cols-2">
      <SpecimenRow title="Texte : vide, rempli, désactivé, en erreur">
        <Field>
          <FieldLabel for="sg-empty">Nom du bac</FieldLabel>
          <Input id="sg-empty" placeholder="Aquarium du salon" />
          <FieldDescription>Visible par les membres du bac.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel for="sg-filled">Produit</FieldLabel>
          <Input
            id="sg-filled"
            default-value="Un nom de produit bien trop long pour tenir dans la largeur du champ"
          />
        </Field>
        <Field data-disabled="true">
          <FieldLabel for="sg-disabled">Adresse e-mail</FieldLabel>
          <Input id="sg-disabled" default-value="demo@aquatracking.test" disabled />
        </Field>
        <Field data-invalid="true">
          <FieldLabel for="sg-invalid">Température</FieldLabel>
          <UnitInput id="sg-invalid" unit="°C" default-value="250" aria-invalid="true" />
          <FieldError :errors="['La valeur doit être comprise entre 0 et 50.']" />
        </Field>
      </SpecimenRow>
      <SpecimenRow title="Unité dans le champ, liste, texte long, groupe">
        <Field>
          <FieldLabel for="sg-unit">Nitrates</FieldLabel>
          <UnitInput id="sg-unit" unit="mg/L" default-value="12,5" inputmode="decimal" />
        </Field>
        <Field>
          <FieldLabel for="sg-select">Fréquence</FieldLabel>
          <NativeSelect id="sg-select" v-model="frequency">
            <NativeSelectOption value="week">Toutes les semaines</NativeSelectOption>
            <NativeSelectOption value="month">Tous les mois</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel for="sg-textarea">Note</FieldLabel>
          <Textarea id="sg-textarea" default-value="Eau légèrement trouble après l'entretien." />
        </Field>
        <Field>
          <FieldLabel for="sg-search">Recherche</FieldLabel>
          <InputGroup>
            <InputGroupInput id="sg-search" type="search" />
            <InputGroupAddon><Search /></InputGroupAddon>
          </InputGroup>
        </Field>
      </SpecimenRow>
      <SpecimenRow title="Liste avec recherche, suggestions">
        <Field>
          <FieldLabel for="sg-timezone">Fuseau horaire</FieldLabel>
          <TimezoneSelect
            id="sg-timezone"
            v-model="timezone"
            name="timezone"
            label="Fuseau horaire"
            :timezones="['America/New_York', 'Europe/Paris', 'Indian/Reunion', 'Pacific/Auckland']"
          />
        </Field>
        <Field>
          <FieldLabel for="sg-suggestion">Produit</FieldLabel>
          <SuggestionInput
            id="sg-suggestion"
            v-model="product"
            :suggestions="['Engrais liquide', 'Conditionneur d\'eau', 'Bactéries']"
          />
        </Field>
      </SpecimenRow>
      <SpecimenRow title="Valeur à copier, case à cocher">
        <CopyField label="Adresse du serveur" value="https://aquatracking.test/api/measures" />
        <CopyField class="w-full" label="Bloc YAML" :value="yaml" multiline />
        <div class="flex min-h-11 items-center gap-3">
          <Checkbox id="sg-checked" :default-value="true" />
          <Label for="sg-checked">Cochée</Label>
        </div>
        <div class="flex min-h-11 items-center gap-3">
          <Checkbox id="sg-unchecked" />
          <Label for="sg-unchecked">Non cochée</Label>
        </div>
        <div class="flex min-h-11 items-center gap-3">
          <Checkbox id="sg-check-disabled" disabled />
          <Label for="sg-check-disabled">Désactivée</Label>
        </div>
        <div class="flex min-h-11 items-center gap-3">
          <Checkbox id="sg-check-invalid" aria-invalid="true" />
          <Label for="sg-check-invalid">En erreur</Label>
        </div>
      </SpecimenRow>
      <SpecimenRow title="Désactivés">
        <Field data-disabled="true">
          <FieldLabel for="sg-unit-disabled">Nitrates</FieldLabel>
          <UnitInput id="sg-unit-disabled" unit="mg/L" default-value="12,5" disabled />
        </Field>
        <Field data-disabled="true">
          <FieldLabel for="sg-select-disabled">Fréquence</FieldLabel>
          <NativeSelect id="sg-select-disabled" v-model="frequency" disabled>
            <NativeSelectOption value="week">Toutes les semaines</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field data-disabled="true">
          <FieldLabel for="sg-textarea-disabled">Note</FieldLabel>
          <Textarea id="sg-textarea-disabled" default-value="Eau légèrement trouble." disabled />
        </Field>
      </SpecimenRow>
      <SpecimenRow title="En erreur">
        <Field data-invalid="true">
          <FieldLabel for="sg-input-invalid">Nom du bac</FieldLabel>
          <Input id="sg-input-invalid" aria-invalid="true" />
          <FieldError :errors="['Le nom est obligatoire.']" />
        </Field>
        <Field data-invalid="true">
          <FieldLabel for="sg-select-invalid">Fréquence</FieldLabel>
          <NativeSelect id="sg-select-invalid" v-model="frequency" aria-invalid="true">
            <NativeSelectOption value="week">Toutes les semaines</NativeSelectOption>
          </NativeSelect>
          <FieldError :errors="['Choisissez une fréquence.']" />
        </Field>
        <Field data-invalid="true">
          <FieldLabel for="sg-textarea-invalid">Note</FieldLabel>
          <Textarea
            id="sg-textarea-invalid"
            default-value="Une note trop longue."
            aria-invalid="true"
          />
          <FieldError :errors="['La note est trop longue.']" />
        </Field>
      </SpecimenRow>
      <SpecimenRow title="Schéma des dimensions : vide, courant, proportions limites">
        <DimensionsSketch
          v-for="{ size: [length, width, height], active } in SKETCHES"
          :key="`${length} ${width} ${height}`"
          :length="length"
          :width="width"
          :height="height"
          :shapes="props.tankShapes"
          :active="active"
        />
      </SpecimenRow>
    </div>
  </SpecimenGroup>
</template>
