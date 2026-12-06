<script lang="ts">
  export let src: string;
  export let alt: string;
  export let fallback = 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/default_img.jpg?alt=media&token=93d1e35b-c9b6-4561-b8dd-78421be5638b';
  export let className = '';
  
  let errored = false;
  
  const handleError = () => {
    errored = true;
  };
</script>

<img
  {alt}
  on:error={handleError}
  class={className}
  src={errored ? fallback : src}
/>