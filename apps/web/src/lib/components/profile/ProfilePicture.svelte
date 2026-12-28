<script lang="ts">
  import { NOBODY, isFace, pictureSrc } from '$lib/stores/deviceProfile';

  /** A round picture of a person: a photo, one of our drawings, or the drawing everybody starts with. */

  /** What a visitor chose in this browser, see `deviceProfile`. */
  export let picture = '';
  /** The photo of somebody with an account. It goes first. */
  export let photo: string | null | undefined = null;
  export let size = '2rem';

  /** A photo that can't be fetched any more must not leave a hole. */
  let lost = '';
  $: src = photo && photo !== lost ? photo : pictureSrc({ picture });
  $: drawing = src !== photo && isFace(picture);
</script>

<img class:drawing {src} alt="" width="96" height="96" draggable="false" style="width: {size}; height: {size}" on:error={() => { if (src !== NOBODY) lost = photo ?? ''; }} />

<style>
  img {
    display: block;
    flex: none;
    box-sizing: border-box;
    border-radius: 50%;
    object-fit: cover;
    background: var(--ad-fill);
  }

  .drawing {
    padding: 9%;
    object-fit: contain;
  }
</style>
