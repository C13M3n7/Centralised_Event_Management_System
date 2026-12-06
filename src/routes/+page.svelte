<!-- src\routes\+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import AnimatedNumber from '$features/shared/components/AnimatedNumber.svelte';
  import { auth, db } from '$lib/firebase';
  import { getDoc, doc as firestoreDoc, collectionGroup, query, where, getDocs } from 'firebase/firestore';
  // import VendorRegistrationForm from '$features/vendor-auth/components/VendorRegistrationForm.svelte'
  import { getFeaturedEvents, getPastEvents, getActiveEvents } from '$features/events/services/eventService';
  import {showNotification} from '$lib/stores/notification';
  import VendorRegistrationFlow from '$features/vendor-auth/components/VendorRegistrationFlow.svelte';
  import { vendorLookupService } from '$features/vendor-auth/services/vendorLookupService';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import { EmailService } from '$features/authentication/services/emailService';
  import WaveDivider from '$lib/components/WaveDivider.svelte';
  import WaveSyncBackground from '$lib/components/WaveSyncBackground.svelte';
  import Header from '$features/shared/components/Header.svelte';
  import TabbedNavigation from '$features/shared/components/TabbedNavigation.svelte';
  import PhotoGallery from '$features/shared/components/PhotoGallery.svelte';
  import BadgeShowcase from '$features/shared/components/BadgeShowcase.svelte';
  import ShareButtons from '$features/shared/components/ShareButtons.svelte';

  let heroLoaded = false;
  let enableMotion = true;
  let prefersReducedMotion = false;
  let isFinePointer = true;
  let scrolled = false;
  let showScrollIndicator = true;
  let heroVideoUrl: string = 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/homepage%20video.MOV?alt=media&token=fee29069-d27c-468f-991a-1f99b3533c9f';
  let videoLoaded = false;
  let activeSection: string = 'hero';
  let videoElement: HTMLVideoElement;
  let isVideoMuted = true;
  let featuredVisible = false;
  let aboutVisible = false;
  let statsVisible = false;
  let pastEventsVisible = false;
  let testimonialsVisible = false;
  let vendorSectionVisible = false;
  let contactVisible = false;
  let scrollContainer: HTMLElement | null = null;
  let activeDotIndex = 0;
  let user: any = null;
  
  // Mouse drag scrolling variables
  let isDragging = false;
  let startX = 0;
  let scrollLeft = 0;
  let userId = '';
  let combinedFeaturedEvents: any[] = [];
  let pastEvents: any[] = [];
  let homepageError = '';
  let checkingRole = true;
  let testimonials: any[] = [];
  let testimonialsLoading = true;
  
  // Sponsor logos - add your Firebase Storage URLs here. Entries without a logo will be skipped.
  let sponsors = [
    { id: 1, name: 'Sponsor 1', logo: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/sponsors%2FAnchor2.png?alt=media&token=95ad86c3-33c7-487c-a6ec-5532011da19e' },
    { id: 2, name: 'Sponsor 2', logo: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/sponsors%2Fkelso.Exclusivity-removebg-preview.png?alt=media&token=dc0e93c7-efa8-400f-bff0-a9cae28e58f9' },
    { id: 3, name: 'Sponsor 3', logo: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/sponsors%2FGuinness.png?alt=media&token=ebc09e88-1671-4e53-b428-1bad10dce033' },
    { id: 4, name: 'Sponsor 4', logo: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/sponsors%2FONIDigitalSolution.jpg?alt=media&token=f092e4fd-c465-4a07-bb45-c7057f235e77' },
    { id: 5, name: 'Sponsor 5', logo: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/sponsors%2FPepsi.jpg?alt=media&token=11693fbc-e888-49c7-9cbb-830614a01e8f' },
    { id: 6, name: 'Sponsor 6', logo: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/sponsors%2FTiger.jpg?alt=media&token=5361ab10-eebc-4717-ab50-9160bd5b846b' },
    { id: 7, name: 'Sponsor 7', logo: '' }
  ].filter(sponsor => sponsor.logo && sponsor.logo.trim() !== '');
  let showVendorForm = false;
  let events = [];
  let isLoading = true;
  let vendorCheckLoading = false;
  let isGrabTicketLoading = false;
  let isViewAllEventsLoading = false;
  let isLearnMoreLoading = false;
  let isViewPastEventsLoading = false;
  let isApplyVendorLoading = false;
  let isSendMessageLoading = false;
  let loadingEventCard = false;
  let loadingEventId = '';
  // Hero parallax
  let parallaxX = 0;
  let parallaxY = 0;
  
  // Trending events parallax and splash effect
  let trendingScrollY = 0;
  let trendingParallaxOffset = 0;
  
  // Category hover state
  let hoveredCategory = 'music'; // Default to first category
  let clickedCategory: string | null = null; // Track which category was clicked on mobile
  
  // Contact form state
  let contactName = '';
  let contactEmail = '';
  let contactMessage = '';
  let isSubmittingContact = false;
  let contactSubmitSuccess = false;
  let isSupportCenterLoading = false;

  // Newsletter form state
  let newsletterEmail = '';
  let isSubmittingNewsletter = false;
  let newsletterSuccess = false;
  let newsletterError = '';
  
  // Event Journey state
  let userEventJourney: any[] = [];
  let eventJourneyVisible = false;
  let isLoadingJourney = false;
  let activeEventTab = 'active'; // 'active', 'history', 'orders'
  
  // Past events scroll container for centering
  let pastEventsScrollContainer: HTMLElement | null = null;
  
  // Tabbed navigation configuration
  $: eventTabs = [
    { id: 'active', label: 'Active Events', count: userStats.upcomingEvents },
    { id: 'history', label: 'Event History', count: userStats.eventsAttended },
    { id: 'orders', label: 'Orders', count: userStats.ordersPlaced }
  ];
  
  // Refetch data when tab changes
  $: if (activeEventTab && user) {
    fetchUserEventJourney();
  }
  
  // User stats state
  let userStats = {
    eventsAttended: 0,
    ordersPlaced: 0,
    loyaltyPoints: 0,
    upcomingEvents: 0
  };
  let isLoadingStats = false;
  
  // Recommendations state
  let recommendedEvents: any[] = [];
  let isLoadingRecommendations = false;
  let recommendationsVisible = false;

  // Prevent body scroll when modal is open
  $: if (typeof document !== 'undefined') {
    if (showVendorForm) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
  }
  
  // Handle contact form submission
  async function handleContactSubmit(event: Event) {
    event.preventDefault();
    
    // Basic validation
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    isSubmittingContact = true;

    try {
      // Save to feedback API first
      const feedbackResponse = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'contact',
          feedback: contactMessage.trim(),
          email: contactEmail.trim(),
          contactName: contactName.trim(),
          page: window.location.pathname,
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString()
        })
      });

      if (!feedbackResponse.ok) {
        throw new Error('Failed to save contact message');
      }

      // Also send email using EmailService
      await EmailService.sendContactMessage({
        name: contactName.trim(),
        email: contactEmail.trim(),
        message: contactMessage.trim()
      });
      
      // Show success message
      contactSubmitSuccess = true;
      toast.success('Message sent successfully! We\'ll get back to you within 24 hours.');
      
      // Reset form after 3 seconds
      setTimeout(() => {
        contactSubmitSuccess = false;
        contactName = '';
        contactEmail = '';
        contactMessage = '';
      }, 3000);
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message. Please try again or contact us directly at teoje888@gmail.com');
    } finally {
      isSubmittingContact = false;
    }
  }

  // Handle newsletter submission
  async function handleNewsletterSubmit() {
    newsletterError = '';
    newsletterSuccess = false;
    
    if (!newsletterEmail.trim()) {
      newsletterError = 'Please enter your email address';
      return;
    }

    isSubmittingNewsletter = true;

    try {
      // Here you could integrate with a newsletter service (Mailchimp, SendGrid, etc.)
      // For now, we'll use Firebase Firestore to store newsletter signups
      const { addDoc, collection } = await import('firebase/firestore');
      const { db } = await import('$lib/firebase');
      
      await addDoc(collection(db, 'newsletter_subscribers'), {
        email: newsletterEmail.trim(),
        subscribedAt: new Date().toISOString(),
        source: 'homepage'
      });
      
      newsletterSuccess = true;
      toast.success('Thanks for subscribing! Check your email for confirmation.');
      
      setTimeout(() => {
        newsletterEmail = '';
        newsletterSuccess = false;
      }, 5000);
    } catch (error) {
      console.error('Newsletter signup error:', error);
      newsletterError = 'Failed to subscribe. Please try again.';
      toast.error('Failed to subscribe. Please try again.');
    } finally {
      isSubmittingNewsletter = false;
    }
  }
  
  // Fetch user's event journey (attended events)
  async function fetchUserEventJourney() {
    if (!user) return;
    
    isLoadingJourney = true;
    try {
      const { collection, query, where, getDocs, orderBy, limit } = await import('firebase/firestore');
      
      // Query user's ticket purchases based on active tab
      let ticketsQuery;
      
      if (activeEventTab === 'active') {
        // Fetch valid/unused tickets for upcoming events
        ticketsQuery = query(
          collection(db, 'tickets'),
          where('userId', '==', user.uid),
          where('status', '==', 'valid'),
          orderBy('purchaseDate', 'desc'),
          limit(6)
        );
      } else if (activeEventTab === 'history') {
        // Fetch used tickets for past events
        ticketsQuery = query(
          collection(db, 'tickets'),
          where('userId', '==', user.uid),
          where('status', '==', 'used'),
          orderBy('usedAt', 'desc'),
          limit(6)
        );
      } else {
        // For orders tab, we'll handle differently
        isLoadingJourney = false;
        return;
      }
      
      const ticketsSnapshot = await getDocs(ticketsQuery);
      const eventIds = new Set<string>();
      const ticketData: any[] = [];
      
      ticketsSnapshot.forEach(doc => {
        const data = doc.data();
        if (data.eventId && !eventIds.has(data.eventId)) {
          eventIds.add(data.eventId);
          ticketData.push({
            eventId: data.eventId,
            usedAt: data.usedAt,
            purchaseDate: data.purchaseDate,
            ticketType: data.ticketType || 'General Admission',
            status: data.status
          });
        }
      });
      
      // Fetch event details
      const journeyEvents = await Promise.all(
        ticketData.map(async (ticket) => {
          const eventDoc = await getDoc(firestoreDoc(db, 'events', ticket.eventId));
          if (eventDoc.exists()) {
            const eventData = eventDoc.data();
            return {
              id: eventDoc.id,
              ...eventData,
              attendedAt: ticket.usedAt || ticket.purchaseDate,
              ticketType: ticket.ticketType,
              status: ticket.status,
              // Add photo gallery if event has photos
              photos: eventData.photos || []
            };
          }
          return null;
        })
      );
      
      userEventJourney = journeyEvents.filter(e => e !== null);
    } catch (error) {
      console.error('Error fetching event journey:', error);
      userEventJourney = [];
    } finally {
      isLoadingJourney = false;
    }
  }
  
  // Fetch user statistics
  async function fetchUserStats() {
    if (!user) {
      userStats = { eventsAttended: 0, ordersPlaced: 0, loyaltyPoints: 0, upcomingEvents: 0 };
      return;
    }
    
    isLoadingStats = true;
    try {
      const { collection, query, where, getDocs, getDoc, doc } = await import('firebase/firestore');
      
      // Get events attended (used tickets)
      const usedTicketsQuery = query(
        collection(db, 'tickets'),
        where('userId', '==', user.uid),
        where('status', '==', 'used')
      );
      const usedTicketsSnapshot = await getDocs(usedTicketsQuery);
      const eventsAttended = new Set(usedTicketsSnapshot.docs.map(d => d.data().eventId)).size;
      
      // Get upcoming events (valid tickets)
      const upcomingTicketsQuery = query(
        collection(db, 'tickets'),
        where('userId', '==', user.uid),
        where('status', '==', 'valid')
      );
      const upcomingTicketsSnapshot = await getDocs(upcomingTicketsQuery);
      const upcomingEvents = new Set(upcomingTicketsSnapshot.docs.map(d => d.data().eventId)).size;
      
      // Get orders placed
      const ordersQuery = query(
        collection(db, 'orders'),
        where('userId', '==', user.uid)
      );
      const ordersSnapshot = await getDocs(ordersQuery);
      const ordersPlaced = ordersSnapshot.size;
      
      // Get loyalty points from user document
      const userDoc = await getDoc(firestoreDoc(db, 'users', user.uid));
      const loyaltyPoints = userDoc.exists() ? (userDoc.data().loyaltyPoints || 0) : 0;
      
      userStats = {
        eventsAttended,
        ordersPlaced,
        loyaltyPoints,
        upcomingEvents
      };
    } catch (error) {
      console.error('Error fetching user stats:', error);
      userStats = { eventsAttended: 0, ordersPlaced: 0, loyaltyPoints: 0, upcomingEvents: 0 };
    } finally {
      isLoadingStats = false;
    }
  }
  
  // Fetch personalized recommendations based on user's event history
  async function fetchRecommendedEvents() {
    if (!user) return;
    
    isLoadingRecommendations = true;
    try {
      const { collection, query, where, getDocs, limit } = await import('firebase/firestore');
      
      // Get user's attended events to analyze preferences
      const usedTicketsQuery = query(
        collection(db, 'tickets'),
        where('userId', '==', user.uid),
        where('status', '==', 'used')
      );
      const usedTicketsSnapshot = await getDocs(usedTicketsQuery);
      
      // Extract categories and vendors from attended events
      const attendedEventIds = new Set<string>();
      const categories = new Map<string, number>();
      const vendors = new Map<string, number>();
      
      for (const ticketDoc of usedTicketsSnapshot.docs) {
        const ticketData = ticketDoc.data();
        attendedEventIds.add(ticketData.eventId);
        
        // Get event details
        const eventDoc = await getDoc(firestoreDoc(db, 'events', ticketData.eventId));
        if (eventDoc.exists()) {
          const eventData = eventDoc.data();
          
          // Count category occurrences
          if (eventData.category) {
            categories.set(eventData.category, (categories.get(eventData.category) || 0) + 1);
          }
          
          // Count vendor occurrences
          if (eventData.vendorId) {
            vendors.set(eventData.vendorId, (vendors.get(eventData.vendorId) || 0) + 1);
          }
        }
      }
      
      // Get all upcoming events
      const now = new Date();
      const eventsQuery = query(
        collection(db, 'events'),
        where('date', '>=', now.toISOString()),
        limit(20)
      );
      const eventsSnapshot = await getDocs(eventsQuery);
      
      // Score and filter events
      const scoredEvents = eventsSnapshot.docs
        .map(doc => {
          const eventData = doc.data();
          const eventId = doc.id;
          
          // Skip if user already has ticket
          if (attendedEventIds.has(eventId)) return null;
          
          let score = 0;
          
          // Category match (weight: 3)
          if (eventData.category && categories.has(eventData.category)) {
            score += categories.get(eventData.category)! * 3;
          }
          
          // Vendor match (weight: 2)
          if (eventData.vendorId && vendors.has(eventData.vendorId)) {
            score += vendors.get(eventData.vendorId)! * 2;
          }
          
          // Date recency bonus (weight: 1) - prefer events within 30 days
          const daysUntilEvent = (new Date(eventData.date).getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
          if (daysUntilEvent <= 30) {
            score += 1;
          }
          
          return {
            id: eventId,
            ...eventData,
            recommendationScore: score
          };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null && e.recommendationScore > 0)
        .sort((a, b) => b.recommendationScore - a.recommendationScore)
        .slice(0, 3); // Top 3 recommendations
      
      recommendedEvents = scoredEvents;
    } catch (error) {
      console.error('Error fetching recommendations:', error);
      recommendedEvents = [];
    } finally {
      isLoadingRecommendations = false;
    }
  }

  function handleScroll() {
    if (!scrollContainer) return;
    
    const cards = Array.from(scrollContainer.querySelectorAll('a'));
    const containerRect = scrollContainer.getBoundingClientRect();
    const containerCenter = containerRect.left + containerRect.width / 2;
    
    let closestCard = null;
    let smallestDistance = Infinity;
    
    cards.forEach((card, index) => {
      const cardRect = card.getBoundingClientRect();
      const cardCenter = cardRect.left + cardRect.width / 2;
      const distance = Math.abs(cardCenter - containerCenter);
      
      if (distance < smallestDistance) {
        smallestDistance = distance;
        closestCard = index;
      }
    });
    
    if (closestCard !== null && closestCard !== activeDotIndex) {
      activeDotIndex = closestCard;
    }
  }

  function scrollToCard(index: number) {
    if (!scrollContainer) return;
    
    const cards = Array.from(scrollContainer.querySelectorAll('a'));
    if (index >= 0 && index < cards.length) {
      const card = cards[index];
      const containerRect = scrollContainer.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      
      const scrollLeft = card.offsetLeft - (containerRect.width / 2) + (cardRect.width / 2);
      
      scrollContainer.scrollTo({
        left: scrollLeft,
        behavior: 'smooth'
      });
      
      activeDotIndex = index;
    }
  }
  
  // Mouse drag scrolling functions
  function handleMouseDown(e: MouseEvent) {
    if (!scrollContainer) return;
    isDragging = true;
    scrollContainer.style.cursor = 'grabbing';
    scrollContainer.style.userSelect = 'none';
    startX = e.pageX - scrollContainer.offsetLeft;
    scrollLeft = scrollContainer.scrollLeft;
  }
  
  function handleMouseLeave() {
    if (!scrollContainer) return;
    isDragging = false;
    scrollContainer.style.cursor = 'grab';
    scrollContainer.style.userSelect = 'auto';
  }
  
  function handleMouseUp() {
    if (!scrollContainer) return;
    isDragging = false;
    scrollContainer.style.cursor = 'grab';
    scrollContainer.style.userSelect = 'auto';
  }
  
  function handleMouseMove(e: MouseEvent) {
    if (!isDragging || !scrollContainer) return;
    e.preventDefault();
    const x = e.pageX - scrollContainer.offsetLeft;
    const walk = (x - startX) * 2; // Scroll speed multiplier
    scrollContainer.scrollLeft = scrollLeft - walk;
  }
  
  // Keyboard navigation for scroll container
  function handleKeyDown(e: KeyboardEvent) {
    if (!scrollContainer) return;
    
    const scrollAmount = 300; // Pixels to scroll per arrow key press
    
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollContainer.scrollBy({ left: -scrollAmount, behavior: 'smooth' });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollContainer.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  }

  // Load events on component mount
  onMount(async () => {
    // Ensure page starts at top for consistent header appearance
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    
    try {
      prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      isFinePointer = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: fine)').matches;
      enableMotion = !prefersReducedMotion && isFinePointer;
    } catch {}

    events = await getActiveEvents();
    isLoading = false;
    
    // Load testimonials from feedback API (contact messages only)
    try {
      const feedbackResponse = await fetch('/api/feedback');
      if (feedbackResponse.ok) {
        const data = await feedbackResponse.json();
        // Filter for contact messages only and get first 2
        const contactMessages = (data.feedback || [])
          .filter((msg: any) => msg.category === 'contact')
          .slice(0, 2)
          .map((msg: any, idx: number) => ({
            id: idx + 1,
            name: msg.contactName || 'Anonymous Customer',
            email: msg.email || 'Not provided',
            content: msg.feedback,
            timestamp: msg.timestamp
          }));
        testimonials = contactMessages;
      }
    } catch (error) {
      console.error('Error loading testimonials:', error);
      testimonials = [];
    } finally {
      testimonialsLoading = false;
    }
    
    // Check for vendor application parameters
    const urlParams = new URLSearchParams(window.location.search);
    const eventIdParam = urlParams.get('event');
    const actionParam = urlParams.get('action');
    
    if (actionParam === 'vendor-apply') {
      console.log('🎯 Auto-opening vendor application', eventIdParam ? `for event: ${eventIdParam}` : '(general application)');
      // Wait a moment for events to load, then open the vendor form
      setTimeout(() => {
        openVendorForm();
      }, 500);
    }
  });
  
  // Open vendor registration modal (or redirect if already vendor)
  async function openVendorForm() {
    console.log('Opening vendor form modal');
    
    // Prevent multiple clicks while checking
    if (vendorCheckLoading) return;
    
    // Check if user is logged in and handle role separation
    if (auth.currentUser) {
      vendorCheckLoading = true;
      isApplyVendorLoading = true;
      try {
        // Check if user is already a vendor
        const vendorInfo = await vendorLookupService.checkIfUserIsVendor(auth.currentUser.uid);
        if (vendorInfo) {
          console.log('🏪 Existing vendor detected, redirecting to vendor dashboard');
          toast.info('Redirecting to your vendor dashboard...');
          goto(`/vendor-dashboard/${vendorInfo.id}/events`);
          return;
        }

        // Check user role to determine if they can apply as vendor
        const userDoc = await getDoc(firestoreDoc(db, 'users', auth.currentUser.uid));
        if (userDoc.exists()) {
          const userData = userDoc.data();
          
          // Block admin accounts
          if (userData.role === 'admin' || userData.admin) {
            toast.error('Admin accounts cannot apply as vendors. Please create a separate vendor account.');
            return;
          }
          
          // Block event user accounts  
          if (userData.role === 'event' || userData.type === 'EVENT_REGISTRATION') {
            toast.error('Event user accounts cannot apply as vendors. Please create a separate vendor account or log out to create a new vendor account.');
            return;
          }
          
          // Block loyalty user accounts
          if (userData.loyaltyMember === true || userData.role === 'loyalty') {
            toast.error('Loyalty member accounts cannot apply as vendors. Please create a separate vendor account or log out to create a new vendor account.');
            return;
          }
          
          // Block non-vendor accounts that already have a role
          if (userData.role && userData.role !== 'vendor' && userData.role !== 'vendor-applicant') {
            toast.error('This is not a vendor account. Please log in with a unique vendor account or sign up a new account for vendor applications.');
            return;
          }
          
          // Allow only vendor and vendor-applicant roles
          if (userData.role !== 'vendor' && userData.role !== 'vendor-applicant') {
            toast.error('This is not a vendor account. Please log in with a unique vendor account or sign up a new account for vendor applications.');
            return;
          }
          
          // If user is vendor-applicant, check if profile is complete
          if (userData.role === 'vendor-applicant') {
            if (!userData.profileCompletedAt && !userData.profileComplete) {
              console.log('🔄 Vendor applicant detected, redirecting to complete profile');
              goto('/vendor-profile-setup');
              return;
            } else {
              console.log('✅ Vendor applicant with complete profile can proceed with application');
              // Allow them to continue with vendor application flow
              vendorCheckLoading = false;
              isApplyVendorLoading = false;
              showVendorForm = true;
              return;
            }
          }
        }
        
        // If user doesn't have conflicting roles, they can apply as vendor with current account
        console.log('✅ User can apply as vendor with current account');
      } catch (error) {
        console.error('Error checking user roles:', error);
        toast.error('Failed to check account compatibility');
      } finally {
        vendorCheckLoading = false;
        isApplyVendorLoading = false;
      }
    }
    
    // For unauthenticated users or users without conflicting roles, open the modal
    console.log('Opening vendor registration flow modal');
    showVendorForm = true;
  }
  
  // Close vendor registration modal
  function closeVendorForm() {
    showVendorForm = false;
  }

  // Handle event card click with loading
  // Track source for back button logic
  async function handleEventCardClick(eventId: string) {
    loadingEventCard = true;
    loadingEventId = eventId;
    // Store navigation source in sessionStorage
    sessionStorage.setItem('eventDetailsSource', 'home');
    try {
      await goto(`/events/${eventId}`);
    } finally {
      loadingEventCard = false;
      loadingEventId = '';
    }
  }

  // Handle category click for mobile - first click shows image, second click navigates
  function handleCategoryClick(event: MouseEvent, category: string, url: string) {
    // Check if this is a touch device (mobile)
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    
    if (isTouchDevice) {
      // If this category was already clicked (image is showing), navigate
      if (clickedCategory === category) {
        // Allow default link behavior (navigation)
        return;
      }
      
      // First click on mobile - prevent navigation and show image
      event.preventDefault();
      clickedCategory = category;
      hoveredCategory = category;
    }
    // On desktop with mouse, allow normal behavior (hover shows image, click navigates)
  }

  onMount(() => {
    setTimeout(() => heroLoaded = true, 300);
    
    // Fallback timeout to hide video loading indicator after 5 seconds
    setTimeout(() => {
      if (!videoLoaded) {
        console.log('Video loading timeout - forcing videoLoaded to true');
        videoLoaded = true;
      }
    }, 5000);

    // Center the past events scroll container
    setTimeout(() => {
      if (pastEventsScrollContainer) {
        const scrollWidth = pastEventsScrollContainer.scrollWidth;
        const clientWidth = pastEventsScrollContainer.clientWidth;
        const centerPosition = (scrollWidth - clientWidth) / 2;
        pastEventsScrollContainer.scrollLeft = centerPosition;
      }
    }, 100);

    // Always fetch event data for everyone
    Promise.all([
      getFeaturedEvents(3).then(events => {
        combinedFeaturedEvents = events;
        console.log('Featured events:', events);
      }),
      getPastEvents().then(events => {
        pastEvents = events;
        console.log('Past events:', events);
      })
    ]).catch(() => {
      homepageError = 'Failed to load events.';
    });

    // Admin/vendor redirect logic with loading overlay
    checkingRole = true;
    auth.onAuthStateChanged(async (u) => {
      user = u;
      userId = u?.uid || '';
      if (u) {
        // Try to get user document
        let userData: any = {};
        try {
          const userDoc = await getDoc(firestoreDoc(db, 'users', u.uid));
          userData = userDoc.exists() ? userDoc.data() : {};
          console.log('✅ User data loaded successfully:', userData);
        } catch (e) {
          console.error('❌ Error loading user data:', e);
          userData = {};
        }
        // Vendor: must have role === 'vendor'
        if (userData.role === 'vendor') {
          try {
            const vendorQuery = query(collectionGroup(db, 'vendors'), where('userId', '==', u.uid));
            const vendorSnap = await getDocs(vendorQuery);
            if (!vendorSnap.empty) {
              const vendorId = vendorSnap.docs[0].id;
              setTimeout(() => goto(`/vendor-dashboard/${vendorId}`), 300);
              return;
            }
          } catch (e) {
            // fallback below
          }
        }
        if (userData.role === 'admin' || userData.admin) {
          setTimeout(() => goto('/admin-dashboard'), 300);
          return;
        }
        // All other users (event/loyalty/regular) stay on homepage
      }
      // Unauthenticated users also stay on homepage
      checkingRole = false;
    });

    const observerOptions = { 
      threshold: 0.1,
      rootMargin: '0px 0px -100px 0px'
    };

    const featuredObserver = new IntersectionObserver((entries) => {
      featuredVisible = entries[0].isIntersecting;
    }, observerOptions);
    const aboutObserver = new IntersectionObserver((entries) => {
      aboutVisible = entries[0].isIntersecting;
    }, observerOptions);
    const statsObserver = new IntersectionObserver((entries) => {
      statsVisible = entries[0].isIntersecting;
    }, observerOptions);
    const pastEventsObserver = new IntersectionObserver((entries) => {
      pastEventsVisible = entries[0].isIntersecting;
    }, observerOptions);
    const testimonialsObserver = new IntersectionObserver((entries) => {
      testimonialsVisible = entries[0].isIntersecting;
    }, observerOptions);

    const vendorSectionObserver = new IntersectionObserver((entries) => {
      vendorSectionVisible = entries[0].isIntersecting;
    }, observerOptions);

    const contactObserver = new IntersectionObserver((entries) => {
      contactVisible = entries[0].isIntersecting;
    }, observerOptions);
    
    const eventJourneyObserver = new IntersectionObserver((entries) => {
      eventJourneyVisible = entries[0].isIntersecting;
    }, observerOptions);
    
    const recommendationsObserver = new IntersectionObserver((entries) => {
      recommendationsVisible = entries[0].isIntersecting;
    }, observerOptions);

    // Sticky header scroll state
    const updateScroll = () => { 
      scrolled = window.scrollY > 8;
      if (window.scrollY > 50) {
        showScrollIndicator = false;
      }
      updateTrendingParallax();
    };
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    updateScroll();

    const featuredElement = document.querySelector('#featured-events');
    const aboutElement = document.querySelector('#about-us');
    const statsElement = document.querySelector('#stats');
    const pastEventsElement = document.querySelector('#past-events');
    const testimonialsElement = document.querySelector('#testimonials');
    const vendorSectionElement = document.querySelector('#vendor-section');
    const contactElement = document.querySelector('#contact');
    const eventJourneyElement = document.querySelector('#event-journey');
    const recommendationsElement = document.querySelector('#recommendations');

    if (featuredElement) featuredObserver.observe(featuredElement);
    if (aboutElement) aboutObserver.observe(aboutElement);
    if (statsElement) statsObserver.observe(statsElement);
    if (pastEventsElement) pastEventsObserver.observe(pastEventsElement);
    if (testimonialsElement) testimonialsObserver.observe(testimonialsElement);
    if (vendorSectionElement) vendorSectionObserver.observe(vendorSectionElement);
    if (contactElement) contactObserver.observe(contactElement);
    if (eventJourneyElement) eventJourneyObserver.observe(eventJourneyElement);
    if (recommendationsElement) recommendationsObserver.observe(recommendationsElement);
    
    // Fetch user-specific data when authenticated
    auth.onAuthStateChanged((currentUser) => {
      if (currentUser) {
        fetchUserEventJourney();
        fetchUserStats();
        fetchRecommendedEvents();
      }
    });

    return () => {
      statsObserver.disconnect();
      pastEventsObserver.disconnect();
      featuredObserver.disconnect();
      aboutObserver.disconnect();
      testimonialsObserver.disconnect();
      vendorSectionObserver.disconnect();
      contactObserver.disconnect();
      eventJourneyObserver.disconnect();
      recommendationsObserver.disconnect();
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('scroll', updateTrendingParallax);
    };
  });

  function updateTrendingParallax() {
    const trendingSection = document.getElementById('featured-events');
    if (!trendingSection) return;
    
    const rect = trendingSection.getBoundingClientRect();
    const windowHeight = window.innerHeight;
    
    // Calculate scroll progress through the section
    // When section enters from bottom (rect.top = windowHeight), progress = 0
    // When section leaves from top (rect.bottom = 0), progress = 1
    const scrollProgress = Math.max(0, Math.min(1, 
      (windowHeight - rect.top) / (windowHeight + rect.height)
    ));
    
    // Create parallax offset that moves as you scroll
    trendingParallaxOffset = scrollProgress * 100 - 50; // Range: -50 to 50
    trendingScrollY = scrollProgress;
  }

  function updateActiveSection() {
    const sectionIds = ['featured-events','about-us','stats','past-events','testimonials','vendor-section','contact'];
    let current = 'hero';
    
    // Use viewport threshold (30% from top) for better section detection
    const threshold = window.innerHeight * 0.3;
    
    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      
      // Section is active when its top is above threshold and bottom is below it
      if (rect.top <= threshold && rect.bottom > threshold) {
        current = id;
        break;
      }
    }
    activeSection = current;
  }

  function handleHeroMouseMove(e: MouseEvent) {
    if (!enableMotion) return;
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;  // 0..1
    const y = (e.clientY - rect.top) / rect.height; // 0..1
    parallaxX = (x - 0.5) * 30; // px offset
    parallaxY = (y - 0.5) * 30; // px offset
  }

  // Featured card tilt
  let tiltStyles: Record<string, string> = {};
  function handleCardMove(e: MouseEvent, id: string) {
    if (!enableMotion) return;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width; // 0..1
    const py = (e.clientY - rect.top) / rect.height; // 0..1
    const rotX = (py - 0.5) * -10; // deg
    const rotY = (px - 0.5) * 10;  // deg
    tiltStyles[id] = `perspective(700px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
  }
  function resetCardTilt(id: string) {
    tiltStyles[id] = '';
  }
</script>

<svelte:head>
  <title>A Centralized Event Management System</title>
</svelte:head>
{#if checkingRole}
  <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
    <div class="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-lime-500 mb-6"></div>
    <div class="mt-6 text-lg font-medium text-gray-700 animate-pulse">Checking your account...</div>
  </div>
{/if}
<div class="min-h-screen text-gray-900 font-space-grotesk overflow-x-hidden">
  <!-- Unified Header: uses shared Header.svelte with homepage style -->
  <Header />

  <!-- Festival-style ticker ribbon -->
  <section id="ticker" class="sticky top-20 z-20 bg-gradient-to-r from-neutral-800 to-neutral-900 text-lime-400 overflow-hidden border-b border-lime-500/20">
    <div class="ticker-track">
      <div class="ticker-content">
        <span><span class="notranslate">City Services</span> Presents  ·  Live Events  ·  F&B  · 🎫 Ticketing  · </span>
        <span>✨ Seamless Check-ins  ·   Real-time Ordering  ·  Vendor Tools  · </span>
        <span><span class="notranslate">City Services</span> Presents  ·  Live Events · F&B  · 🎫 Ticketing  · </span>
        <span>✨ Seamless Check-ins  ·  Real-time Ordering  ·  Vendor Tools  · </span>
      </div>
      <div class="ticker-content" aria-hidden="true">
        <span><span class="notranslate">City Services</span> Presents  ·  Live Events  ·  F&B  ·  🎫 Ticketing  · </span>
        <span>✨ Seamless Check-ins  ·  Real-time Ordering  ·  Vendor Tools  · </span>
        <span class="notranslate">City Services</span> Presents  ·  Live Events  ·  F&B  ·  🎫 Ticketing  ·
        <span>✨ Seamless Check-ins  ·  Real-time Ordering  ·  Vendor Tools  · </span>
      </div>
    </div>
  </section>
  
  <!-- Hero Section -->
  <section class="relative overflow-hidden mt-20">
    {#if heroVideoUrl}
      <video
        bind:this={videoElement}
        class="w-full h-auto object-contain"
        src={heroVideoUrl}
        autoplay
        muted={isVideoMuted}
        loop
        playsinline
        preload="auto"
        aria-label="Background hero video"
        on:loadeddata={() => videoLoaded = true}
        on:canplay={() => videoLoaded = true}
        on:playing={() => videoLoaded = true}
        on:error={() => { videoLoaded = true; console.error('Video failed to load'); }}
      ></video>
    {/if}
    
    <!-- Video Loading Indicator -->
    {#if !videoLoaded}
      <div class="absolute inset-0 z-10 flex items-center justify-center bg-neutral-100/50 dark:bg-neutral-900/50 backdrop-blur-sm">
        <div class="flex flex-col items-center gap-4">
          <svg class="animate-spin w-12 h-12 text-lime-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p class="text-neutral-600 dark:text-neutral-400 text-sm font-medium">Loading video...</p>
        </div>
      </div>
    {/if}
    
    <div class="absolute inset-0 {videoLoaded ? 'bg-black/10' : 'bg-transparent'}" on:mousemove={handleHeroMouseMove} role="presentation" aria-hidden="true">
      {#if !videoLoaded}
      <!-- Animated floating shapes with varied patterns -->
      <div class="absolute inset-0 will-change-transform" style={`transform: translate3d(${parallaxX}px, ${parallaxY}px, 0); transition: ${enableMotion ? 'transform 40ms linear' : 'none'};`}>
        {#each Array(15) as _, i}
          <div 
            class="absolute rounded-full bg-lime-500 dark:bg-lime-400 opacity-10 dark:opacity-20"
            style={`
              width: ${Math.random() * 20 + 10}px;
              height: ${Math.random() * 20 + 10}px;
              top: ${Math.random() * 100}%;
              left: ${Math.random() * 100}%;
              animation: float ${Math.random() * 15 + 10}s linear infinite;
              animation-delay: ${Math.random() * 5}s;
              transform: translate(${Math.random() * 100 - 50}px, ${Math.random() * 100 - 50}px);
            `}
          ></div>
        {/each}
      </div>
      
      <!-- Animated geometric patterns (triangles, squares, lines) -->
      <div class="absolute inset-0 opacity-5 dark:opacity-10 overflow-hidden pointer-events-none">
        {#each Array(8) as _, i}
          <div 
            class="absolute bg-lime-500 dark:bg-lime-400"
            style={`
              width: ${Math.random() * 150 + 50}px;
              height: 2px;
              top: ${Math.random() * 100}%;
              left: ${Math.random() * 100}%;
              animation: slideHorizontal ${Math.random() * 25 + 20}s linear infinite;
              animation-delay: ${Math.random() * -15}s;
              transform: rotate(${Math.random() * 30 - 15}deg);
            `}
          ></div>
        {/each}
        {#each Array(6) as _, i}
          <div 
            class="absolute border-2 border-lime-500 dark:border-lime-400"
            style={`
              width: ${Math.random() * 80 + 40}px;
              height: ${Math.random() * 80 + 40}px;
              top: ${Math.random() * 100}%;
              left: ${Math.random() * 100}%;
              animation: rotateShape ${Math.random() * 30 + 20}s linear infinite;
              animation-delay: ${Math.random() * -10}s;
            `}
          ></div>
        {/each}
      </div>
      {/if}
    </div>
    
    <div class="relative z-10 h-full flex flex-col justify-center items-center text-center px-4">
      <!-- Hero content removed - clean video background -->
      
      <!-- Floating Audio Toggle Button -->
      {#if videoLoaded}
        <button
          on:click={() => {
            isVideoMuted = !isVideoMuted;
            if (videoElement) {
              if (!isVideoMuted) {
                videoElement.play().catch(() => {});
              }
            }
          }}
          class="fixed bottom-8 right-8 z-40 w-14 h-14 bg-white/90 backdrop-blur-sm rounded-full shadow-lg hover:shadow-xl transition-all duration-300 flex items-center justify-center group hover:scale-110"
          aria-label={isVideoMuted ? 'Unmute video' : 'Mute video'}
          transition:fly={{ x: 100, duration: 500, delay: 1000 }}
        >
          {#if isVideoMuted}
            <!-- Muted Icon -->
            <svg class="w-6 h-6 text-neutral-700 group-hover:text-lime-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"></path>
            </svg>
          {:else}
            <!-- Unmuted Icon -->
            <svg class="w-6 h-6 text-lime-500 group-hover:text-lime-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path>
            </svg>
          {/if}
        </button>
      {/if}
    </div>
  </section>

  <!-- Wave Divider -->
  <div class="relative -mt-2" aria-hidden="true">
    <svg viewBox="0 0 1440 100" preserveAspectRatio="none" class="w-full h-[80px] text-white">
      <path fill="currentColor" d="M0,32L48,42.7C96,53,192,75,288,85.3C384,96,480,96,576,90.7C672,85,768,75,864,69.3C960,64,1056,64,1152,69.3C1248,75,1344,85,1392,90.7L1440,96L1440,0L0,0Z"></path>
    </svg>
  </div>

  <!-- Featured Events Section - Full width background -->
  <section 
    id="featured-events" 
    class="relative overflow-hidden"
  >
    <!-- Animated splash background elements - Full width -->
    <div class="absolute inset-0 pointer-events-none overflow-hidden">
      <!-- Splash circles that move with scroll -->
      <div 
        class="absolute w-96 h-96 bg-lime-400/10 rounded-full blur-3xl"
        style="top: 10%; left: -10%; transform: translate({trendingParallaxOffset * 0.5}px, {trendingParallaxOffset * 0.3}px) scale({1 + trendingScrollY * 0.2}); transition: transform 0.3s ease-out;"
      ></div>
      <div 
        class="absolute w-80 h-80 bg-lime-500/15 rounded-full blur-3xl"
        style="top: 50%; right: -10%; transform: translate({-trendingParallaxOffset * 0.7}px, {-trendingParallaxOffset * 0.4}px) scale({1 + trendingScrollY * 0.15}); transition: transform 0.3s ease-out;"
      ></div>
      <div 
        class="absolute w-64 h-64 bg-neutral-900/5 rounded-full blur-2xl"
        style="bottom: 20%; left: 30%; transform: translate({trendingParallaxOffset * 0.3}px, {trendingParallaxOffset * 0.6}px) scale({1 + trendingScrollY * 0.25}); transition: transform 0.3s ease-out;"
      ></div>
      
      <!-- Animated dots pattern -->
      <div 
        class="absolute inset-0 opacity-20"
        style="transform: translateY({trendingParallaxOffset * 0.2}px); transition: transform 0.3s ease-out;"
      >
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="trending-dots" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="currentColor" class="text-lime-500" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#trending-dots)" />
        </svg>
      </div>
    </div>

    <!-- Content Container - Centered with max-width -->
    <div class="relative max-w-7xl mx-auto px-4">
      <div class="relative text-center mb-16">
      <div class="inline-block mb-4">
        <span class="text-sm uppercase tracking-[0.3em] font-bold text-lime-600 bg-lime-50 px-4 py-2 rounded-full">Upcoming Festivals & Events</span>
      </div>
      <h2 
        class={`text-5xl md:text-6xl font-black mb-6 transition-all duration-700 ${featuredVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        style="transform: translateY({featuredVisible ? -trendingParallaxOffset * 0.1 : 0}px); transition: transform 0.3s ease-out;"
      >
        Don't Miss Out
      </h2>
      <p 
        class={`text-lg text-gray-600 max-w-3xl mx-auto transition-all duration-700 delay-100 ${featuredVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        style="transform: translateY({featuredVisible ? -trendingParallaxOffset * 0.15 : 0}px); transition: transform 0.3s ease-out;"
      >
        Experience unforgettable moments. Discover our handpicked selection of upcoming events and secure your spot at the next celebration.
      </p>
    </div>
    
    <!-- Events Container - Full Width Display -->
    <div class="relative max-w-7xl mx-auto px-4">
      <div 
        id="events-grid" 
        class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
      >
        {#if homepageError}
          <div class="w-full text-red-500 text-center col-span-full">{homepageError}</div>
        {:else if combinedFeaturedEvents.length === 0}
          <div class="w-full text-gray-500 text-center col-span-full">No events found.</div>
        {:else}
          {#each combinedFeaturedEvents.slice(0, 3) as event, i}
            <button
              on:click={() => handleEventCardClick(event.id)}
              disabled={loadingEventCard}
              class="group relative w-full h-[550px] transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed text-left hover:scale-105 overflow-hidden {featuredVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-20'}"
              style="transition-delay: {i * 150}ms;"
            >
              {#if loadingEventCard && loadingEventId === event.id}
                <div class="absolute inset-0 bg-white/90 backdrop-blur-sm flex items-center justify-center z-20">
                  <div class="flex flex-col items-center gap-3">
                    <svg class="animate-spin h-8 w-8 text-lime-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span class="text-sm text-gray-600 font-medium">Loading event...</span>
                  </div>
                </div>
              {/if}
              
              <!-- Full Card Image Background -->
              <div class="absolute inset-0">
                <img 
                  src={event.imageUrl} 
                  alt={event.title} 
                  class="w-full h-full object-cover"
                />
                <!-- Dark gradient overlay for text readability -->
                <div class="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/80"></div>
              </div>
              
              <!-- Content Overlay -->
              <div class="relative h-full flex flex-col justify-between p-6">
                <!-- Top Section: Date Badge (Vertical Rectangle, White BG, Black Text) -->
                <div class="flex justify-start">
                  <div class="bg-white text-black shadow-lg px-4 py-3 text-center">
                    <div class="flex flex-col items-center">
                      <span class="text-xs font-bold uppercase tracking-wider mb-1">
                        {new Date(event.startDate).toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
                      </span>
                      <span class="text-3xl font-black leading-none">
                        {new Date(event.startDate).getDate()}
                      </span>
                    </div>
                  </div>
                </div>
                
                <!-- Bottom Section: Title, Description & CTA -->
                <div class="space-y-4">
                  <!-- Event Title -->
                  <h3 class="text-3xl md:text-4xl font-black uppercase tracking-wide text-white line-clamp-2 leading-tight">
                    {event.title}
                  </h3>
                  
                  <!-- Location -->
                  {#if event.locationName || event.location}
                  <div class="flex items-center text-sm text-white/90">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1.5 text-lime-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span class="truncate font-medium">{event.locationName || event.location}</span>
                  </div>
                  {/if}
                  
                  <!-- CTA Button - Only visible on hover -->
                  <div class="flex items-center justify-between pt-2 border-t-2 border-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <span class="text-lg font-bold uppercase tracking-wider text-white">View Event</span>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 transition-transform duration-300 group-hover:translate-x-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </div>
            </button>
          {/each}
        {/if}
      </div>
    </div>
    
    <div 
      class={`relative text-center mt-8 mb-12 transition-all duration-700 delay-300 ${featuredVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      style="transform: translateY({featuredVisible ? -trendingParallaxOffset * 0.2 : 0}px); transition: transform 0.3s ease-out;"
    >
      <button
        on:click={async () => {
          isViewAllEventsLoading = true;
          try {
            await new Promise(resolve => setTimeout(resolve, 100));
            await goto('/events');
          } finally {
            isViewAllEventsLoading = false;
          }
        }}
        disabled={isViewAllEventsLoading}
        class="inline-flex items-center gap-2 px-10 py-4 bg-lime-500 hover:bg-lime-600 text-neutral-900 rounded-full font-bold text-lg uppercase tracking-wide hover:shadow-lg transition-all disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {#if isViewAllEventsLoading}
          <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {/if}
        <span>View All Events</span>
      </button>
    </div>
    </div><!-- Close content wrapper -->
  </section>

  <!-- Event Categories Section -->
  <section class="py-20 bg-neutral-900">
    <div class="max-w-7xl mx-auto px-4">
      <div class="text-center mb-16">
        <h2 class="text-3xl md:text-4xl font-bold mb-4 uppercase tracking-widest text-white">
          Explore By Category
        </h2>
        <p class="text-lg text-gray-300 max-w-2xl mx-auto">
          From live music to food festivals - find your perfect experience
        </p>
      </div>
      
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-1 lg:gap-6 items-stretch">
        <!-- Left Side - Categories List (2/3 width) -->
        <div class="space-y-1 lg:col-span-2 flex flex-col">
          <!-- Music & Concerts -->
          <a 
            href="/events?category=music"
            on:mouseenter={() => hoveredCategory = 'music'}
            on:click={(e) => handleCategoryClick(e, 'music', '/events?category=music')}
            class="group block py-2  px-6 transition-all duration-500 ease-out flex-1 flex items-center {hoveredCategory === 'music' ? 'bg-lime-500 text-neutral-900' : 'bg-neutral-800 text-white hover:bg-neutral-700'}"
          >
            <div class="flex items-center justify-between w-full">
              <div>
                <h3 class="text-4xl md:text-5xl uppercase tracking-wide transition-colors duration-500">
                  Concerts & Music
                </h3>
              </div>
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                class="h-8 w-8 transition-all duration-500 {hoveredCategory === 'music' ? 'translate-x-2 text-neutral-900' : 'text-lime-500'}" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </a>

          <!-- Food & Beverage -->
          <a 
            href="/events?category=fnb"
            on:mouseenter={() => hoveredCategory = 'fnb'}
            on:click={(e) => handleCategoryClick(e, 'fnb', '/events?category=fnb')}
            class="group block py-2 px-6 transition-all duration-500 ease-out flex-1 flex items-center {hoveredCategory === 'fnb' ? 'bg-lime-500 text-neutral-900' : 'bg-neutral-800 text-white hover:bg-neutral-700'}"
          >
            <div class="flex items-center justify-between w-full">
              <div>
                <h3 class="text-4xl md:text-5xl uppercase tracking-wide transition-colors duration-500">
                  Food Festivals
                </h3>
              </div>
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                class="h-8 w-8 transition-all duration-500 {hoveredCategory === 'fnb' ? 'translate-x-2 text-neutral-900' : 'text-lime-500'}" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </a>

          <!-- Arts & Culture -->
          <a 
            href="/events?category=arts"
            on:mouseenter={() => hoveredCategory = 'arts'}
            on:click={(e) => handleCategoryClick(e, 'arts', '/events?category=arts')}
            class="group block py-2 px-6 transition-all duration-500 ease-out flex-1 flex items-center {hoveredCategory === 'arts' ? 'bg-lime-500 text-neutral-900' : 'bg-neutral-800 text-white hover:bg-neutral-700'}"
          >
            <div class="flex items-center justify-between w-full">
              <div>
                <h3 class="text-4xl md:text-5xl uppercase tracking-wide transition-colors duration-500">
                  Arts & Culture
                </h3>
              </div>
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                class="h-8 w-8 transition-all duration-500 {hoveredCategory === 'arts' ? 'translate-x-2 text-neutral-900' : 'text-lime-500'}" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </a>

          <!-- Community Events -->
          <a 
            href="/events?category=community"
            on:mouseenter={() => hoveredCategory = 'community'}
            on:click={(e) => handleCategoryClick(e, 'community', '/events?category=community')}
            class="group block py-3 px-6 transition-all duration-500 ease-out flex-1 flex items-center {hoveredCategory === 'community' ? 'bg-lime-500 text-neutral-900' : 'bg-neutral-800 text-white hover:bg-neutral-700'}"
          >
            <div class="flex items-center justify-between w-full">
              <div>
                <h3 class="text-4xl md:text-5xl uppercase tracking-wide transition-colors duration-500">
                  Conference
                </h3>
              </div>
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                class="h-8 w-8 transition-all duration-500 {hoveredCategory === 'community' ? 'translate-x-2 text-neutral-900' : 'text-lime-500'}" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </a>
        </div>

        <!-- Right Side - Dynamic Featured Image (1/3 width) -->
        <div class="relative overflow-hidden shadow-2xl lg:col-span-1 h-full min-h-[500px]">
          <!-- Music Image -->
          <div 
            class="absolute inset-0 transition-all duration-700 ease-out {hoveredCategory === 'music' ? 'opacity-100 scale-100' : 'opacity-0 scale-110'}"
          >
            <img 
              src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2Fborneo%20sonic.jpg?alt=media&token=862ebe9c-f9c9-4e25-a142-c016c3fcb4d9" 
              alt="Music & Concerts" 
              class="w-full h-full object-cover"
            />
            <div class="absolute bottom-0 left-0 right-0 p-8 text-white">
              <h4 class="text-4xl font-black uppercase tracking-wide mb-2">Live Music</h4>
              <p class="text-lime-400 text-lg">Experience unforgettable performances</p>
            </div>
          </div>

          <!-- F&B Image -->
          <div 
            class="absolute inset-0 transition-all duration-700 ease-out {hoveredCategory === 'fnb' ? 'opacity-100 scale-100' : 'opacity-0 scale-110'}"
          >
            <img 
              src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2FThe%20Spring%20Sundown%2Fs5.jpg?alt=media&token=d192af5f-b276-47af-b8ff-d4d4ab1b855e" 
              alt="Food & Beverage" 
              class="w-full h-full object-cover"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-neutral-900 via-neutral-900/50 to-transparent"></div>
            <div class="absolute bottom-0 left-0 right-0 p-8 text-white">
              <h4 class="text-4xl font-black uppercase tracking-wide mb-2">Food Festivals</h4>
              <p class="text-lime-400 text-lg">Taste the world's finest cuisine</p>
            </div>
          </div>


          <!-- Arts Image -->
          <div 
            class="absolute inset-0 transition-all duration-700 ease-out {hoveredCategory === 'arts' ? 'opacity-100 scale-100' : 'opacity-0 scale-110'}"
          >
            <img 
              src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2Fculture.jpg?alt=media&token=7a17728e-e292-42b9-953c-4f622041f303" 
              alt="Arts & Culture" 
              class="w-full h-full object-cover"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-neutral-900 via-neutral-900/50 to-transparent"></div>
            <div class="absolute bottom-0 left-0 right-0 p-8 text-white">
              <h4 class="text-4xl font-black uppercase tracking-wide mb-2">Arts & Culture</h4>
              <p class="text-lime-400 text-lg">Discover creative expressions</p>
            </div>
          </div>

          <!-- Conference Image -->
          <div 
            class="absolute inset-0 transition-all duration-700 ease-out {hoveredCategory === 'community' ? 'opacity-100 scale-100' : 'opacity-0 scale-110'}"
          >
            <img 
              src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/2025%20Events%2Fconference.jpg?alt=media&token=02eea193-8379-4836-a788-ec38a698ac9b" 
              alt="Community Events" 
              class="w-full h-full object-cover"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-neutral-900 via-neutral-900/50 to-transparent"></div>
            <div class="absolute bottom-0 left-0 right-0 p-8 text-white">
              <h4 class="text-4xl font-black uppercase tracking-wide mb-2">Conference</h4>
              <p class="text-lime-400 text-lg">Learn, network, and innovate together</p>
            </div>
          </div>

          <!-- Lime accent border -->
          <div class="absolute inset-0 border-4 border-lime-500 pointer-events-none"></div>
        </div>
      </div>
    </div>
  </section>
 

  <!-- Past Events Section -->
  <section id="past-events" class="py-24 bg-white">
    <div class="max-w-7xl mx-auto px-4">
      <!-- Combined Who We Are + What's Up Header -->
      <div class="text-center mb-16">
        <h2 
          class="text-4xl md:text-6xl font-black mb-8 uppercase tracking-tight text-neutral-900"
        >
          What's Up <span class="text-lime-500">On Events</span>
        </h2>
        <div 
          class="max-w-4xl mx-auto mb-10"
        >
          <p class="text-xl md:text-2xl font-semibold text-neutral-800 mb-6 leading-relaxed">
            <span class="notranslate">City Services</span> is a leading event management platform revolutionizing how events are organized and experienced.
          </p>
          <p class="text-lg md:text-xl text-neutral-700 leading-relaxed">
            Our centralized system provides seamless ticketing, real-time F&B ordering, and powerful analytics to create frictionless experiences for attendees, vendors, and organizers alike.
          </p>
        </div>
        <button
          on:click={async () => {
            isLearnMoreLoading = true;
            try {
              await new Promise(resolve => setTimeout(resolve, 100));
              await goto('/about');
            } finally {
              isLearnMoreLoading = false;
            }
          }}
          disabled={isLearnMoreLoading}
          class="inline-flex items-center px-8 py-4 rounded-full bg-lime-500 hover:bg-lime-600 text-neutral-900 font-semibold transition-all duration-300 shadow-md hover:shadow-lg transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {#if isLearnMoreLoading}
            <svg class="animate-spin h-5 w-5 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          <span>Learn More About Us</span>
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 ml-2" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd" />
          </svg>
        </button>
      </div>
      
      <!-- Overlapping Tilted Cards Layout - Inspired by Lando Norris -->
      <!-- Scrollable on mobile, centered on desktop -->
      <div class="overflow-x-auto hide-scrollbar mb-16" bind:this={pastEventsScrollContainer}>
        <div class="relative flex justify-center items-center min-h-[600px] min-w-[900px] md:min-w-0">
          {#each pastEvents.slice(0, 5) as event, i}
            {@const rotation = [-15, -8, 0, 8, 15][i] || 0}
            {@const zIndex = [0, 5, 10, 5, 0][i] || 0}
            {@const scale = i === 2 ? 1.1 : 1 - Math.abs(i - 2) * 0.05}
            {@const translateX = (i - 2) * 180}
            
            <a 
              href="/events/archive" 
              class="group absolute w-72 md:w-80 h-[420px] rounded-[2.5rem] overflow-hidden bg-white dark:bg-neutral-800 shadow-2xl transition-all duration-500 hover:scale-110 hover:rotate-0 hover:z-[60] active:scale-105"
              style={`
                transform: translateX(${translateX}px) rotate(${rotation}deg) scale(${scale});
                z-index: ${zIndex};
                transition-delay: ${i * 50}ms;
              `}
            >
              <div class="relative h-full overflow-hidden">
                <img 
                  src={event.image || event.imageUrl} 
                  alt={event.title} 
                  class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
                />
                <!-- Gradient overlay -->
                <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"></div>
                
                <!-- Content -->
                <div class="absolute bottom-0 left-0 right-0 p-8">
                  <h3 class="text-2xl md:text-3xl font-bold text-white mb-2 tracking-tight leading-tight">{event.title}</h3>
                  <p class="text-white/70 text-sm line-clamp-2">{event.description || "Explore this amazing event"}</p>
                </div>
                
                <!-- Hover/Active indicator -->
                <div class="absolute top-6 right-6 w-3 h-3 bg-lime-400 rounded-full opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity duration-300"></div>
              </div>
            </a>
          {/each}
        </div>
      </div>
      
      <div class={`text-center mt-8 transition-all duration-700 delay-500 ${pastEventsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
        <button
          on:click={async () => {
            isViewPastEventsLoading = true;
            try {
              await new Promise(resolve => setTimeout(resolve, 100));
              await goto('/events/archive');
            } finally {
              isViewPastEventsLoading = false;
            }
          }}
          disabled={isViewPastEventsLoading}
          class="inline-flex items-center px-6 py-3 bg-white text-gray-900 rounded-full font-medium border border-gray-200 hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {#if isViewPastEventsLoading}
            <svg class="animate-spin h-5 w-5 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          <span>View All Past Events</span>
          <svg class="ml-2 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path>
          </svg>
        </button>
      </div>
    </div>
  </section>

  <!-- Wave divider before stats -->
  <div class="bg-white">
    <WaveDivider fillColor="#000000" tracerColor="#84cc16" speed={2} />
  </div>

  <!-- Stats Section -->
  <section id="stats" class="relative py-20 bg-black text-white overflow-hidden">
    <!-- Animated geometric background that sways with wave -->
    <WaveSyncBackground speed={5} />
    <!-- Noise texture overlay -->
    <div class="absolute inset-0 opacity-[0.07] pointer-events-none" style="background-image: url('data:image/svg+xml,%3Csvg viewBox=&quot;0 0 200 200&quot; xmlns=&quot;http://www.w3.org/2000/svg&quot;%3E%3Cfilter id=&quot;noiseFilter&quot;%3E%3CfeTurbulence type=&quot;fractalNoise&quot; baseFrequency=&quot;0.9&quot; numOctaves=&quot;3&quot; stitchTiles=&quot;stitch&quot;/%3E%3C/filter%3E%3Crect width=&quot;100%25&quot; height=&quot;100%25&quot; filter=&quot;url(%23noiseFilter)&quot;/%3E%3C/svg%3E'); background-size: 200px 200px;"></div>
    <div class="relative max-w-7xl mx-auto px-4">
      <div class="text-center mb-16">
        <h2 
          class={`text-3xl md:text-4xl font-bold mb-4 uppercase tracking-widest transition-all duration-700 ${statsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Our Impact By The Numbers
        </h2>
        <p 
          class={`text-lg text-white/80 max-w-2xl mx-auto transition-all duration-700 delay-100 ${statsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Bringing events to life across the globe
        </p>
      </div>
      
      <div class="grid grid-cols-2 md:grid-cols-4 gap-8">
        <div 
          class={`text-center p-6 transition-all duration-700 ${statsVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'}`}
          style="transition-delay: 100ms"
        >
          <div class="text-5xl md:text-6xl font-bold mb-2 text-lime-400 notranslate">
            {#if statsVisible}
              <AnimatedNumber value={200} duration={2000}/>K+
            {:else}
              0K+
            {/if}
          </div>
          <p class="text-xl uppercase tracking-wider">ATTENDEES</p>
        </div>
        
        <div 
          class={`text-center p-6 transition-all duration-700 ${statsVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'}`}
          style="transition-delay: 200ms"
        >
          <div class="text-5xl md:text-6xl font-bold mb-2 notranslate">
            {#if statsVisible}
              <AnimatedNumber value={500} duration={2000} />+
            {:else}
              0+
            {/if}
          </div>
          <p class="text-xl uppercase tracking-wider">EVENTS</p>
        </div>
        
        <div 
          class={`text-center p-6 transition-all duration-700 ${statsVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'}`}
          style="transition-delay: 300ms"
        >
          <div class="text-5xl md:text-6xl font-bold mb-2 notranslate">
            {#if statsVisible}
              <AnimatedNumber value={120} duration={2000} />+
            {:else}
              0+
            {/if}
          </div>
          <p class="text-xl uppercase tracking-wider">VENDORS</p>
        </div>
        
        <div 
          class={`text-center p-6 transition-all duration-700 ${statsVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'}`}
          style="transition-delay: 400ms"
        >
          <div class="text-5xl md:text-6xl font-bold mb-2 notranslate">
            {#if statsVisible}
              <AnimatedNumber value={15} duration={2000} />+
            {:else}
              0+
            {/if}
          </div>
          <p class="text-xl uppercase tracking-wider">COUNTRIES</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Sponsors Section -->
  <section class="py-16 bg-white overflow-hidden">
    <div class="max-w-7xl mx-auto px-4">
      <div class="text-center mb-12">
        <h2 class="text-3xl md:text-4xl font-bold mb-4 uppercase tracking-widest text-neutral-900">
          Our Partners
        </h2>
        <p class="text-lg text-gray-600 max-w-2xl mx-auto">
          Trusted by leading brands worldwide
        </p>
      </div>
      
      <!-- Marquee Container -->
      <div class="relative">
        <!-- Gradient overlays for smooth fade effect -->
        <div class="absolute left-0 top-0 bottom-0 w-32 bg-gradient-to-r from-white to-transparent z-10 pointer-events-none"></div>
        <div class="absolute right-0 top-0 bottom-0 w-32 bg-gradient-to-l from-white to-transparent z-10 pointer-events-none"></div>
        
        <!-- Scrolling marquee -->
        <div class="sponsors-marquee">
          <div class="sponsors-track">
            <!-- First set of logos -->
            {#each sponsors as sponsor}
              <div class="sponsor-item">
                <img 
                  src={sponsor.logo} 
                  alt={sponsor.name}
                  loading="lazy"
                  class="sponsor-logo"
                  on:error={(e) => {
                    // Fallback if image fails to load
                    (e.currentTarget as HTMLImageElement).src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="140" height="70" viewBox="0 0 140 70"%3E%3Crect width="140" height="70" fill="none" stroke="%23e5e7eb" stroke-width="2" rx="8"/%3E%3Cpath d="M50 25 L60 35 L50 45 M70 25 L80 35 L70 45" stroke="%23d1d5db" stroke-width="2" fill="none" stroke-linecap="round"/%3E%3Ctext x="70" y="58" text-anchor="middle" font-family="sans-serif" font-size="10" fill="%239ca3af"%3ESponsor Logo%3C/text%3E%3C/svg%3E';
                  }}
                />
              </div>
            {/each}
            <!-- Duplicate set for seamless loop -->
            {#each sponsors as sponsor}
              <div class="sponsor-item">
                <img 
                  src={sponsor.logo} 
                  alt={sponsor.name}
                  loading="lazy"
                  class="sponsor-logo"
                  on:error={(e) => {
                    (e.currentTarget as HTMLImageElement).src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="140" height="70" viewBox="0 0 140 70"%3E%3Crect width="140" height="70" fill="none" stroke="%23e5e7eb" stroke-width="2" rx="8"/%3E%3Cpath d="M50 25 L60 35 L50 45 M70 25 L80 35 L70 45" stroke="%23d1d5db" stroke-width="2" fill="none" stroke-linecap="round"/%3E%3Ctext x="70" y="58" text-anchor="middle" font-family="sans-serif" font-size="10" fill="%239ca3af"%3ESponsor Logo%3C/text%3E%3C/svg%3E';
                  }}
                />
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Wave divider before testimonials -->
  <div class="bg-white">
    <WaveDivider fillColor="#000000" tracerColor="#84cc16" speed={2} />
  </div>

  <!-- Testimonials Section - Client feedback -->
  <section id="testimonials" class="relative py-20 bg-black text-white overflow-hidden">
    <!-- Animated geometric background that sways with wave -->
    <WaveSyncBackground speed={5} />
    <!-- Noise texture overlay -->
    <div class="absolute inset-0 opacity-[0.07] pointer-events-none" style="background-image: url('data:image/svg+xml,%3Csvg viewBox=&quot;0 0 200 200&quot; xmlns=&quot;http://www.w3.org/2000/svg&quot;%3E%3Cfilter id=&quot;noiseFilter&quot;%3E%3CfeTurbulance type=&quot;fractalNoise&quot; baseFrequency=&quot;0.9&quot; numOctaves=&quot;3&quot; stitchTiles=&quot;stitch&quot;/%3E%3C/filter%3E%3Crect width=&quot;100%25&quot; height=&quot;100%25&quot; filter=&quot;url(%23noiseFilter)&quot;/%3E%3C/svg%3E'); background-size: 200px 200px;"></div>
    <div class="relative max-w-7xl mx-auto px-4">
      <!-- Section title with animation -->
      <h2 
        class={`text-4xl md:text-5xl font-bold mb-16 text-center uppercase tracking-tight transition-all duration-700 ${testimonialsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      >
        WHAT OUR CUSTOMERS SAY
      </h2>
      
      <!-- Loading state -->
      {#if testimonialsLoading}
        <div class="flex justify-center py-12">
          <div class="inline-block w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
        </div>
      {:else if testimonials.length === 0}
        <div class="text-center text-white/70 py-12">
          <p class="text-lg">Be the first to share your feedback with us!</p>
        </div>
      {:else}
        <!-- Grid of testimonial cards -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
          <!-- Loop through testimonials with staggered animations -->
          {#each testimonials as testimonial, i}
            <div 
              class={`bg-white/10 backdrop-blur-sm rounded-xl p-8 transition-all duration-700 ${testimonialsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-20'}`}
              style={`transition-delay: ${i * 150}ms`}
            >
              <!-- Testimonial author info -->
              <div class="flex items-center mb-6">
                <!-- Author avatar (first letter of name in a circle) -->
                <div class="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold mr-4">
                  {testimonial.name.charAt(0)}
                </div>
                <!-- Author details -->
                <div>
                  <h4 class="font-bold text-lg">{testimonial.name}</h4>
                  <p class="text-white/70 text-sm">{testimonial.email}</p>
                </div>
              </div>
              <!-- Testimonial content -->
              <p class="text-white/90 text-base leading-relaxed">"{testimonial.content}"</p>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </section>

  <!-- Vendor Registration Section - General Inquiries -->
  <section id="vendor-section" class="py-16 bg-white">
    <div class="max-w-6xl mx-auto px-4">
      <div class="text-center mb-12">
        <h2 
          class={`text-3xl md:text-4xl font-bold text-gray-900 mb-4 transition-all duration-700 ${vendorSectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Become a Vendor with <span class="text-lime-500 notranslate">City Services</span>
        </h2>
        <p 
          class={`text-lg text-gray-700 max-w-2xl mx-auto leading-relaxed transition-all duration-700 delay-100 ${vendorSectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Join our network of premium vendors and showcase your products at top events across the region. 
          We're always looking for talented food vendors, retailers, and service providers.
        </p>
      </div>
      
      <!-- Benefits Grid -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
        <div 
          class={`text-center p-6 transition-all duration-700 ${vendorSectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
          style="transition-delay: 200ms"
        >
          <div class="w-16 h-16 bg-lime-500/10 rounded-full flex items-center justify-center mx-auto mb-4 transform transition-all duration-500 hover:scale-110">
            <svg class="w-8 h-8 text-lime-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <h3 class="text-xl font-semibold mb-2 text-neutral-900">Large Audience</h3>
          <p class="text-gray-600">Reach thousands of engaged attendees at premium events</p>
        </div>
        
        <div 
          class={`text-center p-6 transition-all duration-700 ${vendorSectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
          style="transition-delay: 300ms"
        >
          <div class="w-16 h-16 bg-lime-500/10 rounded-full flex items-center justify-center mx-auto mb-4 transform transition-all duration-500 hover:scale-110">
            <svg class="w-8 h-8 text-lime-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 class="text-xl font-semibold mb-2 text-neutral-900">Boost Sales</h3>
          <p class="text-gray-600">Increase revenue with our integrated ordering and payment systems</p>
        </div>
        
        <div 
          class={`text-center p-6 transition-all duration-700 ${vendorSectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
          style="transition-delay: 400ms"
        >
          <div class="w-16 h-16 bg-lime-500/10 rounded-full flex items-center justify-center mx-auto mb-4 transform transition-all duration-500 hover:scale-110">
            <svg class="w-8 h-8 text-lime-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h3 class="text-xl font-semibold mb-2 text-neutral-900">Seamless Process</h3>
          <p class="text-gray-600">Easy application and management through our platform</p>
        </div>
      </div>
      
      <!-- CTA Section -->
      <div 
        class={`text-center transition-all duration-700 delay-500 ${vendorSectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      >
        <button 
          on:click={openVendorForm}
          disabled={vendorCheckLoading || isApplyVendorLoading}
          class="inline-flex items-center justify-center gap-2 px-8 py-4 bg-lime-500 hover:bg-lime-600 text-neutral-900 font-semibold rounded-full transition-all duration-300 shadow-md hover:shadow-lg transform hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-lime-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
        >
          {#if vendorCheckLoading || isApplyVendorLoading}
            <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span>Loading...</span>
          {:else}
            Apply as Vendor
          {/if}
        </button>
      </div>
    </div>
  </section>

  <!-- Event Journey Section - Only for logged-in users -->
  {#if user}
  <section id="event-journey" class="relative py-24 bg-gradient-to-br from-neutral-800 to-neutral-900 text-white overflow-hidden">
    <!-- Animated background shapes -->
    <div class="absolute inset-0 opacity-10">
      {#each Array(20) as _, i}
        <div 
          class="absolute rounded-full bg-white"
          style={`
            width: ${Math.random() * 100 + 50}px;
            height: ${Math.random() * 100 + 50}px;
            top: ${Math.random() * 100}%;
            left: ${Math.random() * 100}%;
            animation: float ${Math.random() * 20 + 15}s linear infinite;
            animation-delay: ${Math.random() * -20}s;
          `}
        ></div>
      {/each}
    </div>
    
    <div class="relative max-w-7xl mx-auto px-4">
      <!-- Logged-in User: Show Event Journey -->
      <!-- Section Header -->
      <div class="text-center mb-16">
        <h2 
          class={`text-4xl md:text-5xl font-bold mb-4 uppercase tracking-widest transition-all duration-700 ${eventJourneyVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Your Event Journey
        </h2>
        <p 
          class={`text-xl md:text-2xl text-white/90 transition-all duration-700 delay-100 ${eventJourneyVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Relive your amazing event experiences
        </p>
      </div>
      
      <!-- User Stats Widget -->
      <div 
        class={`grid grid-cols-2 md:grid-cols-4 gap-6 mb-16 transition-all duration-700 delay-200 ${eventJourneyVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'}`}
      >
        <div class="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center hover:bg-white/15 transition-all">
          <div class="text-4xl md:text-5xl font-bold mb-2 text-lime-400">
            {#if eventJourneyVisible && !isLoadingStats}
              <AnimatedNumber value={userStats.eventsAttended} duration={2000}/>
            {:else}
              {userStats.eventsAttended}
            {/if}
          </div>
          <p class="text-sm md:text-base uppercase tracking-wider text-white/80">Events Attended</p>
        </div>
        
        <div class="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center hover:bg-white/15 transition-all">
          <div class="text-4xl md:text-5xl font-bold mb-2 text-lime-400">
            {#if eventJourneyVisible && !isLoadingStats}
              <AnimatedNumber value={userStats.upcomingEvents} duration={2000}/>
            {:else}
              {userStats.upcomingEvents}
            {/if}
          </div>
          <p class="text-sm md:text-base uppercase tracking-wider text-white/80">Upcoming Events</p>
        </div>
        
        <div class="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center hover:bg-white/15 transition-all">
          <div class="text-4xl md:text-5xl font-bold mb-2 text-lime-400">
            {#if eventJourneyVisible && !isLoadingStats}
              <AnimatedNumber value={userStats.ordersPlaced} duration={2000}/>
            {:else}
              {userStats.ordersPlaced}
            {/if}
          </div>
          <p class="text-sm md:text-base uppercase tracking-wider text-white/80">Orders Placed</p>
        </div>
        
        <div class="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center hover:bg-white/15 transition-all">
          <div class="text-4xl md:text-5xl font-bold mb-2 text-lime-400">
            {#if eventJourneyVisible && !isLoadingStats}
              <AnimatedNumber value={userStats.loyaltyPoints} duration={2000}/>
            {:else}
              {userStats.loyaltyPoints}
            {/if}
          </div>
          <p class="text-sm md:text-base uppercase tracking-wider text-white/80">Loyalty Points</p>
        </div>
      </div>
      
      <!-- Badge Showcase -->
      <div 
        class={`mb-16 transition-all duration-700 delay-300 ${eventJourneyVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      >
        <BadgeShowcase {userStats} />
      </div>
      
      <!-- Tabbed Navigation -->
      <div class="mb-12">
        <TabbedNavigation 
          tabs={eventTabs} 
          bind:activeTab={activeEventTab}
          on:tabChange={(e) => { activeEventTab = e.detail; }}
        />
      </div>
      
      <!-- Event Journey Content -->
      {#if isLoadingJourney}
        <div class="flex justify-center items-center py-16">
          <div class="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-lime-500"></div>
        </div>
      {:else if userEventJourney.length === 0}
        <div 
          class={`text-center py-16 transition-all duration-700 delay-300 ${eventJourneyVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          <div class="mb-6">
            <svg class="w-24 h-24 mx-auto text-white/30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 class="text-2xl font-bold mb-4">
            {#if activeEventTab === 'active'}
              No Active Events
            {:else if activeEventTab === 'history'}
              No Event History Yet
            {:else}
              No Orders Yet
            {/if}
          </h3>
          <p class="text-white/80 mb-8 max-w-md mx-auto">
            {#if activeEventTab === 'active'}
              You don't have any upcoming events. Browse our events and get your tickets today!
            {:else if activeEventTab === 'history'}
              Start your event journey today! Browse our upcoming events and create unforgettable memories.
            {:else}
              You haven't placed any orders yet. Explore our food & beverage options at events!
            {/if}
          </p>
          <a 
            href="/events" 
            class="inline-block px-8 py-4 bg-lime-500 hover:bg-lime-600 text-neutral-900 rounded-full font-bold transition-all shadow-lg hover:shadow-xl"
          >
            Explore Events
          </a>
        </div>
      {:else}
        <!-- Events Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {#each userEventJourney as event, i}
            <div 
              class={`bg-white/10 backdrop-blur-sm rounded-xl overflow-hidden hover:bg-white/15 transition-all duration-700 ${eventJourneyVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
              style={`transition-delay: ${(i + 3) * 100}ms`}
            >
              <!-- Event image -->
              {#if event.image}
                <div class="relative h-48 overflow-hidden">
                  <img 
                    src={event.image} 
                    alt={event.name}
                    class="w-full h-full object-cover hover:scale-110 transition-transform duration-500"
                  />
                  <div class="absolute top-4 right-4 px-3 py-1 rounded-full text-sm font-bold {activeEventTab === 'active' ? 'bg-lime-500 text-neutral-900' : 'bg-white/20 text-white backdrop-blur-sm'}">
                    {#if activeEventTab === 'active'}
                      Upcoming
                    {:else}
                      Attended
                    {/if}
                  </div>
                </div>
              {/if}
              
              <!-- Event details -->
              <div class="p-6">
                <div class="flex items-center gap-2 text-lime-400 text-sm mb-2">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>
                    {new Date(event.attendedAt || event.date).toLocaleDateString('en-US', { 
                      year: 'numeric', 
                      month: 'long', 
                      day: 'numeric' 
                    })}
                  </span>
                </div>
                
                <h3 class="text-xl font-bold mb-3 hover:text-lime-400 transition-colors">{event.name}</h3>
                
                <div class="space-y-2 text-white/70 text-sm mb-4">
                  <div class="flex items-center gap-2">
                    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span class="line-clamp-1">{event.location || 'TBA'}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                    </svg>
                    <span>{event.ticketType}</span>
                  </div>
                </div>
                
                <!-- Photo Gallery (only for events with photos) -->
                {#if event.photos && event.photos.length > 0}
                  <div class="mt-4 pt-4 border-t border-white/10">
                    <p class="text-xs text-white/60 uppercase tracking-wider mb-3">Event Photos ({event.photos.length})</p>
                    <PhotoGallery 
                      images={event.photos.map((p: string) => ({ url: p, alt: `${event.name} photo` }))} 
                      columns={3}
                    />
                  </div>
                {/if}
                
                <!-- Share Buttons (for history/attended events) -->
                {#if activeEventTab === 'history'}
                  <div class="mt-4 pt-4 border-t border-white/10">
                    <p class="text-xs text-white/60 uppercase tracking-wider mb-2">Share your experience:</p>
                    <ShareButtons 
                      url={`${typeof window !== 'undefined' ? window.location.origin : ''}/events/${event.id}`}
                      title={`I attended ${event.name}!`}
                      text={`Had an amazing time at ${event.name}! Check it out:`}
                      hashtags={['CityServices', event.category || 'Events']}
                      size="sm"
                    />
                  </div>
                {/if}
                
                <!-- Action button -->
                <a 
                  href={activeEventTab === 'active' ? `/events/${event.id}` : `/user-dashboard/${userId}`}
                  class="mt-4 w-full inline-block text-center px-4 py-2 bg-lime-500/20 hover:bg-lime-500/30 text-lime-400 rounded-lg font-semibold transition-all border border-lime-500/30 hover:border-lime-500/50"
                >
                  {activeEventTab === 'active' ? 'View Details' : 'View Tickets'}
                </a>
              </div>
            </div>
          {/each}
        </div>
        
        <!-- View All CTA -->
        <div class="text-center mt-16">
          <a 
            href={`/user-dashboard/${userId}`}
            class="inline-flex items-center gap-2 px-8 py-4 bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-full font-bold transition-all border border-white/20 hover:border-white/40"
          >
            <span>View Full {activeEventTab === 'active' ? 'Events' : activeEventTab === 'history' ? 'Journey' : 'Orders'}</span>
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </a>
        </div>
      {/if}
    </div>
  </section>
  {/if}

  <!-- Personalized Recommendations Section (Only for logged-in users) -->
  {#if user && recommendedEvents.length > 0}
  <section id="recommendations" class="py-20 bg-gradient-to-b from-lime-500/5 to-transparent">
    <div class="max-w-7xl mx-auto px-4">
      <!-- Section Header -->
      <div class="text-center mb-16">
        <h2 
          class={`text-4xl md:text-5xl font-bold mb-4 transition-all duration-700 ${recommendationsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Recommended For You
        </h2>
        <p 
          class={`text-lg md:text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto transition-all duration-700 delay-100 ${recommendationsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Based on your event history and preferences, we think you'll love these upcoming events
        </p>
      </div>
      
      {#if isLoadingRecommendations}
        <div class="flex justify-center items-center py-16">
          <div class="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-lime-500"></div>
        </div>
      {:else}
        <!-- Recommendations Grid -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
          {#each recommendedEvents as event, i}
            <div 
              class={`bg-white dark:bg-neutral-800 rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-700 ${recommendationsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
              style={`transition-delay: ${i * 150}ms`}
            >
              <!-- Event Image -->
              <div class="relative h-56 overflow-hidden group">
                <img 
                  src={event.image || '/placeholder-event.jpg'} 
                  alt={event.name}
                  class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div class="absolute top-4 left-4 bg-lime-500 text-neutral-900 px-3 py-1 rounded-full text-sm font-bold flex items-center gap-1">
                  <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                  </svg>
                  <span>Match</span>
                </div>
                
                <!-- Category badge -->
                {#if event.category}
                  <div class="absolute top-4 right-4 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-sm text-neutral-900 dark:text-white px-3 py-1 rounded-full text-xs font-semibold">
                    {event.category}
                  </div>
                {/if}
              </div>
              
              <!-- Event Details -->
              <div class="p-6">
                <h3 class="text-xl font-bold mb-3 text-neutral-900 dark:text-white hover:text-lime-500 transition-colors">
                  {event.name}
                </h3>
                
                <div class="space-y-2 mb-4">
                  <div class="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>
                      {new Date(event.date).toLocaleDateString('en-US', { 
                        weekday: 'short',
                        year: 'numeric', 
                        month: 'short', 
                        day: 'numeric' 
                      })}
                    </span>
                  </div>
                  
                  <div class="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span class="line-clamp-1">{event.location || 'TBA'}</span>
                  </div>
                </div>
                
                <p class="text-gray-600 dark:text-gray-400 text-sm mb-4 line-clamp-2">
                  {event.description || 'Join us for an amazing event experience!'}
                </p>
                
                <!-- Share Buttons -->
                <div class="mb-4 pt-4 border-t border-gray-200 dark:border-neutral-700">
                  <p class="text-xs text-gray-500 dark:text-gray-400 mb-2">Share this event:</p>
                  <ShareButtons 
                    url={`${typeof window !== 'undefined' ? window.location.origin : ''}/events/${event.id}`}
                    title={event.name}
                    text={`Check out ${event.name}! ${event.description || ''}`}
                    hashtags={['CityServices', event.category || 'Events']}
                    size="sm"
                  />
                </div>
                
                <!-- CTA Button -->
                <a 
                  href={`/events/${event.id}`}
                  class="w-full inline-block text-center px-6 py-3 bg-lime-500 hover:bg-lime-600 text-neutral-900 rounded-lg font-bold transition-all shadow-md hover:shadow-lg"
                >
                  Get Tickets
                </a>
              </div>
            </div>
          {/each}
        </div>
        
        <!-- View All Recommended -->
        <div class="text-center mt-12">
          <a 
            href="/events" 
            class="inline-flex items-center gap-2 px-8 py-4 bg-white dark:bg-neutral-800 hover:bg-gray-50 dark:hover:bg-neutral-700 rounded-full font-bold transition-all shadow-lg border border-gray-200 dark:border-neutral-700"
          >
            <span>Explore All Events</span>
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </a>
        </div>
      {/if}
    </div>
  </section>
  {/if}


  <!-- Contact Section -->
  <section id="contact" class="pt-20">
    <div id="share-feedback" class="max-w-7xl mx-auto px-4">
      <!-- Section header with scroll animation -->
      <div class="text-center mb-16">
        <!-- Section title with animation -->
        <h2 
          class={`text-3xl md:text-4xl font-bold mb-4 transition-all duration-700 ${contactVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          Share Your Feedback
        </h2>
        <!-- Section subtitle with animation -->
        <p 
          class={`text-lg text-gray-600 max-w-2xl mx-auto transition-all duration-700 delay-100 ${contactVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          We'd love to hear about your experience! Your feedback helps us improve and serve you better. <br>
          <span class="text-sm mt-2 inline-block">Need technical help? Visit our <button on:click={() => { isSupportCenterLoading = true; goto('/support/contact'); }} disabled={isSupportCenterLoading} class="text-blue-600 hover:text-blue-800 underline font-medium disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1">
            {#if isSupportCenterLoading}
              <svg class="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {/if}
            Support Center
          </button></span>
        </p>
      </div>
      <!-- Two-column layout for contact form and info -->
      <div class="flex flex-col md:flex-row mx-6 gap-6">
        <!-- Contact form column with slide-in animation from left -->
        <div 
          class={`md:w-1/2 transition-all duration-700 ${contactVisible ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-10'}`}
        >
        <!-- Contact form -->
          <form on:submit={handleContactSubmit} class="space-y-6">
            {#if contactSubmitSuccess}
              <div class="bg-green-50 border-l-4 border-green-500 p-4 rounded-lg mb-4 animate-in fade-in slide-in-from-top-2 duration-300">
                <div class="flex items-center">
                  <svg class="w-6 h-6 text-green-500 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                  </svg>
                  <div>
                    <p class="text-green-800 font-semibold">Message sent successfully!</p>
                    <p class="text-green-700 text-sm">We'll get back to you within 24 hours.</p>
                  </div>
                </div>
              </div>
            {/if}
            <div>
              <label for="name" class="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input 
                type="text" 
                id="name"
                bind:value={contactName}
                disabled={isSubmittingContact}
                class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-lime-500 focus:border-lime-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="Your name"
                required
              >
            </div>
            <div>
              <label for="email" class="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input 
                type="email" 
                id="email"
                bind:value={contactEmail}
                disabled={isSubmittingContact}
                class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-lime-500 focus:border-lime-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="your@email.com"
                required
              >
            </div>
            <div>
              <label for="message" class="block text-sm font-medium text-gray-700 mb-1">Message</label>
              <textarea 
                id="message"
                bind:value={contactMessage}
                disabled={isSubmittingContact}
                rows="4" 
                class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-lime-500 focus:border-lime-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="Your message"
                required
              ></textarea>
            </div>
            <!-- Submit button -->
            <button 
              type="submit"
              disabled={isSubmittingContact}
              class="w-full px-6 py-3 bg-black text-white font-medium rounded-full hover:bg-gray-800 transition-colors shadow-md hover:shadow-lg border border-gray-700 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if isSubmittingContact}
                <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Sending...</span>
              {:else if contactSubmitSuccess}
                <svg class="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                </svg>
                <span>Sent!</span>
              {:else}
                <span>Send Message</span>
              {/if}
            </button>
          </form>
        </div>
        <!-- Contact information column with slide-in animation from right -->
        <div 
          class={`md:w-1/2 transition-all duration-700 delay-200 ${contactVisible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-10'}`}
        >
         <!-- Contact info card -->
          <div class="bg-gray-50 p-8 rounded-xl h-full">
            <!-- Card title -->
            <h3 class="text-xl font-bold mb-6">Contact Information</h3>
            <!-- Contact details list -->
            <div class="space-y-6">
              <!-- Phone info with icon -->
              <div class="flex items-start">
                <div class="flex-shrink-0 bg-lime-500/10 p-3 rounded-full mr-4">
                  <svg class="w-6 h-6 text-lime-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path>
                  </svg>
                </div>
                <div>
                  <h4 class="font-medium text-gray-900">Phone</h4>
                  <p class="text-gray-600">013-300 1881</p>
                </div>
              </div>
              <!-- Email info with icon -->
              <div class="flex items-start">
                <div class="flex-shrink-0 bg-lime-500/10 p-3 rounded-full mr-4">
                  <svg class="w-6 h-6 text-lime-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                  </svg>
                </div>
                <div>
                  <h4 class="font-medium text-gray-900">Email</h4>
                  <p class="text-gray-600">inquiry@cityservices.care</p>
                </div>
              </div>
              <!-- Address info with icon -->
              <div class="flex items-start">
                <div class="flex-shrink-0 bg-lime-500/10 p-3 rounded-full mr-4">
                  <svg class="w-6 h-6 text-lime-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path>
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path>
                  </svg>
                </div>
                <div>
                  <h4 class="font-medium text-gray-900">Address</h4>
                  <p class="text-gray-600">2nd Floor, No.31A, Lot 4584, Block 218 KLND, 3rd Exchange Commercial Centre, 3 1/2 Miles, Penrissen Road, Kuching, Malaysia</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
    </div>
  </section>

  <!-- Social Media Links Section with Full Width Background -->
  <section class="relative mt-16 pt-12 pb-20 overflow-hidden">
    <!-- Lime gradient background covering full viewport width -->
    <div class="absolute inset-0 bg-gradient-to-t from-lime-500 via-lime-400/60 to-transparent"></div>
    
    <div class="relative max-w-7xl mx-auto px-4">
      <div class="text-center mb-8">
        <h3 class="text-2xl md:text-3xl font-bold text-neutral-900 mb-2">Follow Us</h3>
        <p class="text-neutral-800 text-lg">Stay connected for the latest updates</p>
      </div>
      <div class="flex justify-center gap-4">
          <a href="https://www.facebook.com/p/City-Services-Events-61557570742411/" target="_blank" rel="noopener noreferrer" aria-label="Follow us on Facebook" class="group p-3 bg-white/80 backdrop-blur-sm rounded-full hover:bg-[#1877F2] transition-all duration-300 hover:shadow-lg hover:scale-110">
            <svg class="w-6 h-6 text-gray-700 group-hover:text-white transition-colors" fill="currentColor" viewBox="0 0 24 24">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
            </svg>
          </a>
          <a href="https://www.instagram.com/cityservicesevents/" target="_blank" rel="noopener noreferrer" aria-label="Follow us on Instagram" class="group p-3 bg-white/80 backdrop-blur-sm rounded-full hover:bg-gradient-to-br hover:from-purple-600 hover:to-pink-500 transition-all duration-300 hover:shadow-lg hover:scale-110">
            <svg class="w-6 h-6 text-gray-700 group-hover:text-white transition-colors" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
            </svg>
          </a>
          <a href="https://www.tiktok.com/@cityservices.events?_r=1&_t=ZS-91e9WvOyRq3" target="_blank" rel="noopener noreferrer" aria-label="Follow us on TikTok" class="group p-3 bg-white/80 backdrop-blur-sm rounded-full hover:bg-black transition-all duration-300 hover:shadow-lg hover:scale-110">
            <svg class="w-6 h-6 text-gray-700 group-hover:text-white transition-colors" fill="currentColor" viewBox="0 0 24 24">
              <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z"/>
            </svg>
          </a>
      </div>
    </div>
  </section>

<div class="max-w-7xl mx-auto px-4">
  <!-- This div is needed to maintain the container structure for other sections below -->
</div>

<!-- Vendor Registration Modal -->
{#if showVendorForm}
  <VendorRegistrationFlow on:close={() => showVendorForm = false} />
{/if}
</div>

<style global>
  @keyframes float {
    0% { transform: translate(0, 0); }
    50% { transform: translate(50px, 50px); }
    100% { transform: translate(0, 0); }
  }
  
  @keyframes slideHorizontal {
    0% { 
      transform: translateX(-100vw) rotate(var(--rotation, 0deg));
      opacity: 0;
    }
    10% { opacity: 1; }
    90% { opacity: 1; }
    100% { 
      transform: translateX(100vw) rotate(var(--rotation, 0deg));
      opacity: 0;
    }
  }
  
  @keyframes rotateShape {
    0% { 
      transform: rotate(0deg) scale(1);
      opacity: 0.3;
    }
    50% { 
      transform: rotate(180deg) scale(1.2);
      opacity: 0.6;
    }
    100% { 
      transform: rotate(360deg) scale(1);
      opacity: 0.3;
    }
  }
  
  /* Ticker */
  .ticker-track {
    position: relative;
    display: flex;
    width: 200%;
    overflow: hidden;
  }
  .ticker-content {
    display: inline-flex;
    gap: 2rem;
    padding-block: 0.5rem;
    white-space: nowrap;
    animation: marquee 30s linear infinite;
    font-weight: 500;
    letter-spacing: 0.02em;
  }
  @keyframes marquee {
    from { transform: translateX(0); }
    to { transform: translateX(-50%); }
  }
  
  /* Sponsors marquee animation */
  .sponsors-marquee {
    position: relative;
    overflow: hidden;
    width: 100%;
  }
  
  .sponsors-track {
    display: flex;
    gap: 4rem;
    animation: sponsorsScroll 30s linear infinite;
    width: fit-content;
  }
  
  .sponsor-item {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem 2rem;
  }
  
  .sponsor-logo {
    height: 60px;
    width: auto;
    max-width: 180px;
    object-fit: contain;
    filter: grayscale(100%) contrast(1.2);
    transition: all 0.3s ease;
    mix-blend-mode: multiply;
  }
  
  .sponsor-logo:hover {
    filter: grayscale(0%) contrast(1);
    mix-blend-mode: normal;
    transform: scale(1.05);
  }
  
  @keyframes sponsorsScroll {
    0% {
      transform: translateX(0);
    }
    100% {
      transform: translateX(-50%);
    }
  }
  
  /* Pause animation on hover */
  .sponsors-marquee:hover .sponsors-track {
    animation-play-state: paused;
  }
  
  /* Ticket button shape */
  .ticket-btn {
    position: relative;
    clip-path: polygon(
      0 20%, 3% 20%, 3% 0, 97% 0, 97% 20%, 100% 20%,
      100% 80%, 97% 80%, 97% 100%, 3% 100%, 3% 80%, 0 80%
    );
  }
  
  html {
    scroll-behavior: smooth;
  }
  
  .no-scrollbar::-webkit-scrollbar {
    display: none;
  }
  .no-scrollbar {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }

  /* Hide scrollbar but keep functionality */
  .hide-scrollbar {
    -ms-overflow-style: none;  /* IE and Edge */
    scrollbar-width: none;  /* Firefox */
  }
  
  .hide-scrollbar::-webkit-scrollbar {
    display: none; /* Chrome, Safari and Opera */
  }
  
  /* Extra animation for the pulse effect */
  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
  
  .animate-pulse {
    animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
  }
  
  .font-space-grotesk {
    font-family: 'Space Grotesk', sans-serif;
  }
  
  h1, h2, h3, h4 {
    letter-spacing: 0.025em;
  }

  .vendor-section {
    padding: 40px 20px;
    text-align: center;
    background-color: #f9f9f9;
    margin: 40px 0;
  }
  
  .vendor-section button {
    background-color: #4CAF50;
    color: white;
    padding: 12px 24px;
    border: none;
    border-radius: 4px;
    font-size: 16px;
    cursor: pointer;
  }
  
  .vendor-section button:hover {
    background-color: #45a049;
  }

  /* Horizontal scroll styles for trending events */
  #events-grid {
    -webkit-overflow-scrolling: touch;
    scroll-behavior: smooth;
  }

  /* Mobile: smaller card width */
  @media (max-width: 640px) {
    #events-grid a {
      width: 280px !important;
    }
  }

  /* Landscape orientation adjustments (768×375) */
  @media (orientation: landscape) and (max-height: 500px) {
    /* Hero section landscape adjustments */
    section:first-of-type > div.relative {
      padding-top: 6rem !important;
    }
    
    section:first-of-type h1 {
      font-size: 3rem !important;
      margin-bottom: 1rem !important;
    }
    
    section:first-of-type p {
      font-size: 1.125rem !important;
      margin-bottom: 1.5rem !important;
    }
    
    section:first-of-type a {
      padding: 0.5rem 1.5rem !important;
    }
    
    /* Hide scroll indicator in landscape to avoid covering button */
    section:first-of-type > div.relative > div.absolute.bottom-10 {
      display: none !important;
    }

    /* Featured events landscape adjustments */
    #featured-events {
      padding-top: 3rem !important;
      padding-bottom: 3rem !important;
    }

    #featured-events > div:first-of-type {
      margin-bottom: 2rem !important;
      text-align: center !important;
      display: flex !important;
      flex-direction: column !important;
      align-items: center !important;
    }

    #featured-events > div:first-of-type h2 {
      font-size: 1.5rem !important;
      margin-bottom: 0.75rem !important;
      margin-left: auto !important;
      margin-right: auto !important;
    }

    #featured-events > div:first-of-type p {
      font-size: 0.875rem !important;
      margin-top: 0 !important;
      margin-left: auto !important;
      margin-right: auto !important;
    }
    
    /* Smaller cards for landscape */
    #events-grid a {
      width: 240px !important;
    }
    
    #events-grid .relative.h-64 {
      height: 7rem !important;
    }
    
    #events-grid .p-6 {
      padding: 0.5rem !important;
    }
    
    #events-grid h3 {
      font-size: 0.875rem !important;
      margin-bottom: 0.25rem !important;
      line-height: 1.2 !important;
    }
    
    #events-grid p {
      font-size: 0.7rem !important;
      margin-bottom: 0.25rem !important;
      line-height: 1.2 !important;
      display: -webkit-box !important;
      -webkit-line-clamp: 2 !important;
      line-clamp: 2 !important;
      -webkit-box-orient: vertical !important;
      overflow: hidden !important;
    }
    
    #events-grid .flex.items-center {
      font-size: 0.65rem !important;
    }
    
    #events-grid .flex.items-center svg {
      height: 0.65rem !important;
      width: 0.65rem !important;
      margin-right: 0.25rem !important;
    }
    
    #events-grid .flex.items-center.mt-2 {
      margin-top: 0.25rem !important;
    }
    
    #events-grid .flex.items-center.mt-3 {
      margin-top: 0.25rem !important;
    }

    /* Center the View All Events button */
    #featured-events > div.text-center {
      margin-top: 2rem !important;
      display: flex !important;
      justify-content: center !important;
      align-items: center !important;
    }

    #featured-events > div.text-center a {
      padding: 0.5rem 1.5rem !important;
      font-size: 0.875rem !important;
    }
  }
</style>