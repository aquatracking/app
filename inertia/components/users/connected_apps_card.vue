<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '~/components/ui/field'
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
 * The assistants connected by the user (docs/features/08-mcp.md): the
 * URL of the MCP server to paste in an assistant, and the connected apps
 * with their rights, each revocable after a confirmation.
 */
const props = defineProps<{
  mcpUrl: string
  connectedApps: Data.ConnectedApp[]
}>()

const { t } = useI18n()
const { formatDate, formatRelative } = useDates()
const revoking = ref<string | null>(null)
const urlField = ref<HTMLElement | null>(null)

/**
 * The clipboard needs a secure context (HTTPS, localhost). Otherwise the
 * URL stays selected in the field, ready to copy by hand.
 */
async function copyUrl() {
  urlField.value?.querySelector('input')?.select()
  try {
    await navigator.clipboard.writeText(props.mcpUrl)
    toast.success(t('profile.connected_apps.copied'))
  } catch {
    // Left selected in the field.
  }
}
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle
        ><h2>{{ t('profile.connected_apps.title') }}</h2></CardTitle
      >
      <CardDescription>{{ t('profile.connected_apps.description') }}</CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-6">
      <Field>
        <FieldLabel for="mcp-url">{{ t('profile.connected_apps.mcp_url') }}</FieldLabel>
        <div ref="urlField" class="flex gap-2">
          <Input
            id="mcp-url"
            :model-value="props.mcpUrl"
            readonly
            @focus="($event.target as HTMLInputElement).select()"
          />
          <Button type="button" variant="outline" @click="copyUrl">
            {{ t('profile.connected_apps.copy') }}
          </Button>
        </div>
        <FieldDescription>{{ t('profile.connected_apps.mcp_url_hint') }}</FieldDescription>
      </Field>

      <p v-if="props.connectedApps.length === 0" class="text-sm text-muted-foreground">
        {{ t('profile.connected_apps.empty') }}
      </p>
      <ul v-else class="flex flex-col divide-y">
        <li
          v-for="app in props.connectedApps"
          :key="app.id"
          class="flex flex-wrap items-start justify-between gap-2 py-3"
        >
          <div class="flex flex-col gap-1">
            <span class="font-medium">{{ app.clientName }}</span>
            <span class="text-sm text-muted-foreground">{{ app.clientHost }}</span>
            <Badge variant="secondary" class="w-fit">
              {{ t(app.canWrite ? 'profile.connected_apps.write' : 'profile.connected_apps.read') }}
            </Badge>
            <span class="text-sm text-muted-foreground">
              {{ t('profile.connected_apps.connected_on', { date: formatDate(app.createdAt) }) }}
              ·
              {{
                app.lastUsedAt
                  ? t('profile.connected_apps.last_used', {
                      date: formatRelative(app.lastUsedAt),
                    })
                  : t('profile.connected_apps.never_used')
              }}
            </span>
          </div>
          <Dialog
            :open="revoking === app.id"
            @update:open="(open: boolean) => (revoking = open ? app.id : null)"
          >
            <DialogTrigger as-child>
              <Button variant="destructive" size="sm">
                {{ t('profile.connected_apps.revoke') }}
              </Button>
            </DialogTrigger>
            <DialogContent class="sm:max-w-lg">
              <Form
                v-slot="{ processing }"
                route="connected_apps.destroy"
                :params="{ id: app.id }"
                @success="revoking = null"
              >
                <DialogHeader>
                  <DialogTitle>
                    {{ t('profile.connected_apps.revoke_title', { name: app.clientName }) }}
                  </DialogTitle>
                  <DialogDescription>
                    {{ t('profile.connected_apps.revoke_description') }}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter class="mt-4">
                  <Button type="button" variant="outline" @click="revoking = null">
                    {{ t('profile.connected_apps.cancel') }}
                  </Button>
                  <Button type="submit" variant="destructive" :disabled="processing">
                    {{ t('profile.connected_apps.revoke_submit') }}
                  </Button>
                </DialogFooter>
              </Form>
            </DialogContent>
          </Dialog>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
