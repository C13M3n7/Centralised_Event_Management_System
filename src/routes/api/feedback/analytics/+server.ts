import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
  try {
    // In a real implementation, you would query your database
    // For demo purposes, return realistic analytics data
    
    const analytics = {
      totalFeedback: 127,
      averageRating: 3.8,
      categoryBreakdown: {
        'general': 23,
        'bug': 18,
        'feature': 31,
        'ui-ux': 22,
        'performance': 15,
        'navigation': 12,
        'accessibility': 6
      },
      urgencyBreakdown: {
        'low': 45,
        'medium': 52,
        'high': 25,
        'critical': 5
      },
      sentimentTrend: [
        { date: '2024-10-15', positive: 8, neutral: 12, negative: 3 },
        { date: '2024-10-16', positive: 15, neutral: 18, negative: 7 },
        { date: '2024-10-17', positive: 12, neutral: 15, negative: 5 },
        { date: '2024-10-18', positive: 18, neutral: 20, negative: 4 },
        { date: '2024-10-19', positive: 22, neutral: 16, negative: 8 }
      ],
      recentFeedback: [
        {
          id: 'recent_001',
          timestamp: new Date().toISOString(),
          feedback: 'Great improvement in loading speed!',
          rating: 5,
          category: 'performance',
          urgency: 'low'
        },
        {
          id: 'recent_002',
          timestamp: new Date(Date.now() - 1800000).toISOString(),
          feedback: 'Login button not working on mobile',
          rating: 1,
          category: 'bug',
          urgency: 'critical'
        }
      ],
      responseTimeStats: {
        average: 4.2, // hours
        critical: 0.8, // hours for critical issues
        resolved: 89 // percentage resolved
      },
      deviceBreakdown: {
        desktop: 68,
        mobile: 28,
        tablet: 4
      },
      pagePopularity: {
        '/events': 45,
        '/user-dashboard': 32,
        '/payment': 18,
        '/admin': 12,
        '/vendor-application': 8,
        'other': 12
      }
    };

    return json(analytics);
    
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};
