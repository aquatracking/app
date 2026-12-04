<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import IsolatedLayout from '~/layouts/isolated.vue'
import { Link } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'

defineOptions({ layout: IsolatedLayout })

/**
 * An invalid authorization request (docs/features/08-mcp.md): the error
 * is shown here, never sent to the redirect URI of the client, which
 * anyone can declare.
 */
const props = defineProps<{
  reason:
    | 'invalid_client_id'
    | 'invalid_redirect_uri'
    | 'invalid_client_document'
    | 'unreachable_client_document'
    | 'expired_request'
    | 'invalid_request'
    | 'invalid_scope'
    | 'invalid_target'
    | 'unsupported_response_type'
}>()

const { t } = useI18n()
</script>

<template>
  <Head :title="t('oauth.error.title')" />
  <div class="flex flex-col items-center gap-4 py-16 text-center">
    <h1 class="text-2xl font-semibold">{{ t('oauth.error.title') }}</h1>
    <p class="text-muted-foreground">{{ t(`oauth.error.${props.reason}`) }}</p>
    <Button as-child>
      <Link route="vivariums.index">{{ t('app.back_home') }}</Link>
    </Button>
  </div>
</template>
