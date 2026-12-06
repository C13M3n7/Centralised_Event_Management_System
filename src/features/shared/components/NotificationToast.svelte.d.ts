declare module '$features/shared/components/NotificationToast.svelte' {
  import { SvelteComponentTyped } from 'svelte';
  export interface NotificationToastProps {
    message: string;
    icon?: string;
    duration?: number;
    onClose?: () => void;
    index?: number;
  }
  export default class NotificationToast extends SvelteComponentTyped<NotificationToastProps> {}
}
