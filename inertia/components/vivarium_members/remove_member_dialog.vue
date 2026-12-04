<script setup lang="ts">
import { ref } from 'vue'
import { X } from '@lucide/vue'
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
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <Button variant="ghost" size="sm">
        <X />
        {{ t('vivarium_members.remove') }}
      </Button>
    </DialogTrigger>
    <DialogContent class="sm:max-w-lg">
      <Form
        v-slot="{ processing }"
        route="vivarium_members.destroy"
        :params="{ id: props.vivarium.id, memberId: props.member.id }"
        :options="{ preserveScroll: true }"
        @success="open = false"
      >
        <DialogHeader>
          <DialogTitle>{{
            t('vivarium_members.remove_confirm.title', {
              name: props.member.displayName,
              vivarium: props.vivarium.name,
            })
          }}</DialogTitle>
          <DialogDescription>{{
            t('vivarium_members.remove_confirm.description')
          }}</DialogDescription>
        </DialogHeader>
        <DialogFooter class="mt-4">
          <Button type="button" variant="outline" @click="open = false">
            {{ t('vivariums.form.cancel') }}
          </Button>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('vivarium_members.remove_confirm.submit') }}
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  </Dialog>
</template>
