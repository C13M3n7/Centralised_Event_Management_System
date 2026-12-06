<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import AnimatedPageTitle from '$lib/components/AnimatedPageTitle.svelte';

  const cityName = "Kuching";
  let userIdFromUrl = '';
  let isBackButtonLoading = false;
  
  // Typewriter effect state
  let typewriterText = '';
  const fullText = 'CREATING MOMENTS, CONNECTING COMMUNITIES';
  let charIndex = 0;
  let typewriterInterval;
  let isPaused = false;
  
  // Carousel state
  let currentSlide = 0;
  $: totalSlides = events2025.reduce((sum, event) => sum + event.images.length, 0);
  
  function nextSlide() {
    currentSlide = (currentSlide + 1) % totalSlides;
  }
  
  function previousSlide() {
    currentSlide = (currentSlide - 1 + totalSlides) % totalSlides;
  }
  
  // Auto-advance carousel
  import { onMount, onDestroy } from 'svelte';
  let intervalId;
  
  onMount(() => {
    // Start typewriter effect
    typewriterInterval = setInterval(() => {
      if (isPaused) return;
      
      if (charIndex < fullText.length) {
        typewriterText += fullText[charIndex];
        charIndex++;
      } else {
        // Pause, then reset
        isPaused = true;
        setTimeout(() => {
          typewriterText = '';
          charIndex = 0;
          isPaused = false;
        }, 3000);
      }
    }, 100);
    
    // Start carousel
    intervalId = setInterval(() => {
      nextSlide();
    }, 5000); // Change slide every 5 seconds
    
    // Keyboard navigation
    const handleKeyboard = (e) => {
      if (e.key === 'ArrowLeft') {
        previousSlide();
      } else if (e.key === 'ArrowRight') {
        nextSlide();
      }
    };
    
    window.addEventListener('keydown', handleKeyboard);
    
    return () => {
      window.removeEventListener('keydown', handleKeyboard);
    };
  });
  
  onDestroy(() => {
    if (intervalId) clearInterval(intervalId);
    if (typewriterInterval) clearInterval(typewriterInterval);
  });

  // Extract userId from URL
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    }
  }

  const aboutDescription = `City Services Sdn Bhd is the premier event organizer for ${cityName}, dedicated to creating memorable experiences that bring communities together. Since our founding in 2010, we've successfully organized over 200 events ranging from music concerts and food festivals to professional conferences and community workshops.`;

  const contactInfo = {
    phone: "013-300 1881",
    email: "inquiry@cityservices.care",
    instagram: "https://www.instagram.com/cityservicesevents",
    facebook: "https://www.facebook.com/profile.php?id=61557570742411"
  };

  const socialIcons = {
    phone: `<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>`,
    email: `<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>`,
    instagram: `<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>`,
    facebook: `<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>`
  };

  const events2025 = [
    {
      name: "Guinness St Patrick's Day Tour",
      date: "March 2025",
      description: "Our Day to Remember across Sarawak",
      images: [
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FSt%20Patrick's%20Day%2Fst%20patrick.jpg?alt=media&token=42bef8ef-7f38-466e-bb50-abf63ba0226c",
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FSt%20Patrick's%20Day%2Fst%20patrick%202.jpg?alt=media&token=bf37994a-45f3-493f-8793-7f8905fc0896"
      ]
    },
    {
      name: "Harvest Fusion Festival 2025",
      date: "May 28-31, 2025",
      description: "A celebration of culture and community",
      images: [
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FHarvest%20Fusion%20Festival%23%2Fhff20251.jpg?alt=media&token=d2537a5a-f028-4745-b953-6ce579617fe3",
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FHarvest%20Fusion%20Festival%23%2Fhff1.jpg?alt=media&token=8194d826-54e1-449b-8369-04f4c40ec35b"
      ]
    },
    {
      name: "Anchor Gawai Night Tour",
      date: "May 9 - June 13, 2025",
      description: "Bisi Anchor, Bisi Gawai - 8 stops across Sarawak",
      images: [
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FAnchor%20Gawai%20Night%2Fanchorstop8-1.jpg?alt=media&token=d62fb648-91af-41e8-b47b-4dd4603150a8",
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FAnchor%20Gawai%20Night%2Fanchorstop7.jpg?alt=media&token=cdcb6982-d3bb-4810-99a7-ecd49bf432b1"
      ]
    },
    {
      name: "Kuching Food Festival 2025",
      date: "July 25 - August 17, 2025",
      description: "Celebrating Kuching's culinary heritage",
      images: [
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FKch%20Festival%2Fpepsi_kchfest.jpg?alt=media&token=fc93f536-ccd5-4438-9fa2-e3208b4543d5",
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FKch%20Festival%2Fpepsi_kchfest2.jpg?alt=media&token=8ed5cd74-4db7-4f6e-9d5f-931929d6f446"
      ]
    },
    {
      name: "Sundown 2025",
      date: "September 25 - November 2, 2025",
      description: "Evening markets and entertainment across Kuching and Bintulu",
      images: [
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FThe%20Spring%20Sundown%2Fspring_sundown_vendor.jpg?alt=media&token=f235baf7-ce90-496c-aa10-ee004a64701a",
        "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FThe%20Spring%20Sundown%2Fspring_sundown_2.jpg?alt=media&token=25dce202-18e6-4243-920a-829ad5817b89"
      ]
    }
  ];

  const events = [
    {
      name: "St. Patrick's Day at Moonrise",
      link: "https://www.facebook.com/share/v/18gS3caT2Y/",
      image: "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/about%20us%2FstPatrickDayMoonrise.jpg?alt=media&token=69a39ba7-2d8b-4ffd-9687-e8120af2c240"
    },
    {
      name: "St. Patrick's Day at Recharge",
      link: "https://www.facebook.com/permalink.php?story_fbid=pfbid0ggQADdah6dFKpbYrXmdmMFV6iniztzLddvz6e7HYo8e28zBi8QeQDThNsTAqce7rl&id=61557570742411",
      image: "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/about%20us%2FstPatrickDayRecharge.jpg?alt=media&token=d877ad6b-fd6e-450d-b5ad-009758299d4f"
    },
    {
      name: "Borneo Craft Day at Waterfront",
      link: "https://www.facebook.com/permalink.php?story_fbid=pfbid04RT4w4QUQypzrGRqtVuHAzsvC518FkS58jfCbkCnFK274GwpmR9EjSYqEZ18Yk7tl&id=61557570742411",
      image: "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/about%20us%2FborneoCraftDayWaterfront.jpg?alt=media&token=715d332c-05b5-4079-8bac-35bbe09ae274"
    }
  ];

  const navigateBack = () => goto(`/user-dashboard/${userIdFromUrl}`);
