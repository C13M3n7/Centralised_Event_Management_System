<script lang="ts">
  import { onMount } from 'svelte';
  
  let currentLang = 'en';
  let showDropdown = false;
  let switchingLanguage = false;
  
  const langNames: Record<string, string> = {
    'en': 'EN',
    'ms': 'MY',
    'zh-CN': 'CN'
  };
  
  const langFullNames: Record<string, string> = {
    'en': 'English',
    'ms': 'Malay',
    'zh-CN': 'Chinese'
  };

  // Function to get proper domain for cookies
  function getCookieDomain(): string {
    // On production, use the actual domain without www prefix for broader compatibility
    if (typeof window !== 'undefined') {
      const hostname = window.location.hostname;
      // For production domains, use the base domain (remove www)
      if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
        return hostname.replace(/^www\./, '');
      }
    }
    return '';
  }
  
  onMount(() => {
    // Add the Google Translate script if not already loaded
    if (!(window as any).googleTranslateElementInit) {
      if (!document.getElementById('google-translate-script')) {
        const script = document.createElement('script');
        script.id = 'google-translate-script';
        script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        document.head.appendChild(script);
      }
      
      // Define the initialization callback
      (window as any).googleTranslateElementInit = function() {
        if ((window as any).google && (window as any).google.translate) {
          new (window as any).google.translate.TranslateElement(
            {
              pageLanguage: 'en',
              includedLanguages: 'en,ms,zh-CN',
              layout: (window as any).google.translate.TranslateElement.InlineLayout.SIMPLE,
              autoDisplay: false // Prevent auto-display of banner
            },
            'google_translate_element'
          );
        }
      };
    }
    
    // Check for existing language cookie
    checkCurrentLanguage();
    
    // Enhanced banner hiding with better detection
    const hideGoogleBanner = () => {
      const selectors = [
        'iframe.goog-te-banner-frame',
        '.goog-te-banner-frame',
        'body > .skiptranslate',
        '.goog-te-balloon-frame'
      ];
      
      selectors.forEach(selector => {
        const elements = document.querySelectorAll(selector);
        elements.forEach(el => {
          const htmlEl = el as HTMLElement;
          htmlEl.style.display = 'none';
          htmlEl.style.visibility = 'hidden';
          htmlEl.style.height = '0';
          htmlEl.style.width = '0';
          htmlEl.style.opacity = '0';
          htmlEl.style.position = 'absolute';
          htmlEl.style.top = '-9999px';
          htmlEl.style.left = '-9999px';
          htmlEl.style.pointerEvents = 'none';
        });
      });
      
      // Reset body position and remove Google classes
      if (document.body.style.top) {
        document.body.style.top = '0';
      }
      document.body.classList.remove('translated-ltr', 'translated-rtl');
      
      // Remove Google toolbar if it appears
      const toolbar = document.querySelector('.goog-te-gadget');
      if (toolbar) {
        (toolbar as HTMLElement).style.display = 'none';
      }
    };
    
    // Run immediately and set up observer
    hideGoogleBanner();
    
    // Use MutationObserver to catch dynamically added elements
    const observer = new MutationObserver((mutations) => {
      let shouldHide = false;
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const element = node as Element;
            if (element.classList?.contains('goog-te-banner-frame') || 
                element.classList?.contains('skiptranslate') ||
                element.querySelector?.('.goog-te-banner-frame')) {
              shouldHide = true;
            }
          }
        });
      });
      if (shouldHide) {
        hideGoogleBanner();
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
    
    // Also check on interval for stubborn elements
    const interval = setInterval(hideGoogleBanner, 500);
    setTimeout(() => clearInterval(interval), 10000);
    
    // Close dropdown when clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.translate-container')) {
        showDropdown = false;
      }
    };
    
    document.addEventListener('click', handleClickOutside);
    
    return () => {
      clearInterval(interval);
      observer.disconnect();
      document.removeEventListener('click', handleClickOutside);
    };
  });
  
  function checkCurrentLanguage() {
    // First check the cookie
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'googtrans') {
        const lang = value.split('/')[2];
        if (lang && lang !== currentLang) {
          currentLang = lang;
          return;
        }
      }
    }
    
    // Fallback: check if Google Translate has already translated the page
    if (typeof window !== 'undefined') {
      const html = document.documentElement;
      const currentLangAttr = html.getAttribute('lang');
      if (currentLangAttr && currentLangAttr !== 'en') {
        currentLang = currentLangAttr;
      }
    }
  }
  
  function changeLanguage(langCode: string) {
    // Show loading overlay
    switchingLanguage = true;
    
    // Get proper domain for cookies
    const domain = getCookieDomain();
    
    // Clear existing translation cookies first
    document.cookie = `googtrans=; path=/; domain=${domain}; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    document.cookie = `googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    
    // Set new language cookie with proper domain handling
    const cookieValue = `/en/${langCode}`;
    if (domain) {
      document.cookie = `googtrans=${cookieValue}; path=/; domain=${domain}; max-age=31536000`; // 1 year
    }
    document.cookie = `googtrans=${cookieValue}; path=/; max-age=31536000`;
    
    // Also set a backup cookie we can read reliably
    document.cookie = `preferred_lang=${langCode}; path=/; max-age=31536000`;
    if (domain) {
      document.cookie = `preferred_lang=${langCode}; path=/; domain=${domain}; max-age=31536000`;
    }
    
    // Update current language and close dropdown
    currentLang = langCode;
    showDropdown = false;
    
    // Force Google Translate to re-initialize with new language
    if ((window as any).google && (window as any).google.translate) {
      const translateElement = (window as any).google.translate.TranslateElement();
      if (translateElement && translateElement.restore) {
        translateElement.restore();
      }
    }
    
    // Small delay to show the loading indicator before reload
    setTimeout(() => {
      window.location.reload();
    }, 500);
  }
  
  function toggleDropdown() {
    showDropdown = !showDropdown;
  }
