<script lang="ts">
  export let speed: number = 3; // sync with wave divider speed
</script>

<div class="absolute inset-0 pointer-events-none select-none overflow-hidden z-0">
  <div class="wave-sync-container" style={`animation-duration: ${speed}s;`}>
    <!-- Floating geometric shapes that sway with the wave -->
    <div class="shape shape-1"></div>
    <div class="shape shape-2"></div>
    <div class="shape shape-3"></div>
    <div class="shape shape-4"></div>
    <div class="shape shape-5"></div>
    <div class="shape shape-6"></div>
  </div>
</div>

<style>
  .wave-sync-container {
    position: absolute;
    inset: 0;
    animation: waveSway ease-in-out infinite alternate;
    will-change: transform;
  }

  .shape {
    position: absolute;
    opacity: 0.03;
    border: 2px solid currentColor;
    color: #84cc16;
  }

  .shape-1 {
    width: 200px;
    height: 200px;
    border-radius: 50%;
    top: 10%;
    left: 15%;
    animation: float1 8s ease-in-out infinite;
  }

  .shape-2 {
    width: 150px;
    height: 150px;
    top: 60%;
    right: 20%;
    clip-path: polygon(50% 0%, 100% 100%, 0% 100%);
    animation: float2 10s ease-in-out infinite;
  }

  .shape-3 {
    width: 180px;
    height: 180px;
    border-radius: 30%;
    bottom: 15%;
    left: 25%;
    animation: float3 12s ease-in-out infinite;
  }

  .shape-4 {
    width: 120px;
    height: 120px;
    top: 30%;
    right: 35%;
    transform: rotate(45deg);
    animation: float4 9s ease-in-out infinite;
  }

  .shape-5 {
    width: 160px;
    height: 160px;
    border-radius: 50%;
    top: 50%;
    left: 45%;
    animation: float5 11s ease-in-out infinite;
  }

  .shape-6 {
    width: 100px;
    height: 100px;
    bottom: 25%;
    right: 15%;
    clip-path: polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%);
    animation: float6 7s ease-in-out infinite;
  }

  @keyframes waveSway {
    0% {
      transform: translateX(-40px);
    }
    100% {
      transform: translateX(40px);
    }
  }

  @keyframes float1 {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(20px, -15px) rotate(5deg); }
  }

  @keyframes float2 {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(-15px, 20px) rotate(-8deg); }
  }

  @keyframes float3 {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(25px, 10px) rotate(10deg); }
  }

  @keyframes float4 {
    0%, 100% { transform: translate(0, 0) rotate(45deg); }
    50% { transform: translate(-20px, -10px) rotate(50deg); }
  }

  @keyframes float5 {
    0%, 100% { transform: translate(0, 0); }
    50% { transform: translate(15px, -20px); }
  }

  @keyframes float6 {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(-10px, 15px) rotate(-12deg); }
  }
</style>
