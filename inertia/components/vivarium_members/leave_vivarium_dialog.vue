<script setup lang="ts">
import { ref } from 'vue'
import { LogOut } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog'

/**
 * A member leaves the vivarium, after confirmation, and goes back to the
 * home page (docs/features/10-sharing.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium.Variants['forDashboard'], 'id' | 'name' | 'ownerName'>
}>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <Button variant="outline">
        <LogOut />
        {{ t('vivarium_members.leave') }}
      </Button>
    </DialogTrigger>
    <DialogContent class="sm:max-w-lg">
      <Form
        v-slot="{ processing }"
        route="vivarium_members.leave"
        :params="{ id: props.vivarium.id }"
        @success="open = false"
      >
        <DialogHeader>
          <DialogTitle>{{
            t('vivarium_members.leave_confirm.title', { name: props.vivarium.name })
          }}</DialogTitle>
          <DialogDescription>{{
            t('vivarium_members.leave_confirm.description', { owner: props.vivarium.ownerName })
          }}</DialogDescription>
        </DialogHeader>
        <DialogFooter class="mt-4">
          <Button type="button" variant="outline" @click="open = false">
            {{ t('vivariums.form.cancel') }}
          </Button>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('vivarium_members.leave_confirm.submit') }}
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  </Dialog>
</template>
