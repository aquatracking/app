<script setup lang="ts">
import { ref } from 'vue'
import { Pencil, Trash2, X } from '@lucide/vue'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import MoreButton from '~/components/more_button.vue'
import { useI18n } from '~/composables/use_i18n'
import { useReturnFocus } from '~/composables/use_return_focus'
import { returnQs, type WindowReturn } from '~/composables/use_window_return'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * The "⋯" menu of a recurring task or a planned entry
 * (docs/features/15-routine.md): "Edit", which the page opens, and
 * "Delete" for a task or "Drop" for a planned entry, confirmed with its
 * title, and with the warning that the card of its inhabitant will be
 * deleted too (docs/features/18-planned-inhabitants.md, "Renoncer").
 */
const props = defineProps<{
  kind: 'recurring' | 'planned'
  vivariumId: string
  id: string
  title: string
  /**
   * The displayed name of the inhabitant whose card dropping deletes.
   */
  deletesInhabitant?: string | null
  returnTo: WindowReturn
}>()
const emit = defineEmits<{ edit: [] }>()

const { t } = useI18n()
const confirming = ref(false)
const recurring = props.kind === 'recurring'

const { remember, restore } = useReturnFocus()
function confirm() {
  remember()
  confirming.value = true
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <MoreButton :label="t('routine.row.actions', { title: props.title })" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem @select="emit('edit')"
        ><Pencil />{{ t('routine.row.edit') }}</DropdownMenuItem
      >
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="confirm">
        <template v-if="recurring"><Trash2 />{{ t('routine.row.delete') }}</template>
        <template v-else><X />{{ t('routine.row.drop') }}</template>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  <AlertDialog v-model:open="confirming">
    <AlertDialogContent @close-auto-focus="restore">
      <Form
        v-slot="{ processing }"
        :route="recurring ? 'recurring_tasks.destroy' : 'planned_entries.destroy'"
        :params="
          recurring
            ? { id: props.vivariumId, taskId: props.id }
            : { id: props.vivariumId, plannedEntryId: props.id }
        "
        :qs="returnQs(props.returnTo)"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="confirming = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            recurring ? t('routine.confirm.delete_title') : t('routine.confirm.drop_title')
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            recurring
              ? t('routine.confirm.delete_description', { title: props.title })
              : t('routine.confirm.drop_description', { title: props.title })
          }}</AlertDialogDescription>
          <AlertDialogDescription
            v-if="!recurring && props.deletesInhabitant"
            class="font-medium text-destructive"
            data-drop-deletes
            >{{
              t('population.drop_deletes', { name: props.deletesInhabitant })
            }}</AlertDialogDescription
          >
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('routine.confirm.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ recurring ? t('routine.confirm.delete_submit') : t('routine.confirm.drop_submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
