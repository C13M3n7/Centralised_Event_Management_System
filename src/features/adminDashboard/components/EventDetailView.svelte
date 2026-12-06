<!-- src/features/adminDashboard/components/EventDetailView.svelte -->
<!-- src/features/adminDashboard/components/EventDetailView.svelte -->
<!-- src/features/adminDashboard/components/EventDetailView.svelte -->
<script lang="ts">
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import { db } from '$lib/firebase';
    import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
    import { deleteFile } from '$features/shared/services/storage';
    import { toast } from 'svelte-sonner';
    import EventForm from './EventForm.svelte';
    import VendorManager from './VendorManager.svelte';
    import TableQRGenerator from './TableQRGenerator.svelte';
    import VendorFormBuilder from './VendorFormBuilder.svelte'; // Updated import
    import EventVendorManager from './EventVendorManager.svelte';
    import type { AppEvent } from '$features/shared/types/event';
    import { assertDefined } from '$lib/utils'; 

    export let event: AppEvent;
    export let fullScreen = false;

    const dispatch = createEventDispatcher();
  
    let isEditing = false;
    let isDeleting = false;
    let deleteConfirmation = '';
    let isProcessing = false;
    let activeTab = 'overview'; // New: Tab management

    // Lock body scroll when modal is open (not fullscreen)
    $: if (typeof document !== 'undefined') {
        if (!fullScreen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
    }

    onDestroy(() => {
        if (typeof document !== 'undefined') {
            document.body.style.overflow = '';
        }
    });
  
    /**
     * Handles saving updated event data
     *  @param updatedEvent - The new event data to save
     */
    async function handleSave(updatedEvent: AppEvent) {
        console.log('🔄 EventDetailView: handleSave called with:', updatedEvent);
        isProcessing = true;
        try {
            assertDefined(event.id, "Event ID is required");
            console.log('✅ Event ID confirmed:', event.id);

            // Create clean update object without undefined fields
            const updateData = Object.fromEntries(
                Object.entries(updatedEvent).filter(([_, v]) => v !== undefined)
            );
            
            delete updateData.id;
            console.log('📝 Update data prepared:', updateData);

            const eventRef = doc(db, 'events', event.id);
            console.log('🔥 Updating Firestore document...');
            await updateDoc(eventRef, updateData);
            console.log('✅ Firestore update successful');
            
            // Update local state
            event = { ...event, ...updatedEvent };
            toast.success('Event updated successfully');
            isEditing = false;
            console.log('✅ Modal should close now (isEditing = false)');
            
            dispatch('updated', { detail: event });
            console.log('✅ Updated event dispatched');
        } catch (error) {
            console.error('❌ Save failed:', error);
            toast.error('Failed to update event');
        } finally {
            isProcessing = false;
            console.log('🔄 Processing completed');
        }
    }

    /**
     * Handles event deletion with confirmation
     */
    async function handleDelete() {
        if (deleteConfirmation !== 'DELETE') return;
        
        isProcessing = true;
        try {
            assertDefined(event.id, "Event ID is required");
            
            const deletePromises = [];
            if (event.imageUrl) deletePromises.push(deleteFile(event.imageUrl));
            if (event.layoutImageUrl) deletePromises.push(deleteFile(event.layoutImageUrl));
            if (event.eventBriefUrl) deletePromises.push(deleteFile(event.eventBriefUrl));
            
            await Promise.all(deletePromises);
            
            const eventRef = doc(db, 'events', event.id);
            await deleteDoc(eventRef);
            
            toast.success('Event deleted successfully');
            dispatch('deleted', { detail: event.id });
        } catch (error) {
            toast.error('Failed to delete event');
            console.error(error);
        } finally {
            isProcessing = false;
        }
    }

    // Handle form builder events
    function handleFormSaved(e: CustomEvent) {
        toast.success('Vendor form saved successfully');
    }

    // Handle edit form events
    function handleEditSave(e: CustomEvent) {
        handleSave(e.detail);
    }
</script>

{#if fullScreen}
    <!-- Full-screen Container -->
    <div class="min-h-screen bg-gray-50">
        <!-- Header with close button -->
        <div class="bg-white border-b border-gray-200 px-6 py-4 sm:px-8 relative">
            <!-- Close button - positioned at top right with improved contrast -->
            <button
                type="button"
                class="absolute top-4 right-4 sm:right-6 rounded-lg bg-red-500 hover:bg-red-600 text-white shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 p-2.5 transition-all transform hover:scale-105"
                on:click={() => dispatch('close')}
                aria-label="Close event details"
                title="Close"
            >
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
            </button>
            
            <!-- Header content -->
            <div class="pr-12">
                {#if event}
                    <div>
                        <h1 class="text-2xl font-bold text-gray-900">{event.title}</h1>
                        <div class="mt-1 flex items-center space-x-3">
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                                {event.category}
                            </span>
                            <!-- Status Badge -->
                            {#if event.startDate && event.endDate}
                                {@const now = new Date()}
                                {@const start = new Date(event.startDate)}
                                {@const end = new Date(event.endDate)}
                                {#if start <= now && end >= now}
                                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                        <div class="w-1.5 h-1.5 bg-green-400 rounded-full mr-1.5"></div>
                                        Live Now
                                    </span>
                                {:else if start > now}
                                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                                        <div class="w-1.5 h-1.5 bg-orange-400 rounded-full mr-1.5"></div>
                                        Upcoming
                                    </span>
                                {:else}
                                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                                        <div class="w-1.5 h-1.5 bg-gray-400 rounded-full mr-1.5"></div>
                                        Completed
                                    </span>
                                {/if}
                            {/if}
                        </div>
                    </div>
                {:else}
                    <div>
                        <h1 class="text-2xl font-bold text-gray-900">Loading...</h1>
                    </div>
                {/if}
            </div>
            
            {#if event}
            <!-- Tab Navigation -->
            <div class="flex space-x-1 bg-gray-100 rounded-lg p-1 mt-4">
                <button
                    class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'overview' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                    on:click={() => activeTab = 'overview'}
                >
                    Overview
                </button>
                <button
                    class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'vendors' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                    on:click={() => activeTab = 'vendors'}
                >
                    Vendors
                </button>
                <button
                    class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'vendor-registration' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                    on:click={() => activeTab = 'vendor-registration'}
                >
                    Vendor Registration
                </button>
                <button
                    class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'qr-codes' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                    on:click={() => activeTab = 'qr-codes'}
                >
                    QR Codes
                </button>
            </div>
            
            <!-- Action Buttons -->
            <div class="flex space-x-2 mt-4">
                <button 
                    on:click={() => isEditing = true}
                    class="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Edit Event"
                    aria-label="Edit Event"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                    </svg>
                </button>
                <button 
                    on:click={() => isDeleting = true}
                    class="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete Event"
                    aria-label="Delete Event"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
                    </svg>
                </button>
            </div>
            {/if}
        </div>
        
        <!-- Full-screen Content Area -->
        <div class="px-6 py-8 sm:px-8">
            <div class="w-full">
                {#if event}
                {#if isEditing}
                    <!-- Edit Mode -->
                    <EventForm 
                        eventId={event.id}
                        bind:event={event}
                        on:save={handleEditSave}
                        on:cancel={() => isEditing = false}
                        disabled={isProcessing}
                    />
                {:else}
                    <!-- View Mode - Tab Content -->
                    {#if activeTab === 'overview'}
                        <!-- Overview Tab -->
                        <div class="space-y-6">
                            <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <!-- Event Details -->
                                <div class="space-y-6">
                                    <div class="bg-white rounded-lg p-6 shadow-sm">
                                        <h3 class="text-lg font-semibold text-gray-900 mb-4">Event Details</h3>
                                        <div class="space-y-4">
                                            <div>
                                                <span class="text-sm font-medium text-gray-500">Date & Time</span>
                                                <p class="text-gray-900">{event.startDate} {event.startTime} - {event.endDate} {event.endTime}</p>
                                            </div>
                                            <div>
                                                <span class="text-sm font-medium text-gray-500">Location</span>
                                                <p class="text-gray-900">{event.locationName}</p>
                                                <a href={event.location} target="_blank" class="text-blue-600 hover:underline text-sm">
                                                    View on Google Maps
                                                </a>
                                            </div>
                                            <div>
                                                <span class="text-sm font-medium text-gray-500">Expected Attendees</span>
                                                <p class="text-gray-900">{event.expectedAttendees}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <!-- Event Description -->
                                    <div class="bg-white rounded-lg p-6 shadow-sm">
                                        <h3 class="text-lg font-semibold text-gray-900 mb-4">Description</h3>
                                        <p class="text-gray-700">{event.description}</p>
                                        {#if event.tagline}
                                            <p class="text-gray-600 italic mt-2">"{event.tagline}"</p>
                                        {/if}
                                    </div>
                                </div>

                                <!-- Media & Files -->
                                <div class="space-y-6">
                                    {#if event.imageUrl}
                                        <div class="bg-white rounded-lg p-6 shadow-sm">
                                            <h3 class="text-lg font-semibold text-gray-900 mb-4">Event Banner</h3>
                                            <img src={event.imageUrl} alt="Event banner" class="w-full rounded-lg shadow-sm" />
                                        </div>
                                    {/if}

                                    {#if event.layoutImageUrl}
                                        <div class="bg-white rounded-lg p-6 shadow-sm">
                                            <h3 class="text-lg font-semibold text-gray-900 mb-4">Venue Layout</h3>
                                            <img src={event.layoutImageUrl} alt="Venue layout" class="w-full rounded-lg shadow-sm" />
                                        </div>
                                    {/if}

                                    {#if event.eventBriefUrl}
                                        <div class="bg-white rounded-lg p-6 shadow-sm">
                                            <h3 class="text-lg font-semibold text-gray-900 mb-4">Event Brief</h3>
                                            <a 
                                                href={event.eventBriefUrl} 
                                                target="_blank" 
                                                class="inline-flex items-center text-blue-600 hover:text-blue-800"
                                            >
                                                <svg class="h-5 w-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                                </svg>
                                                Download Event Brief (PDF)
                                            </a>
                                        </div>
                                    {/if}
                                </div>
                            </div>
                        </div>

                    {:else if activeTab === 'vendors'}
                        <!-- Vendors Tab -->
                        <div class="space-y-6">
                            <div class="flex justify-between items-center">
                                <div>
                                    <h3 class="text-lg font-semibold text-gray-900">Event Vendors</h3>
                                    <p class="text-sm text-gray-600">Manage vendors who have applied and been approved for this event</p>
                                </div>
                                <div class="flex space-x-3">
                                    <button 
                                        class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                                        on:click={() => window.location.href = '/admin-dashboard/vendors'}
                                        title="Review all vendor applications"
                                    >
                                        📋 Review Applications
                                    </button>
                                    <button 
                                        class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                                        on:click={() => activeTab = 'vendor-registration'}
                                        title="Manage vendor registration forms and applications"
                                    >
                                        ⚙️ Registration Setup
                                    </button>
                                </div>
                            </div>
                            <EventVendorManager eventId={event.id} />
                        </div>

                    {:else if activeTab === 'vendor-registration'}
                        <!-- Vendor Registration Tab -->
                        <div class="space-y-6">
                            <div class="flex justify-between items-center">
                                <div>
                                    <h3 class="text-lg font-semibold text-gray-900">Vendor Registration Management</h3>
                                    <p class="text-sm text-gray-600">Create registration forms, review applications, and manage the vendor application process</p>
                                </div>
                            </div>
                            
                            <VendorFormBuilder 
                                eventId={event.id}
                                showEventSelector={false}
                                compactMode={false}
                                on:saved={handleFormSaved}
                                on:close={() => {
                                    console.log('Form builder closed');
                                }}
                            />
                        </div>

                    {:else if activeTab === 'qr-codes'}
                        <!-- QR Codes Tab -->
                        <div class="space-y-6">
                            <TableQRGenerator eventId={event.id} />
                        </div>
                    {/if}
                {/if}
                {:else}
                <div class="text-center py-8">
                    <p class="text-gray-500">Event data not available.</p>
                </div>
                {/if}
            </div>
        </div>
    </div>
{:else}
    <!-- Modal Container -->
    <div class="fixed inset-0 z-50 overflow-y-auto">
        <!-- Backdrop -->
        <div 
            class="fixed inset-0 bg-black bg-opacity-75 transition-opacity" 
            on:click={() => dispatch('close')}
            on:keydown={(e) => e.key === 'Escape' && dispatch('close')}
            role="button"
            tabindex="0"
            aria-label="Close modal"
        ></div>
        
        <!-- Modal Content -->
        <div class="flex min-h-full items-center justify-center p-4">
            <div class="relative bg-white rounded-lg shadow-xl w-full max-w-7xl max-h-[95vh] overflow-hidden">
                {#if event}
                <!-- Header -->
                <div class="flex items-center justify-between p-6 border-b border-gray-200 bg-white sticky top-0 z-10">
                    <div class="flex items-center space-x-4">
                        <h2 class="text-2xl font-bold text-gray-900">{event.title}</h2>
                        <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                            {event.category}
                        </span>
                    </div>
                    
                    <div class="flex items-center space-x-3">
                        <!-- Tab Navigation -->
                        <div class="flex space-x-1 bg-gray-100 rounded-lg p-1">
                            <button
                                class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'overview' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                                on:click={() => activeTab = 'overview'}
                            >
                                Overview
                            </button>
                            <button
                                class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'vendors' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                                on:click={() => activeTab = 'vendors'}
                            >
                                Vendors
                            </button>
                            <button
                                class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'vendor-registration' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                                on:click={() => activeTab = 'vendor-registration'}
                            >
                                Vendor Registration
                            </button>
                            <button
                                class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'qr-codes' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}"
                                on:click={() => activeTab = 'qr-codes'}
                            >
                                QR Codes
                            </button>
                        </div>

                        <!-- Action Buttons -->
                        <div class="flex space-x-2">
                            <button 
                                on:click={() => isEditing = true}
                                class="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Edit Event"
                                aria-label="Edit Event"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                                </svg>
                            </button>
                            <button 
                                on:click={() => isDeleting = true}
                                class="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Delete Event"
                                aria-label="Delete Event"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
                                </svg>
                            </button>
                            <button 
                                on:click={() => dispatch('close')}
                                class="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
                                title="Close"
                                aria-label="Close Modal"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Content Area -->
                <div class="overflow-y-auto max-h-[calc(95vh-80px)]">
                    <div class="p-6">
                        {#if isEditing}
                            <!-- Edit Mode -->
                            <EventForm 
                                eventId={event.id}
                                bind:event={event}
                                on:save={handleEditSave}
                                on:cancel={() => isEditing = false}
                                disabled={isProcessing}
                            />
                        {:else}
                            <!-- View Tabs -->
                            {#if activeTab === 'overview'}
                                <!-- Event Overview Tab -->
                                <div class="space-y-6">
                                    <!-- Event Image -->
                                    {#if event.imageUrl}
                                        <div class="aspect-video rounded-lg overflow-hidden bg-gray-100">
                                            <img src={event.imageUrl} alt={event.title} class="w-full h-full object-cover">
                                        </div>
                                    {/if}

                                    <!-- Event Details Grid -->
                                    <div class="grid md:grid-cols-2 gap-6">
                                        <div class="space-y-4">
                                            <div>
                                                <h3 class="text-sm font-medium text-gray-500 mb-1">Description</h3>
                                                <p class="text-gray-900">{event.description || 'No description available'}</p>
                                            </div>
                                            
                                            <div>
                                                <h3 class="text-sm font-medium text-gray-500 mb-1">Date & Time</h3>
                                                <p class="text-gray-900">
                                                    {event.startDate ? new Date(event.startDate).toLocaleString() : 'TBD'}
                                                    {#if event.endDate && event.endDate !== event.startDate}
                                                        - {new Date(event.endDate).toLocaleString()}
                                                    {/if}
                                                </p>
                                            </div>

                                            <div>
                                                <h3 class="text-sm font-medium text-gray-500 mb-1">Location</h3>
                                                <p class="text-gray-900">{event.location || 'Location TBD'}</p>
                                            </div>
                                        </div>

                                        <div class="space-y-4">
                                            <div>
                                                <h3 class="text-sm font-medium text-gray-500 mb-1">Expected Attendees</h3>
                                                <p class="text-gray-900">{event.expectedAttendees || 'Not specified'}</p>
                                            </div>

                                            <div>
                                                <h3 class="text-sm font-medium text-gray-500 mb-1">Price</h3>
                                                <p class="text-gray-900">
                                                    {event.price ? `RM ${event.price}` : 'Free'}
                                                </p>
                                            </div>

                                            <div>
                                                <h3 class="text-sm font-medium text-gray-500 mb-1">Status</h3>
                                                {#if event.startDate && event.endDate}
                                                    {@const now = new Date()}
                                                    {@const start = new Date(event.startDate)}
                                                    {@const end = new Date(event.endDate)}
                                                    {#if start <= now && end >= now}
                                                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                                        Live Now
                                                    </span>
                                                {:else if start > now}
                                                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                                                        Upcoming
                                                    </span>
                                                    {:else}
                                                        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                                                            Completed
                                                        </span>
                                                    {/if}
                                                {/if}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                            {:else if activeTab === 'vendors'}
                                <!-- Vendors Tab -->
                                <div class="space-y-6">
                                    <VendorManager />
                                </div>

                            {:else if activeTab === 'vendor-registration'}
                                <!-- Vendor Registration Tab -->
                                <div class="space-y-6">
                                    <VendorFormBuilder 
                                        eventId={event.id} 
                                        on:formSaved={handleFormSaved}
                                    />
                                </div>

                            {:else if activeTab === 'qr-codes'}
                                <!-- QR Codes Tab -->
                                <div class="space-y-6">
                                    <TableQRGenerator eventId={event.id} />
                                </div>
                            {/if}
                        {/if}
                    </div>
                </div>
                {/if}
            </div>
        </div>
    </div>
{/if}

<!-- Delete Confirmation Modal -->
{#if isDeleting}
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-60">
        <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 class="text-lg font-bold mb-4 text-red-600">Confirm Deletion</h3>
            <p class="mb-4 text-gray-700">This will permanently delete the event and all associated data. This action cannot be undone.</p>
            <p class="mb-4 font-medium">Type <strong>DELETE</strong> to confirm:</p>
            
            <input 
                type="text" 
                bind:value={deleteConfirmation}
                class="w-full p-3 border border-gray-300 rounded-lg mb-4 focus:ring-2 focus:ring-red-500 focus:border-transparent"
                placeholder="Type DELETE here"
            />
            
            <div class="flex justify-end space-x-3">
                <button 
                    on:click={() => { isDeleting = false; deleteConfirmation = ''; }}
                    class="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    disabled={isProcessing}
                >
                    Cancel
                </button>
                <button 
                    on:click={handleDelete}
                    disabled={deleteConfirmation !== 'DELETE' || isProcessing}
                    class="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                    {isProcessing ? 'Deleting...' : 'Delete Permanently'}
                </button>
            </div>
        </div>
    </div>
{/if}