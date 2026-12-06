<!-- src/features/vendorDashboard/components/PieChart.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import ChartDataLabels from 'chartjs-plugin-datalabels';
  import { colors } from '$features/shared/utils/chartStyles';

  export let itemData: { name: string; quantity: number; percentage: number }[] = [];
  export let title: string = 'Items Sold Distribution';
  export let maxItemsToShow: number = 20; // Limit for very large datasets

  let chart: Chart;
  let canvas: HTMLCanvasElement;

  // Register Chart.js components and datalabels plugin
  onMount(() => {
    Chart.register(...registerables, ChartDataLabels);
    renderChart();
    
    return () => {
      if (chart) chart.destroy();
    };
  });

  // Enhanced color generation with better distribution
  function generateOptimizedColors(count: number): string[] {
    if (count <= 0) return [];
    
    const predefinedColors = [
      // Primary brand colors first
      colors.primary,
      colors.secondary,
      
      // Extended harmonious palette
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
      '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
      '#F8C471', '#82E0AA', '#F1948A', '#85C1E9', '#D7BDE2',
      '#F9E79F', '#ABEBC6', '#F5B7B1', '#AED6F1', '#E8DAEF'
    ];

    // Use predefined colors first
    if (count <= predefinedColors.length) {
      return predefinedColors.slice(0, count);
    }

    // Generate additional colors using multiple strategies
    const colorsList = [...predefinedColors];
    
    // Strategy 1: HSL with golden ratio for good distribution
    for (let i = predefinedColors.length; i < count; i++) {
      const hue = (i * 0.618033988749895 * 360) % 360;
      const saturation = 65 + (i % 3) * 10; // 65%, 75%, or 85%
      const lightness = 45 + (i % 2) * 15; // 45% or 60%
      
      colorsList.push(hslToHex(hue, saturation, lightness));
    }
    
    return colorsList.slice(0, count);
  }

  function hslToHex(h: number, s: number, l: number): string {
    h /= 360;
    s /= 100;
    l /= 100;
    
    let r, g, b;
    
    if (s === 0) {
      r = g = b = l; // achromatic
    } else {
      const hue2rgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    
    const toHex = (x: number) => {
      const hex = Math.round(x * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  // Limit data for very large datasets to maintain readability
  function getDisplayData() {
    if (itemData.length <= maxItemsToShow) {
      return itemData;
    }
    
    // Show top N-1 items and group the rest as "Others"
    const topItems = itemData.slice(0, maxItemsToShow - 1);
    const otherItems = itemData.slice(maxItemsToShow - 1);
    
    const otherTotal = otherItems.reduce((sum, item) => sum + item.quantity, 0);
    const otherPercentage = otherItems.reduce((sum, item) => sum + item.percentage, 0);
    
    return [
      ...topItems,
      {
        name: `Other (${otherItems.length} items)`,
        quantity: otherTotal,
        percentage: Math.round(otherPercentage)
      }
    ];
  }

  function renderChart() {
    if (!canvas || itemData.length === 0) return;
    
    const displayData = getDisplayData();
    const labels = displayData.map(item => item.name);
    const quantities = displayData.map(item => item.quantity);
    const percentages = displayData.map(item => item.percentage);

    // Generate optimized colors
    const backgroundColors = generateOptimizedColors(displayData.length);

    if (chart) chart.destroy();

    chart = new Chart(canvas, {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data: quantities,
          backgroundColor: backgroundColors,
          borderColor: '#ffffff',
          borderWidth: 2,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              boxWidth: 12,
              padding: 15,
              font: {
                size: 11
              },
              usePointStyle: true
            }
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                const label = context.label || '';
                const value = context.raw as number;
                const percentage = percentages[context.dataIndex];
                return `${label}: ${value} items (${percentage}%)`;
              }
            }
          },
          title: {
            display: true,
            text: title,
            font: {
              size: 14
            }
          },
          datalabels: {
            formatter: (value, context) => {
              const percentage = percentages[context.dataIndex];
              return percentage > 0 ? `${percentage}%` : '';
            },
            color: '#fff',
            font: {
              size: 12,
              weight: 'bold'
            },
            textAlign: 'center',
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            borderRadius: 3,
            padding: 4
          }
        }
      }
    });
  }

  $: if (itemData && canvas) {
    renderChart();
  }
</script>

<div class="bg-white rounded-lg shadow p-4 h-full">
  <div class="flex justify-between items-center mb-4">
    <h3 class="font-medium text-lg">{title}</h3>
    {#if itemData.length > 0}
      <div class="text-sm text-gray-500">
        {itemData.length} {itemData.length === 1 ? 'item' : 'items'}
        {#if itemData.length > maxItemsToShow}
          (showing top {maxItemsToShow - 1})
        {/if}
      </div>
    {/if}
  </div>
  <div class="h-96">
    {#if itemData.length > 0}
      <canvas bind:this={canvas}></canvas>
    {:else}
      <div class="flex items-center justify-center h-full text-gray-500">
        No item data available
      </div>
    {/if}
  </div>
</div>