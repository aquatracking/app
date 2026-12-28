<script setup lang="ts">
import { computed } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import { sectionOf } from '#helpers/navigation'
import { Button } from '~/components/ui/button'
import IsolatedLayout from '~/layouts/isolated.vue'
import { useI18n } from '~/composables/use_i18n'
import { provideAddWindow } from '~/composables/use_add_window'
import { provideLogPhotos } from '~/composables/use_log_photos'
import { useKeyboardOpen } from '~/composables/use_keyboard_open'
import { useOpenVivarium } from '~/composables/use_open_vivarium'
import { usePageReturn } from '~/composables/use_window_return'
import { Alert, AlertDescription } from '~/components/ui/alert'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import TopBar from '~/components/navigation/top_bar.vue'
import BottomBar from '~/components/navigation/bottom_bar.vue'
import AppSidebar from '~/components/navigation/app_sidebar.vue'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import SendPhotosDialog from '~/components/log_entries/send_photos_dialog.vue'
import FlashNotification from '~/components/flash_notification.vue'

/**
 * Layout of the pages of a signed-in user (docs/ui.md, "Ossature"): the
 * sidebar on desktop, a top and a bottom bar on the pages of a vivarium on
 * mobile. The HTML of the server has them all, and the CSS chooses. It
 * also holds the "Add" window of the open vivarium and, when archived, its
 * banner, and the window that sends the photos of an entry just saved. The
 * error pages also use it, without a session: they are then shown as an
 * isolated page.
 */
const { t } = useI18n()
const page = usePage()
const vivarium = useOpenVivarium()
const keyboardOpen = useKeyboardOpen()
const { state: addWindow, openAdd } = provideAddWindow()
const pageReturn = usePageReturn()
provideLogPhotos()

/**
 * Height of what is fixed at the bottom of a mobile screen, that the
 * floating buttons, the notifications and the end of the page keep above.
 */
const bottomInset = computed(() => {
  if (keyboardOpen.value) return '[--bottom-inset:0px]'
  return vivarium.value
    ? '[--bottom-inset:env(safe-area-inset-bottom)] max-md:[--bottom-inset:calc(4rem+env(safe-area-inset-bottom))]'
    : '[--bottom-inset:env(safe-area-inset-bottom)]'
})
</script>

<template>
  <IsolatedLayout v-if="!page.props.user">
    <slot />
  </IsolatedLayout>
  <SidebarProvider v-else :default-open="page.props.sidebarOpen" :class="bottomInset">
    <!-- Default document title ("AquaTracking"), replaced by a page's own <Head> -->
    <Head title="" />
    <AppSidebar :vivarium="vivarium" />
    <SidebarInset>
      <TopBar v-if="vivarium" :vivarium="vivarium" class="sticky top-0 z-30 md:hidden" />
      <main
        class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 max-md:pb-[calc(var(--bottom-inset)+1rem)] max-md:has-data-[floating]:pb-[calc(var(--bottom-inset)+5rem)] md:p-8"
      >
        <Alert v-if="vivarium?.isArchived">
          <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ t('vivariums.archived_banner') }}</span>
            <Form v-if="vivarium.isOwner" route="vivariums.unarchive" :params="{ id: vivarium.id }">
              <Button type="submit">{{ t('vivariums.unarchive') }}</Button>
            </Form>
          </AlertDescription>
        </Alert>
        <slot />
      </main>
      <BottomBar
        v-if="vivarium"
        v-show="!keyboardOpen"
        :vivarium="vivarium"
        :section="sectionOf(page.component)"
        :due="page.props.dueCount ?? null"
        class="fixed inset-x-0 bottom-0 z-40 border-t bg-card pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden"
        @add="openAdd()"
      />
    </SidebarInset>
    <AddDialog
      v-if="vivarium && !vivarium.isArchived"
      :key="vivarium.id"
      v-model:open="addWindow.open"
      :vivarium="vivarium"
      :initial-choice="addWindow.choice"
      :initial-category="addWindow.category"
      :return-to="pageReturn"
    />
    <SendPhotosDialog />
    <FlashNotification />
  </SidebarProvider>
</template>
