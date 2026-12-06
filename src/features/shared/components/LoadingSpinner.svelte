<script lang="ts">
  export let size: 'sm' | 'md' | 'lg' = 'md';

  const sizeClasses = {
    sm: 'h-6 w-6 border-2',      // 24px
    md: 'h-10 w-10 border-2',    // 40px
    lg: 'h-12 w-12 border-2'     // 48px
  };
</script>

<div class="animate-spin rounded-full border-t-green-500 border-b-green-500 border-l-transparent border-r-transparent {sizeClasses[size]}"></div>