<script lang="ts">
  import EventTabs from './EventTabs.svelte';
  import { goto } from '$app/navigation';
  import type { AppEvent } from '$features/shared/types/event';
  import ImageWithFallback from '$lib/components/ImageWithFallback.svelte';
    import type { EventTab } from '$features/events/types/tab'; // or from EventTabs.svelte
    let activeTab: EventTab = 'about';

  export let event: AppEvent = {
    id: '',
    title: '',
    description: '',
    imageUrl: '',
    price: 0,
    eventType: 'free',
    category: 'festival',
    shortDescription: '',
    speakers: [],
    socialMedia: {},
    performers: [],
    schedule: [],
    faqs: [],
    location: '',
    locationName: '',
    organizer: '',
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    expectedAttendees: 0,
    tags: [],
    isFeatured: false,
    termsAgreed: false,
    videoUrl: '',
    layoutImageUrl: '',
    venueMapUrl: '',
    eventBriefUrl: '',
    pricingTiers: [],
    ageRestriction: '',
    genres: [],
    createdAt: '',
  };

  function navigateToPayment() {
    const price = event.price ? event.price.toString() : '0';
    const cleanPrice = price.replace(/\D/g, '');
    goto(`/ticket-payment?event=${encodeURIComponent(event.title)}&type=${event.category}&price=${cleanPrice}`);
  }

  $: locationNameComputed =
    event.locationName ||
    (typeof event.location === 'string' ? event.location : 'Location not specified');
</script>

<main class="max-w-[600px] mx-auto pb-20">
  <div class="sticky top-0 z-10 px-4 py-3 bg-white/80 backdrop-blur">
    <a href="/events" class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white text-sky-800 shadow-md" aria-label="Back">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path stroke="currentColor" stroke-width="2" d="M15 19l-7-7 7-7" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </a>
  </div>
  <section class="relative">
    <ImageWithFallback 
      src={event.imageUrl ?? ''} 
      alt={event.title} 
      className="w-full h-[300px] md:h-[400px] object-cover block" 
    />
    <div class="absolute bottom-0 left-0 right-0 px-4 py-6 bg-gradient-to-t from-black/80 to-transparent text-white">
      <h1 class="text-2xl font-bold leading-snug m-0">{event.title}</h1>
      <p class="mt-1 text-base opacity-90">{locationNameComputed}</p>
    </div>
  </section>

  <EventTabs {event} {activeTab} />

  {#if !(event.eventType === 'free' || event.price === 0)}
    <div class="fixed bottom-0 left-0 right-0 px-4 py-4 bg-gradient-to-t from-white to-transparent flex justify-center">
      <button
        on:click={navigateToPayment} 
        class="bg-emerald-500 text-white rounded-full px-6 py-4 text-base font-semibold flex items-center gap-2 shadow-lg w-full max-w-[300px] justify-center"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5z" stroke="white" stroke-width="2" />
        </svg>
        Get Tickets
      </button>
    </div>
  {/if}
</main>