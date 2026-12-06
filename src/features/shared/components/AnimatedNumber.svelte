<!-- src/features/shared/components/AnimatedNumber.svelte -->
<script lang="ts">
  import { tweened } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { onMount } from 'svelte';
  
  export let value: number;
  export let duration: number = 1000;
  
  const number = tweened(0, {
    duration,
    easing: cubicOut
  });
  
  // Reset and animate when value changes
  $: if (value !== undefined) {
    number.set(0, { duration: 0 }).then(() => {
      number.set(value);
    });
  }
  
  onMount(() => {
    number.set(value);
  });
</script>

<span>{$number.toFixed(0)}</span>