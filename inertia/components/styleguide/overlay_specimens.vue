<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Toaster } from '~/components/ui/sonner'
import { Field, FieldGroup, FieldLabel } from '~/components/ui/field'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '~/components/ui/alert-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '~/components/ui/drawer'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '~/components/ui/sheet'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'

const formOpen = ref(false)
</script>

<template>
  <SpecimenGroup id="fenetres" title="Fenêtres et notifications">
    <SpecimenRow title="Formulaire : fenêtre sur ordinateur, feuille en bas sur mobile, pied fixe">
      <div class="flex flex-wrap gap-3">
        <ResponsiveDialog
          v-model:open="formOpen"
          title="Ajouter un relevé"
          description="Un formulaire plus long que l'écran, dont le pied reste visible."
        >
          <template #trigger>
            <Button>Formulaire long</Button>
          </template>
          <form class="flex flex-col gap-4" @submit.prevent="formOpen = false">
            <FieldGroup>
              <Field v-for="index in 12" :key="index">
                <FieldLabel :for="`sg-dialog-${index}`">Champ {{ index }}</FieldLabel>
                <Input :id="`sg-dialog-${index}`" />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button type="button" variant="secondary" @click="formOpen = false">Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </DialogFooter>
          </form>
        </ResponsiveDialog>
      </div>
    </SpecimenRow>
    <SpecimenRow title="Fenêtre, feuille en bas, panneau latéral, confirmation">
      <div class="flex flex-wrap gap-3">
        <Dialog>
          <DialogTrigger as-child>
            <Button variant="secondary">Fenêtre</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Fenêtre</DialogTitle>
              <DialogDescription>Centrée, à toutes les largeurs.</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
        <Drawer>
          <DrawerTrigger as-child>
            <Button variant="secondary">Feuille</Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Feuille</DrawerTitle>
              <DrawerDescription>Elle glisse depuis le bas de l'écran.</DrawerDescription>
            </DrawerHeader>
          </DrawerContent>
        </Drawer>
        <Sheet>
          <SheetTrigger as-child>
            <Button variant="secondary">Panneau</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Panneau</SheetTitle>
              <SheetDescription>Celui de la navigation sur mobile.</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
        <AlertDialog>
          <AlertDialogTrigger as-child>
            <Button variant="destructive">Supprimer</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer ce relevé ?</AlertDialogTitle>
              <AlertDialogDescription>Cette action est définitive.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction variant="destructive">Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </SpecimenRow>
    <SpecimenRow title="Notification">
      <div class="flex flex-wrap gap-3">
        <Button variant="secondary" @click="toast.success('Relevé enregistré.')">Succès</Button>
        <Button
          variant="secondary"
          @click="toast.error('Pas de connexion : rien n\'a été enregistré.')"
          >Erreur</Button
        >
      </div>
      <Toaster position="top-center" theme="system" />
    </SpecimenRow>
  </SpecimenGroup>
</template>
