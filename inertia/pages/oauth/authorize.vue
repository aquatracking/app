<script setup lang="ts">
import { ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import IsolatedLayout from '~/layouts/isolated.vue'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { FieldGroup, FieldLegend, FieldSet } from '~/components/ui/field'

defineOptions({ layout: IsolatedLayout })

/**
 * Consent page of an assistant (docs/features/08-mcp.md): the name it
 * declares, the host that identifies it, and the rights it may get.
 */
const props = defineProps<{
  request: string
  client: { name: string; host: string; redirectHost: string }
  canWrite: boolean
}>()

const { t } = useI18n()
const access = ref<'read' | 'write'>(props.canWrite ? 'write' : 'read')

/**
 * Allowing and denying are two forms: once one is sent, both buttons are
 * disabled, the request being answered only once.
 */
const answering = ref(false)
</script>

<template>
  <Head :title="t('oauth.authorize.title')" />
  <Card class="mx-auto max-w-md">
    <CardHeader>
      <CardTitle
        ><h1>{{ t('oauth.authorize.title') }}</h1></CardTitle
      >
      <CardDescription>
        <p>{{ t('oauth.authorize.description', { name: props.client.name }) }}</p>
        <p class="font-medium" data-testid="client-host">
          {{ t('oauth.authorize.client_host', { host: props.client.host }) }}
        </p>
        <p v-if="props.client.redirectHost !== props.client.host">
          {{ t('oauth.authorize.redirect_host', { host: props.client.redirectHost }) }}
        </p>
        <p>{{ t('oauth.authorize.provider_notice', { host: props.client.host }) }}</p>
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Form
        route="oauth_authorizations.store"
        @start="answering = true"
        @finish="answering = false"
      >
        <input type="hidden" name="request" :value="props.request" />
        <input type="hidden" name="decision" value="allow" />
        <FieldGroup>
          <FieldSet>
            <FieldLegend>{{ t('oauth.authorize.access_label') }}</FieldLegend>
            <label
              v-for="option in props.canWrite ? (['write', 'read'] as const) : (['read'] as const)"
              :key="option"
              class="flex cursor-pointer gap-3 rounded-md border p-3 has-[:checked]:border-primary"
            >
              <input v-model="access" type="radio" name="access" :value="option" class="mt-1" />
              <span class="flex flex-col gap-1">
                <span class="font-medium">{{ t(`oauth.authorize.${option}`) }}</span>
                <span class="text-sm text-muted-foreground">
                  {{ t(`oauth.authorize.${option}_description`) }}
                </span>
              </span>
            </label>
          </FieldSet>
          <p class="text-sm text-muted-foreground">{{ t('oauth.authorize.revoke_hint') }}</p>
          <Button type="submit" :disabled="answering">{{ t('oauth.authorize.allow') }}</Button>
        </FieldGroup>
      </Form>
      <Form
        route="oauth_authorizations.store"
        class="mt-2"
        @start="answering = true"
        @finish="answering = false"
      >
        <input type="hidden" name="request" :value="props.request" />
        <input type="hidden" name="decision" value="deny" />
        <input type="hidden" name="access" value="read" />
        <Button type="submit" variant="secondary" class="w-full" :disabled="answering">
          {{ t('oauth.authorize.deny') }}
        </Button>
      </Form>
    </CardContent>
  </Card>
</template>
