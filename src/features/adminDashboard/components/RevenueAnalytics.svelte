<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\RevenueAnalytics.svelte -->
<script>
  import { onMount, afterUpdate } from 'svelte';
  
  export let revenueChartData = [];
  export let totalRevenue = 0;
  
  let revenueChart;
  let revenueCanvas;
  let isClient = false;

  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }

  function formatPercentage(value) {
    return `${Math.round(value)}%`;
  }

  function renderRevenueChart() {
    if (!revenueCanvas || !isClient) return;
    
    setTimeout(() => {
      if (!revenueCanvas) return;
      
      const ctx = revenueCanvas.getContext('2d');
      if (!ctx) return;

      const categories = revenueChartData.map(item => item.type);
      const revenueData = revenueChartData.map(item => item.revenue);
      const backgroundColors = revenueChartData.map(item => item.color);

      if (revenueChart) {
        revenueChart.destroy();
      }

      import('chart.js/auto').then(({ default: ChartJS }) => {
        revenueChart = new ChartJS(ctx, {
          type: 'doughnut',
          data: {
            labels: categories,
            datasets: [{
              data: revenueData,
              backgroundColor: backgroundColors,
              borderColor: '#ffffff',
              borderWidth: 1, // Thinner border
              hoverOffset: 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '85%', // Increased from '70%' to make it thinner
            plugins: {
              legend: {
                display: false
              },
              tooltip: {
                callbacks: {
                  label: (context) => {
                    const label = context.label || '';
                    const value = context.raw || 0;
                    const total = context.dataset.data.reduce((a, b) => a + b, 0);
                    const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                    return `${label}: ${formatCurrency(value)} (${percentage}%)`;
                  }
                }
              }
            }
          }
        });
      }).catch(err => {
        console.error('Error loading Chart.js:', err);
      });
    }, 100);
  }

  onMount(() => {
    isClient = true;
    if (revenueChartData.length > 0) {
      setTimeout(() => {
        renderRevenueChart();
      }, 200);
    }
  });

  afterUpdate(() => {
    if (revenueChartData.length > 0 && isClient && revenueCanvas) {
      setTimeout(() => {
        renderRevenueChart();
      }, 300);
    }
  });
</script>

<div class="bg-white rounded-lg shadow-lg p-4 h-full">
  <div class="mb-2">
    <h3 class="text-base font-semibold text-gray-900">Revenue Analytics</h3>
  </div>
  
  <!-- Much smaller chart area -->
  <div class="relative mb-2" style="height: 120px;">
    {#if revenueChartData.length > 0}
      <canvas bind:this={revenueCanvas}></canvas>
    {:else}
      <div class="flex items-center justify-center h-full text-gray-500">
        <div class="text-center">
          <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <p class="mt-1 text-xs">No revenue data</p>
        </div>
      </div>
    {/if}
    
    <!-- Center Total Revenue Display -->
    {#if revenueChartData.length > 0}
      <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div class="text-center">
          <p class="text-sm font-bold text-gray-900">{formatCurrency(totalRevenue)}</p>
          <p class="text-xs text-gray-600">Total Revenue</p>
        </div>
      </div>
    {/if}
  </div>
  
  <!-- Compact Revenue Breakdown -->
  <div class="space-y-1">
    {#each revenueChartData as item}
      <div class="flex items-center justify-between p-2 bg-gray-50 rounded text-xs">
        <div class="flex items-center space-x-2">
          <div class="w-2 h-2 rounded-full" style="background-color: {item.color}"></div>
          <div>
            <p class="font-medium text-gray-900">{item.type}</p>
            <p class="text-gray-600">{formatCurrency(item.revenue)}</p>
          </div>
        </div>
        <div class="text-right">
          <p class="font-bold text-gray-900">{formatPercentage(item.percentage)}</p>
        </div>
      </div>
    {:else}
      <div class="text-center py-1 text-gray-500 text-xs">
        <p>No revenue data</p>
      </div>
    {/each}
  </div>
</div>