<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog'

/**
 * Confirmation of the deletion of an inhabitant, with its displayed name
 * (docs/features/17-population.md, "Supprimer un habitant").
 */
const props = defineProps<{
  vivariumId: string
  inhabitant: Pick<Data.Inhabitant, 'id' | 'displayName'>
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="inhabitants.destroy"
        :params="{ id: props.vivariumId, inhabitantId: props.inhabitant.id }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('population.actions.delete_title') }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('population.actions.delete_description', { name: props.inhabitant.displayName })
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('population.form.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('population.actions.delete_submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
