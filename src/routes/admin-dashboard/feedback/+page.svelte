<script lang="ts">
	import { onMount } from 'svelte';
	import { Chart, registerables } from 'chart.js';
	
	Chart.register(...registerables);
	
	interface FeedbackAnalytics {
		totalResponses: number;
		averageRating: number;
		ratingDistribution: { 1: number, 2: number, 3: number, 4: number, 5: number };
		pageBreakdown: Record<string, number>;
		userRoleBreakdown: Record<string, number>;
		priorityBreakdown: { high: number, medium: number, low: number };
		recentFeedback: Array<{
			rating: number;
			priority: string;
			createdAt: any;
			comment: string;
			page: string;
			userRole: string;
		}>;
		topIssues: Array<{
			keyword: string;
			frequency: number;
		}>;
		satisfactionTrend: Array<{
			date: string;
			averageRating: number;
		}>;
	}

	let feedbackAnalytics: FeedbackAnalytics = {
		totalResponses: 0,
		averageRating: 0,
		ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
		pageBreakdown: {},
		userRoleBreakdown: {},
		priorityBreakdown: { high: 0, medium: 0, low: 0 },
		recentFeedback: [],
		topIssues: [],
		satisfactionTrend: []
	};
	
	let timeRange = '30'; // days
	let loading = true;
	let error: string | null = null;
	
	// Chart references
	let ratingChart: Chart;
	let trendChart: Chart;
	let pageChart: Chart;
	
	onMount(async () => {
		await loadAnalytics();
	});
	
	async function loadAnalytics() {
		loading = true;
		error = null;
		
		try {
			const response = await fetch(`/api/admin/feedback-analytics?range=${timeRange}`);
			if (!response.ok) {
				throw new Error('Failed to fetch analytics');
			}
			
			feedbackAnalytics = await response.json();
			
			// Create charts after data loads
			setTimeout(() => {
				createCharts();
			}, 100);
			
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown error occurred';
			console.error('Error loading feedback analytics:', err);
		} finally {
			loading = false;
		}
	}
	
	function createCharts() {
		// Destroy existing charts
		if (ratingChart) ratingChart.destroy();
		if (trendChart) trendChart.destroy();
		if (pageChart) pageChart.destroy();
		
		// Rating Distribution Chart
		const ratingCtx = document.getElementById('ratingChart') as HTMLCanvasElement;
		if (ratingCtx) {
			ratingChart = new Chart(ratingCtx, {
				type: 'doughnut',
				data: {
					labels: ['1 Star', '2 Stars', '3 Stars', '4 Stars', '5 Stars'],
					datasets: [{
						data: Object.values(feedbackAnalytics.ratingDistribution),
						backgroundColor: ['#ef4444', '#f97316', '#eab308', '#22c55e', '#059669'],
						borderWidth: 2,
						borderColor: '#ffffff'
					}]
				},
				options: {
					responsive: true,
					plugins: {
						title: {
							display: true,
							text: 'Rating Distribution'
						},
						legend: {
							position: 'bottom'
						}
					}
				}
			});
		}
		
		// Satisfaction Trend Chart
		const trendCtx = document.getElementById('trendChart') as HTMLCanvasElement;
		if (trendCtx) {
			trendChart = new Chart(trendCtx, {
				type: 'line',
				data: {
					labels: feedbackAnalytics.satisfactionTrend.map(d => d.date),
					datasets: [{
						label: 'Average Rating',
						data: feedbackAnalytics.satisfactionTrend.map(d => d.averageRating),
						borderColor: '#3b82f6',
						backgroundColor: 'rgba(59, 130, 246, 0.1)',
						tension: 0.4,
						fill: true
					}]
				},
				options: {
					responsive: true,
					scales: {
						y: {
							beginAtZero: true,
							max: 5,
							ticks: {
								stepSize: 0.5
							}
						}
					},
					plugins: {
						title: {
							display: true,
							text: '7-Day Satisfaction Trend'
						}
					}
				}
			});
		}
		
		// Page Breakdown Chart
		const pageCtx = document.getElementById('pageChart') as HTMLCanvasElement;
		if (pageCtx && Object.keys(feedbackAnalytics.pageBreakdown).length > 0) {
			const topPages = Object.entries(feedbackAnalytics.pageBreakdown)
				.sort(([,a], [,b]) => (b as number) - (a as number))
				.slice(0, 8);
			
			pageChart = new Chart(pageCtx, {
				type: 'bar',
				data: {
					labels: topPages.map(([page]) => page.replace(/^\//, '') || 'Home'),
					datasets: [{
						label: 'Feedback Count',
						data: topPages.map(([,count]) => count),
						backgroundColor: 'rgba(59, 130, 246, 0.8)',
						borderColor: '#3b82f6',
						borderWidth: 1
					}]
				},
				options: {
					responsive: true,
					scales: {
						y: {
							beginAtZero: true,
							ticks: {
								stepSize: 1
							}
						}
					},
					plugins: {
						title: {
							display: true,
							text: 'Feedback by Page'
						}
					}
				}
			});
		}
	}
	
	function formatDate(timestamp: any): string {
		if (!timestamp) return 'Unknown';
		
		const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
		return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
	}
	
	function getPriorityColor(priority: string): string {
		switch (priority) {
			case 'high': return 'text-red-600 bg-red-100';
			case 'medium': return 'text-yellow-600 bg-yellow-100';
			case 'low': return 'text-green-600 bg-green-100';
			default: return 'text-gray-600 bg-gray-100';
		}
	}
</script>

<svelte:head>
  <title>City Services - Message Analytics</title>
</svelte:head><div class="p-6 max-w-7xl mx-auto">
	<!-- Navigation Header -->
	<div class="mb-6">
		<nav class="flex items-center space-x-2 text-sm mb-4">
			<a href="/admin-dashboard" class="text-blue-600 hover:text-blue-800">Admin Dashboard</a>
			<span class="text-gray-500">/</span>
			<span class="text-gray-900 font-medium">Message Analytics</span>
		</nav>
		
		<div class="flex items-center justify-between">
			<div>
				<h1 class="text-3xl font-bold text-gray-900 mb-2">📊 Message Analytics</h1>
				<p class="text-gray-600">Statistical insights and trends from contact messages and support requests</p>
			</div>
			<div class="flex gap-3">
				<a 
					href="/admin-dashboard/feedback/management" 
					class="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
				>
					<svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
					</svg>
					Manage Messages
				</a>
			</div>
		</div>
	</div>

	<!-- Time Range Selector -->
	<div class="mb-6">
		<label for="timeRange" class="block text-sm font-medium text-gray-700 mb-2">Time Range</label>
		<select 
			id="timeRange"
			bind:value={timeRange} 
			on:change={loadAnalytics}
			class="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
		>
			<option value="7">Last 7 days</option>
			<option value="30">Last 30 days</option>
			<option value="90">Last 90 days</option>
			<option value="365">Last year</option>
		</select>
	</div>

	{#if loading}
		<div class="flex justify-center items-center py-12">
			<div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
		</div>
	{:else if error}
		<div class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-6">
			Error loading analytics: {error}
		</div>
	{:else}
		<!-- Summary Stats -->
		<div class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
			<div class="bg-white rounded-lg shadow p-6 border">
				<div class="flex items-center justify-between">
					<div>
						<p class="text-sm font-medium text-gray-600">Total Responses</p>
						<p class="text-2xl font-bold text-gray-900">{feedbackAnalytics.totalResponses}</p>
					</div>
					<div class="p-3 rounded-full bg-blue-100">
						<svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-3.582 8-8 8a8.955 8.955 0 01-4.126-.98L3 20l1.98-5.874A8.955 8.955 0 013 12c0-4.418 3.582-8 8-8s8 3.582 8 8z" />
						</svg>
					</div>
				</div>
			</div>

			<div class="bg-white rounded-lg shadow p-6 border">
				<div class="flex items-center justify-between">
					<div>
						<p class="text-sm font-medium text-gray-600">Average Rating</p>
						<p class="text-2xl font-bold text-gray-900">{feedbackAnalytics.averageRating}/5</p>
					</div>
					<div class="p-3 rounded-full bg-yellow-100">
						<svg class="w-6 h-6 text-yellow-600" fill="currentColor" viewBox="0 0 24 24">
							<path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
						</svg>
					</div>
				</div>
			</div>

			<div class="bg-white rounded-lg shadow p-6 border">
				<div class="flex items-center justify-between">
					<div>
						<p class="text-sm font-medium text-gray-600">High Priority Issues</p>
						<p class="text-2xl font-bold text-red-600">{feedbackAnalytics.priorityBreakdown.high}</p>
					</div>
					<div class="p-3 rounded-full bg-red-100">
						<svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
						</svg>
					</div>
				</div>
			</div>

			<div class="bg-white rounded-lg shadow p-6 border">
				<div class="flex items-center justify-between">
					<div>
						<p class="text-sm font-medium text-gray-600">Satisfaction Rate</p>
						<p class="text-2xl font-bold text-green-600">
							{Math.round(((feedbackAnalytics.ratingDistribution[4] + feedbackAnalytics.ratingDistribution[5]) / feedbackAnalytics.totalResponses) * 100 || 0)}%
						</p>
					</div>
					<div class="p-3 rounded-full bg-green-100">
						<svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1.01M15 10h1.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
						</svg>
					</div>
				</div>
			</div>
		</div>

		<!-- Charts Section -->
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
			<div class="bg-white rounded-lg shadow p-6 border">
				<canvas id="ratingChart" height="300"></canvas>
			</div>

			<div class="bg-white rounded-lg shadow p-6 border">
				<canvas id="trendChart" height="300"></canvas>
			</div>
		</div>

		<div class="bg-white rounded-lg shadow p-6 border mb-8">
			<canvas id="pageChart" height="200"></canvas>
		</div>

		<!-- Recent Feedback -->
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
			<div class="bg-white rounded-lg shadow border">
				<div class="p-6 border-b">
					<h3 class="text-lg font-semibold text-gray-900">Recent Feedback</h3>
				</div>
				<div class="p-0">
					{#if feedbackAnalytics.recentFeedback.length > 0}
						<div class="max-h-96 overflow-y-auto">
							{#each feedbackAnalytics.recentFeedback as feedback}
								<div class="p-4 border-b hover:bg-gray-50">
									<div class="flex items-start justify-between mb-2">
										<div class="flex items-center gap-2">
											<div class="flex">
												{#each Array(5) as _, i}
													<span class="text-sm {i < feedback.rating ? 'text-yellow-400' : 'text-gray-300'}">★</span>
												{/each}
											</div>
											<span class="text-xs px-2 py-1 rounded-full {getPriorityColor(feedback.priority)}">
												{feedback.priority}
											</span>
										</div>
										<span class="text-xs text-gray-500">{formatDate(feedback.createdAt)}</span>
									</div>
									<p class="text-sm text-gray-800 mb-1">{feedback.comment}</p>
									<p class="text-xs text-gray-500">
										{feedback.page} • {feedback.userRole}
									</p>
								</div>
							{/each}
						</div>
					{:else}
						<div class="p-8 text-center text-gray-500">
							No recent feedback available
						</div>
					{/if}
				</div>
			</div>

			<!-- Top Issues -->
			<div class="bg-white rounded-lg shadow border">
				<div class="p-6 border-b">
					<h3 class="text-lg font-semibold text-gray-900">Frequently Mentioned Issues</h3>
				</div>
				<div class="p-6">
					{#if feedbackAnalytics.topIssues.length > 0}
						<div class="space-y-3">
							{#each feedbackAnalytics.topIssues as issue}
								<div class="flex justify-between items-center">
									<span class="text-sm text-gray-700 capitalize">{issue.keyword}</span>
									<span class="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
										{issue.frequency}x
									</span>
								</div>
							{/each}
						</div>
					{:else}
						<div class="text-center text-gray-500">
							No common issues identified
						</div>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</div>
