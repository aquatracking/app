<script setup lang="ts">
import { ref } from 'vue'
import { X } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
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
  AlertDialogTrigger,
} from '~/components/ui/alert-dialog'

/**
 * The owner removes a member, after confirmation
 * (docs/features/11-sharing.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'name'>
  member: Pick<Data.VivariumMember, 'id' | 'displayName'>
}>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogTrigger as-child>
      <Button
        variant="ghost"
        size="sm"
        :aria-label="t('vivarium_members.remove_label', { name: props.member.displayName })"
      >
        <X />
        {{ t('vivarium_members.remove') }}
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="vivarium_members.destroy"
        :params="{ id: props.vivarium.id, memberId: props.member.id }"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('vivarium_members.remove_confirm.title', {
              name: props.member.displayName,
              vivarium: props.vivarium.name,
            })
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('vivarium_members.remove_confirm.description')
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('vivariums.form.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('vivarium_members.remove_confirm.submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
