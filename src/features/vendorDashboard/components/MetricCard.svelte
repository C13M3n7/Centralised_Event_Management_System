<!-- src/features/vendorDashboard/components/MetricCard.svelte -->
<script lang="ts">
    export let title: string;
    export let value: string;
    export let icon: string;
  </script>
  
  <div class="bg-white rounded-lg shadow p-4 h-full">
    <div class="flex justify-between">
      <div>
        <p class="text-sm text-gray-500">{title}</p>
        <p class="text-2xl font-bold mt-1">{value}</p>
      </div>
      <div class="text-3xl">{icon}</div>
    </div>
  </div>