</script>

<div class="p-8 bg-gray-50 min-h-screen">
  <div class="container mx-auto">
    <!-- Header Section -->
    <div class="mb-8 mt-20">
      <div class="flex items-center gap-6">
        <button
          on:click={async () => {
            isBackButtonLoading = true;
            try {
              await goto(`/user-dashboard/${userIdFromUrl}`);
            } finally {
              isBackButtonLoading = false;
            }
          }}
          disabled={isBackButtonLoading}
          class="inline-flex items-center justify-center bg-neutral-100 hover:bg-lime-500 hover:text-white transition-all duration-300 w-10 h-10 disabled:opacity-50 disabled:cursor-not-allowed group flex-shrink-0 p-2 -ml-2 rounded-full"
          aria-label="Go back to dashboard"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin w-6 h-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-700 group-hover:text-inherit transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        
        <div class="flex-1">
          <AnimatedPageTitle title="ABOUT US" subtitle="Creating Moments, Connecting Communities" />
        </div>
      </div>
    </div>
    
    <div class="space-y-12">

      <!-- About section -->
      <section class="space-y-8">
        <div class="text-center">
          <h3 class="text-3xl font-bold text-gray-900 mb-4">Who We Are</h3>
          <p class="text-gray-700 leading-relaxed max-w-3xl mx-auto text-xl">{aboutDescription}</p>
        </div>
      </section>

      <!-- Mission section -->
      <section>
        <h3 class="text-3xl font-bold text-gray-900 mb-10 text-center">Our Mission</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div class="group relative overflow-hidden rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-500">
            <div class="aspect-video overflow-hidden">
              <img 
                src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/about%20us%2FlocalCulture.jpg?alt=media&token=cd85d3cb-072d-4295-83c2-726b8d07a5c5" 
                alt="Local Culture" 
                class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
              />
              <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent"></div>
            </div>
            <div class="absolute bottom-0 left-0 right-0 p-6 text-white transform transition-transform duration-500 group-hover:translate-y-0">
              <div class="flex items-center gap-3 mb-3">
                <div class="w-10 h-10 bg-white/20 backdrop-blur-sm rounded-lg flex items-center justify-center">
                  <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path>
                  </svg>
                </div>
                <h4 class="font-bold text-xl">Empowering Local Culture</h4>
              </div>
              <p class="text-white/90 leading-relaxed">We spotlight local talent and tradition through curated experiences that celebrate our community's unique heritage and bring people together.</p>
            </div>
          </div>
          
          <div class="group relative overflow-hidden rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-500">
            <div class="aspect-video overflow-hidden">
              <img 
                src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/about%20us%2FcommunitySpirit.jpg?alt=media&token=c89b81a0-fd73-4641-a70f-b3a87140f900" 
                alt="Community Spirit" 
                class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
              />
              <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent"></div>
            </div>
            <div class="absolute bottom-0 left-0 right-0 p-6 text-white transform transition-transform duration-500 group-hover:translate-y-0">
              <div class="flex items-center gap-3 mb-3">
                <div class="w-10 h-10 bg-white/20 backdrop-blur-sm rounded-lg flex items-center justify-center">
                  <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path>
                  </svg>
                </div>
                <h4 class="font-bold text-xl">Building Community Spirit</h4>
              </div>
              <p class="text-white/90 leading-relaxed">Our events are platforms to unite people from all walks of life, fostering meaningful connections and creating shared experiences that last.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 2025 Event Highlights Carousel -->
      <section class="text-center">
        <h3 class="text-3xl font-bold text-gray-900 mb-3 animate-fade-in">
          <span class="bg-gradient-to-r from-lime-500 to-lime-600 bg-clip-text text-transparent">2025 Event Highlights</span>
        </h3>
        <p class="text-gray-600 mb-8 animate-fade-in">A year of unforgettable moments across Sarawak</p>
        
        <!-- Carousel Container -->
        <div class="relative overflow-hidden rounded-2xl shadow-2xl bg-white p-8">
          <!-- Images Display -->
          <div class="relative aspect-[16/10] mb-6">
            {#each events2025 as event, eventIndex}
              {#each event.images as image, imgIndex}
                {@const globalIndex = events2025.slice(0, eventIndex).reduce((sum, e) => sum + e.images.length, 0) + imgIndex}
                <div 
                  class="absolute inset-0 transition-all duration-700 ease-in-out"
                  style="opacity: {currentSlide === globalIndex ? '1' : '0'}; transform: scale({currentSlide === globalIndex ? '1' : '0.95'});"
                >
                  <img 
                    src={image} 
                    alt="{event.name} - Photo {imgIndex + 1}"
                    class="w-full h-full object-cover rounded-lg shadow-lg"
                  />
                  <!-- Event Info Overlay -->
                  <div class="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/50 to-transparent p-6 rounded-b-lg">
                    <h4 class="text-white text-2xl font-bold mb-1">{event.name}</h4>
                    <p class="text-white/90 text-sm mb-1">{event.date}</p>
                    <p class="text-white/75 text-xs italic">{event.description}</p>
                  </div>
                </div>
              {/each}
            {/each}
          </div>
          
          <!-- Navigation Arrows -->
          <button 
            on:click={previousSlide}
            class="absolute left-4 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white text-gray-800 p-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-110 z-10"
            aria-label="Previous image"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button 
            on:click={nextSlide}
            class="absolute right-4 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white text-gray-800 p-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-110 z-10"
            aria-label="Next image"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
          
          <!-- Dots Indicator -->
          <div class="flex justify-center gap-2 flex-wrap">
            {#each events2025 as event, eventIndex}
              {#each event.images as _, imgIndex}
                {@const globalIndex = events2025.slice(0, eventIndex).reduce((sum, e) => sum + e.images.length, 0) + imgIndex}
                <button
                  on:click={() => currentSlide = globalIndex}
                  class="w-2.5 h-2.5 rounded-full transition-all duration-300 {currentSlide === globalIndex ? 'bg-lime-500 w-8' : 'bg-gray-300 hover:bg-gray-400'}"
                  aria-label="Go to image {globalIndex + 1}"
                ></button>
              {/each}
            {/each}
          </div>
          
          <!-- Image Counter -->
          <div class="text-center mt-4 text-gray-600 text-sm">
            {currentSlide + 1} / {totalSlides}
          </div>
        </div>
      </section>
      
      <!-- Call to Action -->
      <section class="bg-gradient-to-br from-white via-lime-100 to-lime-300 rounded-xl p-12 text-center text-gray-900 animate-fade-in-up shadow-2xl border-2 border-lime-200">
        <h3 class="text-3xl font-bold mb-4 animate-pulse-slow text-gray-900">Ready to Create Your Next Event?</h3>
        <p class="text-lg mb-8 text-gray-800">Let's work together to bring your vision to life</p>
        <div class="flex flex-col sm:flex-row gap-4 justify-center">
          <button 
            on:click={() => goto(`/user-dashboard/${userIdFromUrl}/events`)}
            class="bg-lime-600 text-white px-8 py-3 rounded-full font-semibold hover:bg-lime-700 hover:scale-110 transition-all duration-300 shadow-lg hover:shadow-2xl"
          >
            View Upcoming Events
          </button>
          <button 
            on:click={async () => {
              await goto(`/user-dashboard/${userIdFromUrl}`);
              setTimeout(() => {
                const feedbackSection = document.getElementById('share-feedback');
                if (feedbackSection) {
                  feedbackSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }, 300);
            }}
            class="bg-transparent border-2 border-lime-600 text-lime-700 px-8 py-3 rounded-full font-semibold hover:bg-lime-600 hover:text-white hover:scale-110 transition-all duration-300"
          >
            Contact Us
          </button>
        </div>
      </section>
    </div>
  </div>
</div>

<style>
  @keyframes blink {
    0%, 49% {
      opacity: 1;
    }
    50%, 100% {
      opacity: 0;
    }
  }

  @keyframes fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes slide-up {
    from {
      opacity: 0;
      transform: translateY(30px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes slide-right {
    from {
      opacity: 0;
      transform: translateX(-30px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  @keyframes slide-left {
    from {
      opacity: 0;
      transform: translateX(30px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  @keyframes fade-in-up {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes bounce-slow {
    0%, 100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-10px);
    }
  }

  @keyframes pulse-slow {
    0%, 100% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.05);
    }
  }

  .animate-fade-in {
    animation: fade-in 0.8s ease-out;
  }

  .animate-fade-in-up {
    animation: fade-in-up 1s ease-out;
  }

  .animate-pulse-slow {
    animation: pulse-slow 3s ease-in-out infinite;
  }
</style>