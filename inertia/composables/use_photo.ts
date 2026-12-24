import { computed, onMounted, ref, watch } from 'vue'

/**
 * The URL of the photo of a vivarium, null when it has none or its file
 * cannot be loaded (e.g. missing from the disk): a drawing takes its
 * place. With SSR, the browser may fail to load the image before
 * hydration attaches a listener: it is asked for again once mounted, from
 * its cache.
 */
export function usePhoto(imageUrl: () => string | null) {
  const failedUrl = ref<string | null>(null)

  function probe() {
    const url = imageUrl()
    if (!url) return
    const image = new Image()
    image.onerror = () => {
      failedUrl.value = url
    }
    image.src = url
  }
  onMounted(probe)
  watch(imageUrl, probe)

  return computed(() => (imageUrl() !== failedUrl.value ? imageUrl() : null))
}
