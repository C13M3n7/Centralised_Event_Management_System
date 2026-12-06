<!-- src/features/vendorDashboard/components/SalesChart.svelte -->
<script lang="ts">
    import { onMount } from 'svelte';
    import { Chart, registerables } from 'chart.js';
    import { colors } from '$features/shared/utils/chartStyles';
  
    export let salesData: { date: string; amount: number }[] = [];
    export let isMultiDay: boolean = false;
    export let isWeeklyView: boolean = false;
  
    let chart: Chart;
    let canvas: HTMLCanvasElement;
  
    onMount(() => {
      Chart.register(...registerables);
      renderChart();
      
      return () => {
        if (chart) chart.destroy();
      };
    });
  
    // Function to group data by week
    function groupDataByWeek(data: { date: string; amount: number }[]) {
      if (!data.length) return [];
      
      const weeklyData: { [weekKey: string]: number } = {};
      
      data.forEach(item => {
        const date = new Date(item.date);
        // Get the start of the week (Monday)
        const weekStart = new Date(date);
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1);
        weekStart.setDate(diff);
        
        // Create week key (YYYY-WW)
        const weekKey = `${weekStart.getFullYear()}-W${String(Math.ceil((weekStart.getDate() + 6 - weekStart.getDay()) / 7)).padStart(2, '0')}`;
        
        // Format for display: "Week of [Start Date]"
        const weekDisplay = `Week of ${weekStart.toLocaleDateString('en-MY', {
          month: 'short',
          day: 'numeric'
        })}`;
        
        if (!weeklyData[weekDisplay]) {
          weeklyData[weekDisplay] = 0;
        }
        weeklyData[weekDisplay] += item.amount;
      });
      
      // Convert to array and sort by date
      return Object.entries(weeklyData)
        .map(([week, amount]) => ({ date: week, amount }))
        .sort((a, b) => {
          const dateA = new Date(a.date.replace('Week of ', ''));
          const dateB = new Date(b.date.replace('Week of ', ''));
          return dateA.getTime() - dateB.getTime();
        });
    }
  
    function renderChart() {
      if (!canvas) return;
      
      // Use weekly data if weekly view is enabled
      const displayData = isWeeklyView ? groupDataByWeek(salesData) : salesData;
      
      const labels = displayData.map(item => {
        if (isWeeklyView) {
          return item.date;
        } else {
          const date = new Date(item.date);
          if (isMultiDay) {
            return date.toLocaleDateString('en-MY', { 
              weekday: 'short', 
              month: 'short', 
              day: 'numeric' 
            });
          } else {
            return date.toLocaleTimeString('en-MY', { 
              timeZone: 'Asia/Kuala_Lumpur',
              hour: '2-digit', 
              hour12: false
            }) + ':00';
          }
        }
      });
  
      const data = displayData.map(item => item.amount);
  
      if (chart) chart.destroy();
  
      chart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Sales Amount',
            data,
            backgroundColor: isWeeklyView ? colors.secondary : colors.primary,
            borderColor: isWeeklyView ? colors.secondaryDark : colors.primaryDark,
            borderWidth: 1,
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (context) => `RM${(context.raw as number)?.toFixed(2)}`,
                title: (context) => {
                  if (isWeeklyView) {
                    return displayData[context[0].dataIndex].date;
                  } else {
                    const item = salesData[context[0].dataIndex];
                    const date = new Date(item.date);
                    
                    if (isMultiDay) {
                      return date.toLocaleDateString('en-MY', { 
                        timeZone: 'Asia/Kuala_Lumpur',
                        weekday: 'long', 
                        year: 'numeric', 
                        month: 'long', 
                        day: 'numeric'
                      });
                    } else {
                      return date.toLocaleDateString('en-MY', { 
                        timeZone: 'Asia/Kuala_Lumpur',
                        weekday: 'long', 
                        year: 'numeric', 
                        month: 'long', 
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false
                      }) + ' MYT';
                    }
                  }
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                callback: (value) => `RM${value}`
              },
              title: {
                display: true,
                text: 'Sales Amount (RM)'
              }
            },
            x: {
              title: {
                display: true,
                text: isWeeklyView ? 'Weeks' : (isMultiDay ? 'Event Days (MYT)' : 'Time of Day (24h MYT)')
              }
            }
          }
        }
      });
    }
  
    $: if (salesData && canvas) {
      renderChart();
    }
  </script>
  
  <div class="h-full">
    <div class="h-96">
      <canvas bind:this={canvas}></canvas>
    </div>
  </div>