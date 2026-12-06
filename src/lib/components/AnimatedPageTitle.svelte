<script lang="ts">
  import { onMount } from 'svelte';
  
  export let title: string = 'EVENTS';
  export let subtitle: string = '';
  
  let titleElement: HTMLHeadingElement;
  let mouseX = 0;
  let mouseY = 0;
  let targetX = 0;
  let targetY = 0;
  let isFirstEnter = true;
  
  onMount(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const rect = titleElement?.getBoundingClientRect();
      if (rect) {
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        // Calculate distance from center with increased sensitivity
        targetX = (e.clientX - centerX) / 25;
        targetY = (e.clientY - centerY) / 25;
      }
      
      isFirstEnter = false;
    };
    
    // Smooth animation loop with slower easing for more visible movement
    const animate = () => {
      mouseX += (targetX - mouseX) * 0.05;
      mouseY += (targetY - mouseY) * 0.05;
      requestAnimationFrame(animate);
    };
    
    window.addEventListener('mousemove', handleMouseMove);
    animate();
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  });
</script>

<div class="animated-title-container">
  <h1 
    bind:this={titleElement}
    class="animated-title"
    class:first-enter={isFirstEnter}
    style="transform: translate({mouseX}px, {mouseY}px);"
  >
    {title}
  </h1>
  {#if subtitle}
    <p class="animated-subtitle">{subtitle}</p>
  {/if}
</div>

<style>
  .animated-title-container {
    position: relative;
    margin-bottom: 0.5rem;
    margin-top: -1rem;
    padding: 0.5rem 0;
    overflow: hidden;
    text-align: center;
  }
  
  .animated-title {
    font-size: clamp(3rem, 12vw, 8rem);
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: -0.02em;
    color: #171717;
    line-height: 0.9;
    margin: 0;
    padding: 0;
    transition: transform 0.2s ease-out;
    will-change: transform;
    user-select: none;
    display: inline-block;
  }
  
  .animated-title.first-enter {
    animation: titleEnter 1s ease-out;
  }
  
  @keyframes titleEnter {
    from {
      opacity: 0;
      transform: translateY(50px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  .animated-subtitle {
    font-size: 1rem;
    color: #737373;
    margin-top: 0.5rem;
    text-transform: uppercase;
    letter-spacing: 0.2em;
    font-weight: 600;
    text-align: center;
  }
  
  @media (max-width: 768px) {
    .animated-title {
      font-size: clamp(2.5rem, 10vw, 4rem);
    }
  }
</style>
