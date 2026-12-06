<script lang="ts">
  import { onMount } from 'svelte';

  export let fillColor: string = '#000000';
  export const tracerColor: string = '#84cc16'; // lime-500
  export const tracerWidth: number = 8;
  export let speed: number = 3; // seconds per loop
  export let glow: boolean = true;

  let pathElement: SVGPathElement;
  let pathLength: number = 0;
  let dashSegment: number = 0;

  onMount(() => {
    if (pathElement) {
      pathLength = pathElement.getTotalLength();
      dashSegment = Math.max(120, pathLength * 0.5); // 50% visible tracer segment (covers both ends)
    }
  });
</script>

<div class="relative -mb-1 overflow-hidden">
  <svg class="w-[150%] h-24 md:h-28 wave-sway-svg -ml-[25%]" viewBox="0 0 1440 120" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" style={`animation-duration: ${speed}s;`}>
    <defs>
      {#if glow}
        <filter id="wave-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      {/if}
    </defs>

    <!-- Static wave fill -->
    <path d="M0,60 Q360,110 720,60 Q1080,10 1440,60 L1440,120 L0,120 Z" fill={fillColor} />
    
    <!-- Animated tracer line with larger offset above the wave -->
    <path
      bind:this={pathElement}
      d="M0,30 Q360,80 720,30 T1440,30"
      fill="none"
      stroke="#84cc16"
      stroke-width="6"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="wave-tracer"
      style="
        --path-length: 3044.6162109375;
        --dash-segment: 258.9232421875;
        --dash-gap: 1455.69296875;
        filter: url(#wave-glow);
        animation-duration: 6s;
      "
    />
  </svg>
</div>

<style>
  .wave-sway-svg {
    animation: waveDividerSway ease-in-out infinite alternate;
    will-change: transform;
  }

  .wave-tracer {
    stroke-dasharray: var(--dash-segment, 180) var(--dash-gap, 1820);
    stroke-dashoffset: var(--path-length, 2000);
    animation: waveSwim ease-in-out infinite alternate-reverse;
    will-change: stroke-dashoffset;
  }

  @keyframes waveDividerSway {
    0% {
      transform: translateX(-40px);
    }
    100% {
      transform: translateX(40px);
    }
  }

  @keyframes waveSwim {
    0% {
      stroke-dashoffset: var(--path-length, 2000);
    }
    100% {
      stroke-dashoffset: 0;
    }
  }
</style>
