<script lang="ts">
  import NotificationCard from '$features/profile/components/NotificationCard.svelte';
  import type { Notification } from '$features/profile/types/notification.model';
  import { auth, db } from '$lib/firebase';
  import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';

  let announcements: Notification[] = [];
  let loading = true;

  onMount(() => {
    const userId = $page.params.userId;
    let unsubscribeAnnouncements: (() => void) | null = null;

    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      if (user && userId === user.uid) {
        // Listen for announcements targeting user dashboard
        const announcementsQuery = query(
          collection(db, 'admin_notifications'),
          where('type', '==', 'announcement'),
          where('targetDashboards', 'array-contains', 'user-dashboard'),
          orderBy('createdAt', 'desc'),
          limit(20)
        );

        unsubscribeAnnouncements = onSnapshot(announcementsQuery, (snapshot) => {
          announcements = snapshot.docs.map((doc) => {
            const data = doc.data();
            return {
              id: parseInt(doc.id.slice(-3)) || Math.random(),
              title: data.isUrgent ? `🚨 URGENT: ${data.title}` : data.title,
              message: data.message,
              date: data.createdAt?.toDate().toLocaleDateString() || '',
              icon: data.isUrgent ? '🚨' : getCategoryIcon(data.category),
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
      if (unsubscribeAnnouncements) unsubscribeAnnouncements();
    };
  });

  function getCategoryIcon(category: string): string {
    switch (category) {
      case 'system': return '🔧';
      case 'maintenance': return '⚠️';
      case 'security': return '🔒';
      case 'urgent': return '🚨';
      case 'promotion': return '🎉';
      default: return '📢';
    }
  }
</script>

<div style="width: 100%; min-height: 100vh; padding: 3rem 5vw; background-color: #f9f9f9; box-sizing: border-box;">
  <h1 style="font-size: 2.5rem; font-weight: 700; margin-bottom: 2rem; color: #222;">
    Notifications
  </h1>

  {#if loading}
    <div style="text-align: center; padding: 2rem; color: #666;">
      Loading notifications...
    </div>
  {:else if announcements.length === 0}
    <div style="text-align: center; padding: 2rem; color: #666;">
      No notifications yet. Check back later for announcements and updates.
    </div>
  {:else}
    {#each announcements as n}
      <NotificationCard {n} />
    {/each}
  {/if}

  <div style="font-size: 1.2rem; margin-top: 4rem; color: #0077cc; cursor: pointer; text-align: center;">
    Missing notifications? <br />
    <strong>Refresh the page for latest updates.</strong>
  </div>
</div>
