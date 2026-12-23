<script setup lang="ts">
import { ref } from 'vue'
import { UserPlus } from '@lucide/vue'
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { DialogFooter } from '~/components/ui/dialog'
import { useI18n } from '~/composables/use_i18n'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'

/**
 * "Invite" of the invitations page (docs/features/03-admin.md): the email
 * the link lets create an account.
 */
const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <ResponsiveDialog
    v-model:open="open"
    :title="t('admin.invitations.create_title')"
    :description="t('admin.invitations.create_description')"
  >
    <template #trigger>
      <Button><UserPlus />{{ t('admin.invitations.submit') }}</Button>
    </template>
    <Form
      v-slot="{ errors, processing }"
      route="admin.invitations.store"
      class="flex flex-col gap-4"
      @success="open = false"
    >
      <Field :data-invalid="!!errors.email">
        <FieldLabel for="email">{{ t('auth.email') }}</FieldLabel>
        <Input
          id="email"
          name="email"
          type="email"
          autocomplete="off"
          data-1p-ignore
          data-bwignore
          data-lpignore="true"
          data-form-type="other"
          required
          :aria-invalid="!!errors.email"
        />
        <FieldError :errors="[errors.email]" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" @click="open = false">{{
          t('admin.cancel')
        }}</Button>
        <Button type="submit" :disabled="processing">{{ t('admin.invitations.submit') }}</Button>
      </DialogFooter>
    </Form>
  </ResponsiveDialog>
</template>
