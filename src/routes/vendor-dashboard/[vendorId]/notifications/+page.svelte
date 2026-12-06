<!-- Order Notifications -->
<script lang="ts">
    import NotificationCard from '$features/profile/components/NotificationCard.svelte';
    import type { Notification } from '$features/profile/types/notification.model';
    import { auth, db } from '$lib/firebase';
    import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
  
    let vendorNotifications: Notification[] = [];
    let announcements: Notification[] = [];
    let loading = true;

    onMount(() => {
        const vendorId = $page.params.vendorId;
        let unsubscribeNotifications: (() => void) | null = null;
        let unsubscribeAnnouncements: (() => void) | null = null;

        const unsubscribeAuth = auth.onAuthStateChanged((user) => {
            if (user && vendorId) {
                // Listen for vendor-specific order notifications
                const notificationsQuery = query(
                    collection(db, 'notifications'),
                    where('vendorId', '==', vendorId),
                    orderBy('timestamp', 'desc'),
                    limit(20)
                );

                unsubscribeNotifications = onSnapshot(notificationsQuery, (snapshot) => {
                    vendorNotifications = snapshot.docs.map((doc) => {
                        const data = doc.data();
                        return {
                            id: parseInt(doc.id.slice(-3)) || Math.random(), // Convert to number for compatibility
                            title: data.message.includes('New order') ? 'New Order Received!' : 'Order Update',
                            message: data.message,
                            date: data.timestamp?.toDate().toLocaleDateString() || '',
                            icon: data.message.includes('New order') ? '🛒' : '✅',
                            unread: data.read === false
                        };
                    });
                });

                // Listen for announcements targeting vendor dashboard
                const announcementsQuery = query(
                    collection(db, 'admin_notifications'),
                    where('type', '==', 'announcement'),
                    where('targetDashboards', 'array-contains', 'vendor-dashboard'),
                    orderBy('createdAt', 'desc'),
                    limit(10)
                );

                unsubscribeAnnouncements = onSnapshot(announcementsQuery, (snapshot) => {
                    announcements = snapshot.docs.map((doc) => {
                        const data = doc.data();
                        return {
                            id: parseInt(doc.id.slice(-3)) || Math.random(),
                            title: data.isUrgent ? `🚨 URGENT: ${data.title}` : `📢 ${data.title}`,
                            message: data.message,
                            date: data.createdAt?.toDate().toLocaleDateString() || '',
                            icon: data.isUrgent ? '🚨' : '📢',
                            unread: true // Announcements are always shown as unread in notification pages
                        };
                    });
                    loading = false;
                });
            } else {
                loading = false;
            }
        });

        return () => {
            unsubscribeAuth();
            if (unsubscribeNotifications) unsubscribeNotifications();
            if (unsubscribeAnnouncements) unsubscribeAnnouncements();
        };
    });

    // Combine all notifications for display
    $: allNotifications = [...announcements, ...vendorNotifications].sort((a, b) => {
        // Sort by unread first, then by date (newer first)
        if (a.unread && !b.unread) return -1;
        if (!a.unread && b.unread) return 1;
        return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
</script>

<div style="padding: 3rem 5vw;">
    <h1 style="font-size: 2.5rem; font-weight: 700; margin-bottom: 2rem; color: #222;">
        Vendor Notifications
    </h1>

    {#if loading}
        <div style="text-align: center; padding: 2rem; color: #666;">
            Loading notifications...
        </div>
    {:else if allNotifications.length === 0}
        <div style="text-align: center; padding: 2rem; color: #666;">
            No notifications yet. Check back later for order updates and announcements.
        </div>
    {:else}
        {#each allNotifications as n}
            <NotificationCard {n} isVendor={true} />
        {/each}
    {/if}

    <div style="font-size: 1.2rem; margin-top: 4rem; color: #0077cc; text-align: center; cursor: pointer;">
        Missing updates? <br />
        <span style="text-decoration: underline;">Refresh the page</span>
    </div>
</div>
  