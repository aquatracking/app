<script setup lang="ts">
import { UserPlus } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Badge } from '~/components/ui/badge'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Form, Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Alert, AlertDescription } from '~/components/ui/alert'
import { Field, FieldDescription, FieldError, FieldLabel } from '~/components/ui/field'
import RemoveMemberDialog from '~/components/vivarium_members/remove_member_dialog.vue'
import LeaveVivariumDialog from '~/components/vivarium_members/leave_vivarium_dialog.vue'

defineOptions({ layout: AppLayout })

/**
 * Sharing of a vivarium (docs/features/11-sharing.md): the owner, then the
 * members from the oldest. The owner adds a member by email (not on an
 * archived vivarium) and removes members, whose emails only they see; a
 * member leaves the vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  ownerName: string
  members: (Data.VivariumMember | Data.VivariumMember.Variants['forOwner'])[]
}>()

const { t } = useI18n()
const { formatDate } = useDates()
</script>

<template>
  <Head :title="t('vivarium_members.title', { name: props.vivarium.name })" />
  <div class="flex max-w-2xl flex-col gap-6">
    <Link
      route="vivariums.show"
      :params="{ id: props.vivarium.id }"
      class="text-sm text-muted-foreground hover:underline"
    >
      {{ t('vivarium_members.back', { name: props.vivarium.name }) }}
    </Link>

    <div class="flex flex-col gap-2">
      <h1 class="text-2xl font-semibold">
        {{ t('vivarium_members.title', { name: props.vivarium.name }) }}
      </h1>
      <p class="text-muted-foreground">{{ t('vivarium_members.description') }}</p>
    </div>

    <Alert v-if="props.vivarium.isOwner && props.vivarium.isArchived">
      <AlertDescription>{{ t('vivarium_members.archived') }}</AlertDescription>
    </Alert>

    <ul class="divide-y rounded-lg border">
      <li class="flex flex-wrap items-center gap-3 px-4 py-3">
        <span class="min-w-0 flex-1">{{ props.ownerName }}</span>
        <Badge variant="secondary">{{ t('vivarium_members.owner') }}</Badge>
      </li>
      <li
        v-for="member in props.members"
        :key="member.id"
        class="flex flex-wrap items-center gap-3 px-4 py-3"
      >
        <span class="flex min-w-0 flex-1 flex-col">
          <span>{{ member.displayName }}</span>
          <span v-if="'email' in member" class="text-sm text-muted-foreground">{{
            member.email
          }}</span>
          <span class="text-sm text-muted-foreground">{{
            t('vivarium_members.member_since', { date: formatDate(member.memberSince) })
          }}</span>
        </span>
        <RemoveMemberDialog
          v-if="props.vivarium.isOwner"
          :vivarium="props.vivarium"
          :member="member"
        />
      </li>
    </ul>

    <p
      v-if="props.vivarium.isOwner && props.members.length === 0"
      class="text-sm text-muted-foreground"
    >
      {{ t('vivarium_members.empty') }}
    </p>

    <Form
      v-if="props.vivarium.isOwner && !props.vivarium.isArchived"
      v-slot="{ errors, processing }"
      route="vivarium_members.store"
      :params="{ id: props.vivarium.id }"
      :options="{ preserveScroll: true }"
      reset-on-success
      class="flex flex-col gap-2"
    >
      <Field :data-invalid="!!errors.email">
        <FieldLabel for="email">{{ t('vivarium_members.add.label') }}</FieldLabel>
        <div class="flex gap-2">
          <Input
            id="email"
            name="email"
            type="email"
            autocomplete="off"
            required
            :aria-invalid="!!errors.email"
          />
          <Button type="submit" :disabled="processing"
            ><UserPlus />{{ t('vivarium_members.add.submit') }}</Button
          >
        </div>
        <FieldDescription>{{ t('vivarium_members.add.hint') }}</FieldDescription>
        <FieldError :errors="[errors.email]" />
      </Field>
    </Form>

    <div v-if="!props.vivarium.isOwner">
      <LeaveVivariumDialog :vivarium="props.vivarium" />
    </div>
  </div>
</template>
