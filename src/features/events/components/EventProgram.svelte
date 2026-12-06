<script lang="ts">
  import type { AppEvent, ScheduleItem } from '$features/shared/types/event';

  export let event: AppEvent;

  // Get schedule data from event.schedule (array of ScheduleItem)
  $: scheduleData = Array.isArray(event.schedule) && event.schedule.length
    ? event.schedule as ScheduleItem[]
    : [];

  // Debug logging
  $: console.log('EventProgram debug:', {
    hasSchedule: !!event.schedule,
    scheduleData: scheduleData,
  });
</script>

<div class="space-y-6 bg-white rounded-2xl p-6 shadow-sm">
  {#if scheduleData.length}
    <div>
      <h2 class="text-xl font-semibold text-gray-900 mb-3">Schedule</h2>
      <div class="space-y-4">
        {#each scheduleData as daySchedule}
          <div>
            <h3 class="font-semibold text-gray-800 mb-2">{daySchedule.dayTitle}</h3>
            <div class="space-y-3">
              {#each daySchedule.slots as slot}
                <div class="border-l-4 border-green-500 pl-4 py-2">
                  <div class="flex justify-between">
                    <h4 class="font-medium text-gray-900">{slot.title}</h4>
                    <span class="text-gray-500 text-sm">{slot.time}</span>
                  </div>
                  {#if slot.description}
                    <p class="text-gray-600 text-sm mt-1">{slot.description}</p>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    </div>
  {:else}
    <div class="text-center py-8">
      <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
      <h3 class="mt-2 text-lg font-medium text-gray-900">No schedule available yet</h3>
      <p class="mt-1 text-gray-500">Check back later for the event schedule.</p>
    </div>
  {/if}
</div>