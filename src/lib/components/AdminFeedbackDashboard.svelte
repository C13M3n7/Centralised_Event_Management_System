<script lang="ts">
  import { onMount } from 'svelte';
  import { writable, derived, get } from 'svelte/store';
  import { page } from '$app/stores';

  type Urgency = 'low' | 'medium' | 'high' | 'critical' | string;

  interface Note {
    timestamp: string;
    content: string;
  }

  interface Feedback {
    id?: string;
    timestamp: string;
    rating?: number;
    category?: string;
    urgency?: Urgency;
    page?: string;
    feedback?: string;
    email?: string;
    userAgent?: string;
    screenResolution?: string;
    timeOnPage?: number;
    scrollDepth?: number;
    interactionCount?: number;
    resolved?: boolean;
    notes?: Note[];
  }

  interface Analytics {
    totalFeedback: number;
    averageRating: number;
    categoryBreakdown: Record<string, number>;
    urgencyBreakdown: Record<string, number>;
    sentimentTrend: any[];
    recentFeedback: Feedback[];
  }

  // Store for feedback data
  const feedbackData = writable<Feedback[]>([]);
  const isLoading = writable<boolean>(true);
  const error = writable<string | null>(null);

  // Filters
  const selectedCategory = writable<string>('all');
  const selectedUrgency = writable<string>('all');
  const selectedTimeRange = writable<string>('all');
  const searchQuery = writable<string>('');
  const sortBy = writable<string>('timestamp');
  const sortOrder = writable<string>('desc');

  // Pagination
  const currentPage = writable<number>(1);
  const itemsPerPage = writable<number>(25);

  // Analytics
  const analytics = writable<Analytics>({
    totalFeedback: 0,
    averageRating: 0,
    categoryBreakdown: {},
    urgencyBreakdown: {},
    sentimentTrend: [],
    recentFeedback: []
  });

  // Categories and urgency levels (matching the widget)
  const categories = [
    { value: 'general', label: 'General Feedback', emoji: '💬' },
    { value: 'bug', label: 'Bug Report', emoji: '🐛' },
    { value: 'feature', label: 'Feature Request', emoji: '✨' },
    { value: 'ui-ux', label: 'UI/UX Issue', emoji: '🎨' },
    { value: 'performance', label: 'Performance', emoji: '⚡' },
    { value: 'navigation', label: 'Navigation', emoji: '🧭' },
    { value: 'accessibility', label: 'Accessibility', emoji: '♿' }
  ];

  const urgencyLevels = [
    { value: 'low', label: 'Low', color: 'bg-green-100 text-green-800 border-green-300' },
    { value: 'medium', label: 'Medium', color: 'bg-yellow-100 text-yellow-800 border-yellow-300' },
    { value: 'high', label: 'High', color: 'bg-red-100 text-red-800 border-red-300' },
    { value: 'critical', label: 'Critical', color: 'bg-red-200 text-red-900 border-red-400' }
  ];

  const timeRanges = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
    { value: 'quarter', label: 'This Quarter' },
    { value: 'all', label: 'All Time' }
  ];

  // Filtered and sorted feedback
  const filteredFeedback = derived(
    [feedbackData, selectedCategory, selectedUrgency, selectedTimeRange, searchQuery, sortBy, sortOrder],
    ([$feedbackData, $selectedCategory, $selectedUrgency, $selectedTimeRange, $searchQuery, $sortBy, $sortOrder]) => {
      let filtered = [...$feedbackData];

      // Apply filters
      if ($selectedCategory !== 'all') {
        filtered = filtered.filter(item => item.category === $selectedCategory);
      }

      if ($selectedUrgency !== 'all') {
        filtered = filtered.filter(item => item.urgency === $selectedUrgency);
      }

      if ($selectedTimeRange !== 'all') {
        const now = new Date();
        const timeLimit = new Date();
        
        switch ($selectedTimeRange) {
          case 'today':
            timeLimit.setHours(0, 0, 0, 0);
            break;
          case 'week':
            timeLimit.setDate(now.getDate() - 7);
            break;
          case 'month':
            timeLimit.setMonth(now.getMonth() - 1);
            break;
          case 'quarter':
            timeLimit.setMonth(now.getMonth() - 3);
            break;
        }
        
        filtered = filtered.filter(item => new Date(item.timestamp) >= timeLimit);
      }

      if ($searchQuery.trim()) {
        const query = $searchQuery.toLowerCase();
        filtered = filtered.filter(item =>
          item.feedback?.toLowerCase().includes(query) ||
          item.email?.toLowerCase().includes(query) ||
          item.page?.toLowerCase().includes(query)
        );
      }

      // Apply sorting
      filtered.sort((a, b) => {
        let aVal, bVal;
        
        switch ($sortBy) {
          case 'rating':
            aVal = a.rating;
            bVal = b.rating;
            break;
          case 'urgency':
            const urgencyOrder: Record<string, number> = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1 };
            aVal = urgencyOrder[a.urgency || 'low'];
            bVal = urgencyOrder[b.urgency || 'low'];
            break;
          case 'category':
            aVal = a.category;
            bVal = b.category;
            break;
          default:
            aVal = new Date(a.timestamp);
            bVal = new Date(b.timestamp);
        }

        if ($sortOrder === 'desc') {
          return (bVal ?? 0) > (aVal ?? 0) ? 1 : -1;
        }
        return (aVal ?? 0) > (bVal ?? 0) ? 1 : -1;
      });

      return filtered;
    }
  );

  // Paginated feedback
  const paginatedFeedback = derived(
    [filteredFeedback, currentPage, itemsPerPage],
    ([$filteredFeedback, $currentPage, $itemsPerPage]) => {
      const start = ($currentPage - 1) * $itemsPerPage;
      const end = start + $itemsPerPage;
      return $filteredFeedback.slice(start, end);
    }
  );

  const totalPages = derived(
    [filteredFeedback, itemsPerPage],
    ([$filteredFeedback, $itemsPerPage]) => Math.ceil($filteredFeedback.length / $itemsPerPage)
  );

  // Real-time updates (optional)
  let updateInterval: NodeJS.Timeout;
  
  onMount(() => {
    // Initial data load
    loadFeedbackData();
    loadAnalytics();
    
    // Set up real-time updates
    updateInterval = setInterval(loadFeedbackData, 30000); // Update every 30 seconds
    
    return () => {
      if (updateInterval) clearInterval(updateInterval);
    };
  });

  async function loadFeedbackData() {
    try {
      isLoading.set(true);
      const response = await fetch('/api/feedback');
      if (response.ok) {
        const data = await response.json();
        feedbackData.set(data.feedback || []);
      } else {
        throw new Error('Failed to load feedback data');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
      error.set(errorMessage);
      console.error('Error loading feedback:', err);
    } finally {
      isLoading.set(false);
    }
  }

  async function loadAnalytics() {
    try {
      const response = await fetch('/api/feedback/analytics');
      if (response.ok) {
        const data = await response.json();
        analytics.set(data);
      }
    } catch (err) {
      console.error('Error loading analytics:', err);
    }
  }

  function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getCategoryInfo(category: string) {
    return categories.find(c => c.value === category) || { emoji: '❓', label: category };
  }

  function getUrgencyInfo(urgency: string) {
    return urgencyLevels.find(u => u.value === urgency) || urgencyLevels[0];
  }

  function renderStars(rating: number = 0): string {
    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
  }

  function convertToCSV(data: Feedback[]): string {
    const headers = [
      'ID', 'Timestamp', 'Rating', 'Category', 'Urgency', 'Page', 'Feedback', 
      'Email', 'User Agent', 'Screen Resolution', 'Time on Page', 'Scroll Depth'
    ];
    
    const rows = data.map(item => [
      item.id || '',
      item.timestamp,
      item.rating || 0,
      item.category || '',
      item.urgency || '',
      item.page || '',
      `"${(item.feedback || '').replace(/"/g, '""')}"`,
      item.email || '',
      `"${item.userAgent || ''}"`,
      item.screenResolution || '',
      Math.round((item.timeOnPage || 0) / 1000),
      item.scrollDepth || 0
    ]);

    return [headers, ...rows].map(row => row.join(',')).join('\n');
  }

  function downloadCSV(csvContent: string, filename: string): void {
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }

  function exportFeedback(): void {
    const data = get(filteredFeedback);
    const csv = convertToCSV(data);
    downloadCSV(csv, 'feedback-export.csv');
  }

  async function markAsResolved(feedbackId: string): Promise<void> {
    try {
      const response = await fetch(`/api/feedback/${feedbackId}/resolve`, {
        method: 'PATCH'
      });
      if (response.ok) {
        await loadFeedbackData();
      }
    } catch (err) {
      console.error('Error marking as resolved:', err);
    }
  }

  async function addNote(feedbackId: string, note: string): Promise<void> {
    try {
      const response = await fetch(`/api/feedback/${feedbackId}/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note })
      });
      if (response.ok) {
        await loadFeedbackData();
      }
    } catch (err) {
      console.error('Error adding note:', err);
    }
  }
</script>

<div class="feedback-dashboard">
  <!-- Header -->
  <div class="dashboard-header">
    <div class="header-content">
      <h1>📊 Feedback Dashboard</h1>
      <p>Monitor user feedback and improve your event management system</p>
    </div>
    
    <div class="header-actions">
      <button on:click={loadFeedbackData} class="refresh-btn" disabled={$isLoading}>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
        {$isLoading ? 'Refreshing...' : 'Refresh'}
      </button>
      
      <button on:click={exportFeedback} class="export-btn">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        Export CSV
      </button>
    </div>
  </div>

  <!-- Analytics Overview -->
  <div class="analytics-section">
    <div class="analytics-grid">
      <div class="stat-card">
        <div class="stat-icon">📝</div>
        <div class="stat-content">
          <div class="stat-number">{$analytics.totalFeedback}</div>
          <div class="stat-label">Total Feedback</div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-icon">⭐</div>
        <div class="stat-content">
          <div class="stat-number">{$analytics.averageRating?.toFixed(1) || '0.0'}</div>
          <div class="stat-label">Average Rating</div>
        </div>
      </div>
      
      <div class="stat-card critical">
        <div class="stat-icon">🚨</div>
        <div class="stat-content">
          <div class="stat-number">{$analytics.urgencyBreakdown?.critical || 0}</div>
          <div class="stat-label">Critical Issues</div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-icon">🐛</div>
        <div class="stat-content">
          <div class="stat-number">{$analytics.categoryBreakdown?.bug || 0}</div>
          <div class="stat-label">Bug Reports</div>
        </div>
      </div>
    </div>
  </div>

  <!-- Filters -->
  <div class="filters-section">
    <div class="filters-grid">
      <div class="filter-group">
        <label for="category">Category</label>
        <select id="category" bind:value={$selectedCategory} class="filter-select">
          <option value="all">All Categories</option>
          {#each categories as category}
            <option value={category.value}>{category.emoji} {category.label}</option>
          {/each}
        </select>
      </div>
      
      <div class="filter-group">
        <label for="urgency">Urgency</label>
        <select id="urgency" bind:value={$selectedUrgency} class="filter-select">
          <option value="all">All Urgency</option>
          {#each urgencyLevels as urgency}
            <option value={urgency.value}>{urgency.label}</option>
          {/each}
        </select>
      </div>
      
      <div class="filter-group">
        <label for="timerange">Time Range</label>
        <select id="timerange" bind:value={$selectedTimeRange} class="filter-select">
          {#each timeRanges as range}
            <option value={range.value}>{range.label}</option>
          {/each}
        </select>
      </div>
      
      <div class="filter-group">
        <label for="search">Search</label>
        <input 
          id="search" 
          type="text" 
          bind:value={$searchQuery}
          placeholder="Search feedback, email, or page..."
          class="filter-input"
        />
      </div>
      
      <div class="filter-group">
        <label for="sort">Sort By</label>
        <select id="sort" bind:value={$sortBy} class="filter-select">
          <option value="timestamp">Date</option>
          <option value="rating">Rating</option>
          <option value="urgency">Urgency</option>
          <option value="category">Category</option>
        </select>
      </div>
      
      <div class="filter-group">
        <label for="order">Order</label>
        <select id="order" bind:value={$sortOrder} class="filter-select">
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
      </div>
    </div>

    <div class="results-info">
      Showing {$paginatedFeedback.length} of {$filteredFeedback.length} feedback items
    </div>
  </div>

  <!-- Feedback List -->
  <div class="feedback-section">
    {#if $isLoading}
      <div class="loading-state">
        <div class="loading-spinner"></div>
        <p>Loading feedback data...</p>
      </div>
    {:else if $error}
      <div class="error-state">
        <div class="error-icon">❌</div>
        <h3>Error Loading Data</h3>
        <p>{$error}</p>
        <button on:click={loadFeedbackData} class="retry-btn">Try Again</button>
      </div>
    {:else if $paginatedFeedback.length === 0}
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <h3>No Feedback Found</h3>
        <p>No feedback matches your current filters. Try adjusting your search criteria.</p>
      </div>
    {:else}
      <div class="feedback-list">
        {#each $paginatedFeedback as feedback (feedback.id)}
          <div class="feedback-item" class:critical={feedback.urgency === 'critical'} class:high={feedback.urgency === 'high'}>
            <!-- Feedback Header -->
            <div class="feedback-header">
              <div class="feedback-meta">
                <span class="feedback-id">#{feedback.id?.slice(-8) || 'unknown'}</span>
                <span class="feedback-date">{formatDate(feedback.timestamp)}</span>
                <span class="feedback-page">📄 {feedback.page}</span>
              </div>
              
              <div class="feedback-badges">
                <span class="category-badge">
                  {getCategoryInfo(feedback.category || 'general').emoji} {getCategoryInfo(feedback.category || 'general').label}
                </span>
                <span class="urgency-badge {getUrgencyInfo(feedback.urgency || 'low').color}">
                  {getUrgencyInfo(feedback.urgency || 'low').label}
                </span>
                {#if feedback.resolved}
                  <span class="resolved-badge">✅ Resolved</span>
                {/if}
              </div>
            </div>

            <!-- Rating -->
            <div class="feedback-rating">
              <span class="stars">{renderStars(feedback.rating)}</span>
              <span class="rating-text">({feedback.rating}/5)</span>
            </div>

            <!-- Feedback Content -->
            <div class="feedback-content">
              <p>{feedback.feedback}</p>
            </div>

            <!-- Technical Details -->
            <div class="technical-details">
              <details>
                <summary>Technical Details</summary>
                <div class="tech-grid">
                  <div class="tech-item">
                    <strong>Email:</strong> {feedback.email || 'Anonymous'}
                  </div>
                  <div class="tech-item">
                    <strong>Screen:</strong> {feedback.screenResolution}
                  </div>
                  <div class="tech-item">
                    <strong>Time on Page:</strong> {Math.round((feedback.timeOnPage || 0) / 1000)}s
                  </div>
                  <div class="tech-item">
                    <strong>Scroll Depth:</strong> {feedback.scrollDepth}%
                  </div>
                  <div class="tech-item">
                    <strong>Interactions:</strong> {feedback.interactionCount}
                  </div>
                  <div class="tech-item tech-item-full">
                    <strong>User Agent:</strong> <code>{feedback.userAgent}</code>
                  </div>
                </div>
              </details>
            </div>

            <!-- Actions -->
            <div class="feedback-actions">
              {#if !feedback.resolved && feedback.id}
                <button 
                  on:click={() => markAsResolved(feedback.id!)} 
                  class="action-btn resolve-btn"
                >
                  ✅ Mark Resolved
                </button>
              {/if}
              
              {#if feedback.id}
                <button 
                  on:click={() => {
                    const note = prompt('Add a note:');
                    if (note) addNote(feedback.id!, note);
                  }} 
                  class="action-btn note-btn"
                >
                  📝 Add Note
                </button>
              {/if}
              
              {#if feedback.email}
                <a href="mailto:{feedback.email}?subject=Re: Your feedback on {feedback.page}" class="action-btn email-btn">
                  📧 Reply
                </a>
              {/if}
            </div>

            <!-- Admin Notes -->
            {#if feedback.notes && feedback.notes.length && feedback.notes.length > 0}
              <div class="admin-notes">
                <h4>Admin Notes:</h4>
                {#each feedback.notes as note}
                  <div class="note-item">
                    <span class="note-date">{formatDate(note.timestamp)}</span>
                    <span class="note-content">{note.content}</span>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>

      <!-- Pagination -->
      {#if $totalPages > 1}
        <div class="pagination">
          <button 
            on:click={() => currentPage.update(p => Math.max(1, p - 1))}
            disabled={$currentPage === 1}
            class="page-btn"
          >
            ← Previous
          </button>
          
          <span class="page-info">
            Page {$currentPage} of {$totalPages}
          </span>
          
          <button 
            on:click={() => currentPage.update(p => Math.min($totalPages, p + 1))}
            disabled={$currentPage === $totalPages}
            class="page-btn"
          >
            Next →
          </button>
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .feedback-dashboard {
    max-width: 1400px;
    margin: 0 auto;
    padding: 20px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  }

  .dashboard-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 30px;
    padding: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border-radius: 16px;
  }

  .header-content h1 {
    margin: 0 0 8px 0;
    font-size: 28px;
    font-weight: 700;
  }

  .header-content p {
    margin: 0;
    opacity: 0.9;
    font-size: 16px;
  }

  .header-actions {
    display: flex;
    gap: 12px;
  }

  .refresh-btn, .export-btn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    background: rgba(255, 255, 255, 0.2);
    border: none;
    border-radius: 8px;
    color: white;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .refresh-btn:hover:not(:disabled), .export-btn:hover {
    background: rgba(255, 255, 255, 0.3);
    transform: translateY(-1px);
  }

  .refresh-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .analytics-section {
    margin-bottom: 30px;
  }

  .analytics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 20px;
    margin-bottom: 20px;
  }

  .stat-card {
    display: flex;
    align-items: center;
    padding: 20px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    border: 1px solid #e5e7eb;
  }

  .stat-card.critical {
    border-color: #fca5a5;
    background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
  }

  .stat-icon {
    font-size: 24px;
    margin-right: 16px;
  }

  .stat-number {
    font-size: 24px;
    font-weight: 700;
    color: #1f2937;
    margin-bottom: 4px;
  }

  .stat-label {
    font-size: 14px;
    color: #6b7280;
    font-weight: 500;
  }

  .filters-section {
    background: white;
    padding: 24px;
    border-radius: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    margin-bottom: 30px;
  }

  .filters-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 20px;
    margin-bottom: 16px;
  }

  .filter-group {
    display: flex;
    flex-direction: column;
  }

  .filter-group label {
    font-weight: 600;
    color: #374151;
    margin-bottom: 8px;
    font-size: 14px;
  }

  .filter-select, .filter-input {
    padding: 10px 12px;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    font-size: 14px;
    transition: border-color 0.2s ease;
  }

  .filter-select:focus, .filter-input:focus {
    outline: none;
    border-color: #667eea;
  }

  .results-info {
    text-align: center;
    color: #6b7280;
    font-size: 14px;
    padding-top: 16px;
    border-top: 1px solid #e5e7eb;
  }

  .feedback-section {
    background: white;
    border-radius: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .loading-state, .error-state, .empty-state {
    text-align: center;
    padding: 60px 20px;
  }

  .loading-spinner {
    width: 40px;
    height: 40px;
    border: 3px solid #e5e7eb;
    border-top: 3px solid #667eea;
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin: 0 auto 16px;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .error-icon, .empty-icon {
    font-size: 48px;
    margin-bottom: 16px;
  }

  .retry-btn {
    margin-top: 16px;
    padding: 10px 20px;
    background: #667eea;
    color: white;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-weight: 600;
  }

  .feedback-list {
    padding: 0;
  }

  .feedback-item {
    padding: 24px;
    border-bottom: 1px solid #e5e7eb;
    transition: background-color 0.2s ease;
  }

  .feedback-item:hover {
    background: #f9fafb;
  }

  .feedback-item.critical {
    border-left: 4px solid #ef4444;
    background: linear-gradient(90deg, #fef2f2 0%, white 20px);
  }

  .feedback-item.high {
    border-left: 4px solid #f59e0b;
    background: linear-gradient(90deg, #fffbeb 0%, white 20px);
  }

  .feedback-item:last-child {
    border-bottom: none;
  }

  .feedback-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
    flex-wrap: wrap;
    gap: 12px;
  }

  .feedback-meta {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .feedback-id {
    font-family: 'Monaco', monospace;
    background: #f3f4f6;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
  }

  .feedback-date, .feedback-page {
    font-size: 14px;
    color: #6b7280;
  }

  .feedback-badges {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .category-badge, .urgency-badge, .resolved-badge {
    padding: 4px 12px;
    border-radius: 16px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid;
  }

  .category-badge {
    background: #ede9fe;
    color: #7c3aed;
    border-color: #c4b5fd;
  }

  .resolved-badge {
    background: #d1fae5;
    color: #065f46;
    border-color: #a7f3d0;
  }

  .feedback-rating {
    margin-bottom: 16px;
  }

  .stars {
    font-size: 18px;
    margin-right: 8px;
  }

  .rating-text {
    color: #6b7280;
    font-size: 14px;
  }

  .feedback-content {
    margin-bottom: 16px;
  }

  .feedback-content p {
    margin: 0;
    line-height: 1.6;
    color: #374151;
  }

  .technical-details {
    margin-bottom: 16px;
  }

  .technical-details summary {
    cursor: pointer;
    font-weight: 600;
    color: #6b7280;
    font-size: 14px;
    padding: 8px 0;
  }

  .tech-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
    margin-top: 12px;
    padding: 16px;
    background: #f9fafb;
    border-radius: 8px;
  }

  .tech-item {
    font-size: 13px;
  }

  .tech-item-full {
    grid-column: 1 / -1;
  }

  .tech-item strong {
    display: block;
    color: #374151;
    margin-bottom: 2px;
  }

  .tech-item code {
    font-size: 11px;
    background: #e5e7eb;
    padding: 2px 4px;
    border-radius: 3px;
    word-break: break-all;
  }

  .feedback-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }

  .action-btn {
    padding: 6px 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .resolve-btn {
    background: #d1fae5;
    color: #065f46;
    border-color: #a7f3d0;
  }

  .note-btn {
    background: #ddd6fe;
    color: #5b21b6;
    border-color: #c4b5fd;
  }

  .email-btn {
    background: #e0e7ff;
    color: #3730a3;
    border-color: #c7d2fe;
  }

  .action-btn:hover {
    transform: translateY(-1px);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  .admin-notes {
    background: #f0f9ff;
    padding: 16px;
    border-radius: 8px;
    border-left: 4px solid #0ea5e9;
  }

  .admin-notes h4 {
    margin: 0 0 12px 0;
    font-size: 14px;
    color: #0c4a6e;
  }

  .note-item {
    margin-bottom: 8px;
    font-size: 13px;
  }

  .note-date {
    color: #6b7280;
    margin-right: 8px;
  }

  .note-content {
    color: #374151;
  }

  .pagination {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 20px;
    padding: 20px;
    border-top: 1px solid #e5e7eb;
  }

  .page-btn {
    padding: 8px 16px;
    background: #667eea;
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-weight: 600;
    transition: all 0.2s ease;
  }

  .page-btn:hover:not(:disabled) {
    background: #5a67d8;
    transform: translateY(-1px);
  }

  .page-btn:disabled {
    background: #d1d5db;
    cursor: not-allowed;
    transform: none;
  }

  .page-info {
    font-weight: 600;
    color: #374151;
  }

  /* Mobile Responsive */
  @media (max-width: 768px) {
    .feedback-dashboard {
      padding: 10px;
    }

    .dashboard-header {
      flex-direction: column;
      text-align: center;
      gap: 16px;
    }

    .analytics-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .filters-grid {
      grid-template-columns: 1fr;
    }

    .feedback-header {
      flex-direction: column;
      align-items: flex-start;
    }

    .tech-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