</script>

<div class="translate-container notranslate relative">
  <div id="google_translate_element" style="display: none;"></div>
  
  <!-- Language Button with Dropdown -->
  <button
    on:click={toggleDropdown}
    class="flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-white/10 transition-all duration-200 text-neutral-200"
    type="button"
    aria-label="Change language"
    aria-expanded={showDropdown}
  >
    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-neutral-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
    </svg>
    <span class="text-sm font-medium text-neutral-200">{langNames[currentLang]}</span>
    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 text-neutral-200 transition-transform duration-200 {showDropdown ? 'rotate-180' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
    </svg>
  </button>
  
  <!-- Dropdown Menu -->
  {#if showDropdown}
    <div class="absolute right-0 top-full mt-2 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[120px] z-50">
      <button
        on:click={() => changeLanguage('en')}
        class="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 transition-colors {currentLang === 'en' ? 'bg-lime-50 text-lime-700 font-medium' : 'text-gray-700'}"
        type="button"
      >
        {langFullNames['en']}
      </button>
      <button
        on:click={() => changeLanguage('ms')}
        class="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 transition-colors {currentLang === 'ms' ? 'bg-lime-50 text-lime-700 font-medium' : 'text-gray-700'}"
        type="button"
      >
        {langFullNames['ms']}
      </button>
      <button
        on:click={() => changeLanguage('zh-CN')}
        class="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 transition-colors {currentLang === 'zh-CN' ? 'bg-lime-50 text-lime-700 font-medium' : 'text-gray-700'}"
        type="button"
      >
        {langFullNames['zh-CN']}
      </button>
    </div>
  {/if}
</div>

<!-- Loading Overlay -->
{#if switchingLanguage}
  <div class="fixed inset-0 z-[9999] flex flex-col items-center justify-center pt-30">
    <div class="bg-white rounded-2xl shadow-2xl p-8 flex flex-col items-center gap-4 max-w-sm mx-4">
      <!-- Animated Globe Icon -->
      <div class="relative">
        <svg class="w-16 h-16 text-lime-500 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
        </svg>
        <div class="absolute inset-0 flex items-center justify-center">
          <div class="w-20 h-20 border-4 border-lime-500/30 border-t-lime-500 rounded-full animate-spin"></div>
        </div>
      </div>
      
      <!-- Loading Text -->
      <div class="text-center">
        <h3 class="text-xl font-bold text-gray-900 mb-2">Switching Language</h3>
        <p class="text-sm text-gray-600">Please wait while we change to <span class="font-semibold text-lime-600">{langFullNames[currentLang]}</span>...</p>
      </div>
      
      <!-- Progress Bar -->
      <div class="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
        <div class="h-full bg-gradient-to-r from-lime-400 to-lime-600 rounded-full animate-progress"></div>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Hide the Google Translate element but keep it in DOM */
  #google_translate_element {
    position: absolute;
    left: -9999px;
    opacity: 0;
    pointer-events: none;
    width: 0;
    height: 0;
    overflow: hidden;
  }
  
  /* Enhanced Google Translate hiding */
  :global(iframe.goog-te-banner-frame),
  :global(.goog-te-banner-frame),
  :global(body > .skiptranslate),
  :global(.goog-te-balloon-frame),
  :global(.goog-te-menu-frame),
  :global(.goog-te-ftab-frame),
  :global(.goog-te-gadget) {
    display: none !important;
    visibility: hidden !important;
    height: 0 !important;
    width: 0 !important;
    opacity: 0 !important;
    pointer-events: none !important;
    position: absolute !important;
    top: -9999px !important;
    left: -9999px !important;
  }
  
  :global(body) {
    top: 0 !important;
    position: static !important;
  }
  
  :global(body.translated-ltr),
  :global(body.translated-rtl) {
    top: 0 !important;
    margin-top: 0 !important;
    position: static !important;
  }
  
  /* Hide the default dropdown */
  :global(.goog-te-combo) {
    display: none !important;
  }
  
  /* Progress bar animation */
  @keyframes progress {
    0% {
      width: 0%;
    }
    100% {
      width: 100%;
    }
  }
  
  :global(.animate-progress) {
    animation: progress 2s ease-in-out infinite;
  }
</style>