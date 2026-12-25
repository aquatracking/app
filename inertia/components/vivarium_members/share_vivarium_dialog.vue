<script setup lang="ts">
import { ref } from 'vue'
import { UserPlus } from '@lucide/vue'
import { Form } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { DialogFooter } from '~/components/ui/dialog'
import { useI18n } from '~/composables/use_i18n'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { Field, FieldDescription, FieldError, FieldLabel } from '~/components/ui/field'

/**
 * "Share" of the sharing page, for the owner (docs/features/11-sharing.md):
 * adds a member by the email of their account.
 */
const props = defineProps<{ vivarium: Pick<Data.Vivarium, 'id'> }>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="t('vivarium_members.add.submit')">
    <template #trigger>
      <Button variant="secondary" class="self-start"
        ><UserPlus />{{ t('vivarium_members.add.submit') }}</Button
      >
    </template>
    <Form
      v-slot="{ errors, processing }"
      route="vivarium_members.store"
      :params="{ id: props.vivarium.id }"
      :options="{ preserveScroll: true }"
      class="flex flex-col gap-4"
      @success="open = false"
    >
      <Field :data-invalid="!!errors.email">
        <FieldLabel for="email">{{ t('vivarium_members.add.label') }}</FieldLabel>
        <Input
          id="email"
          name="email"
          type="email"
          autocomplete="off"
          required
          :aria-invalid="!!errors.email"
        />
        <FieldDescription>{{ t('vivarium_members.add.hint') }}</FieldDescription>
        <FieldError :errors="[errors.email]" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" @click="open = false">{{
          t('vivariums.form.cancel')
        }}</Button>
        <Button type="submit" :disabled="processing">{{ t('vivarium_members.add.submit') }}</Button>
      </DialogFooter>
    </Form>
  </ResponsiveDialog>
</template>
