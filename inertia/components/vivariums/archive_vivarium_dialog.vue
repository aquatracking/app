<script setup lang="ts">
import { ref } from 'vue'
import type { Data } from '@generated/data'
import { Archive } from '@lucide/vue'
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
 * "Archive" of the danger zone of the settings of a vivarium, confirmed.
 */
const props = defineProps<{ vivarium: Pick<Data.Vivarium, 'id' | 'name'> }>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogTrigger as-child>
      <Button variant="secondary" class="shrink-0">
        <Archive />
        {{ t('vivariums.archive') }}
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="vivariums.archive"
        :params="{ id: props.vivarium.id }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('vivariums.archive_confirm.title', { name: props.vivarium.name })
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('vivariums.archive_confirm.description')
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('vivariums.form.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('vivariums.archive_confirm.submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
