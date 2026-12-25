<script setup lang="ts">
import { Pencil, Plus, Trash2 } from '@lucide/vue'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '~/components/ui/tooltip'
import MoreButton from '~/components/more_button.vue'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import PageHeader from '~/components/page_header.vue'
import FloatingButton from '~/components/floating_button.vue'
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'

const VARIANTS = [
  { variant: 'default', label: 'Enregistrer' },
  { variant: 'secondary', label: 'Annuler' },
  { variant: 'ghost', label: 'Voir la courbe' },
  { variant: 'destructive', label: 'Supprimer' },
] as const
</script>

<template>
  <SpecimenGroup id="actions" title="Actions">
    <SpecimenRow title="Bouton : principal, neutre, discret, destructif">
      <div class="flex flex-wrap gap-3">
        <Button v-for="button in VARIANTS" :key="button.variant" :variant="button.variant">{{
          button.label
        }}</Button>
      </div>
    </SpecimenRow>
    <SpecimenRow title="Désactivé">
      <div class="flex flex-wrap gap-3">
        <Button
          v-for="button in VARIANTS"
          :key="button.variant"
          :variant="button.variant"
          disabled
          >{{ button.label }}</Button
        >
      </div>
    </SpecimenRow>
    <SpecimenRow title="Avec une icône, icône seule et son infobulle">
      <div class="flex flex-wrap gap-3">
        <Button><Plus />Ajouter</Button>
        <Button variant="secondary"><Pencil />Modifier</Button>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button variant="ghost" size="icon" aria-label="Supprimer"><Trash2 /></Button>
            </TooltipTrigger>
            <TooltipContent>Supprimer</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </SpecimenRow>
    <SpecimenRow title="En-tête de page, son menu et son action principale ; liste en titre">
      <PageHeader
        title="Aquarium du salon au nom particulièrement long"
        description="Eau douce, 240 L"
      >
        <template #menu>
          <DropdownMenuItem><Pencil />Modifier</DropdownMenuItem>
          <DropdownMenuItem disabled>Exporter</DropdownMenuItem>
          <DropdownMenuItem variant="destructive"><Trash2 />Supprimer</DropdownMenuItem>
        </template>
        <template #actions>
          <Button><Plus />Ajouter</Button>
        </template>
      </PageHeader>
      <PageHeader title="Température">
        <template #title>
          <NativeSelect
            class="w-full md:w-90 [&_select]:text-xl [&_select]:font-semibold"
            aria-label="Paramètre"
          >
            <NativeSelectOption value="temperature">Température</NativeSelectOption>
            <NativeSelectOption value="ph">pH</NativeSelectOption>
          </NativeSelect>
        </template>
        <template #actions>
          <Button><Plus />Ajouter</Button>
        </template>
      </PageHeader>
    </SpecimenRow>
    <SpecimenRow title="Menu d'une ligne, points alignés sur la marge intérieure">
      <div class="flex items-center justify-between gap-3 rounded-drawer border bg-card p-4">
        <span>Changement d'eau</span>
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <MoreButton label="Actions du changement d'eau" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Changement d'eau</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem><Pencil />Modifier</DropdownMenuItem>
            <DropdownMenuItem variant="destructive"><Trash2 />Supprimer</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </SpecimenRow>
    <SpecimenRow title="Bouton flottant sur mobile, ordinaire sur ordinateur">
      <!-- The transform keeps the fixed button inside its specimen -->
      <div class="h-24 transform-gpu rounded-lg border border-dashed p-4">
        <FloatingButton><Plus />Ajouter</FloatingButton>
      </div>
    </SpecimenRow>
  </SpecimenGroup>
</template>
