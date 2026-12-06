<script lang="ts">
  import { getFunctions, httpsCallable } from 'firebase/functions';
  import { getAuth } from 'firebase/auth';
  import { toast } from 'svelte-sonner';

  let adminEmail = '';
  let loading = false;

  const functions = getFunctions();
  const manageAdminRole = httpsCallable<{
    targetEmail: string;
    action: 'promote';
  }, {
    success: boolean;
    message: string;
    user?: {
      uid: string;
      email: string;
      newRole: string;
    };
  }>(functions, 'manageAdminRole');
</script>