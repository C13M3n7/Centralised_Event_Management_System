#!/usr/bin/env node

/**
 * Payment API Testing Script
 * 
 * This script helps test the payment APIs manually using Node.js
 * Run: node testing-tools/payment-api-test.js
 */

const https = require('https');
const http = require('http');

class PaymentAPITester {
  constructor(baseUrl = 'http://localhost:5173') {
    this.baseUrl = baseUrl;
    this.testResults = [];
  }

  /**
   * Make HTTP request
   */
  makeRequest(options, data = null) {
    return new Promise((resolve, reject) => {
      const protocol = options.protocol === 'https:' ? https : http;
      
      const req = protocol.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => body += chunk);
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: body
          });
        });
      });

      req.on('error', reject);
      
      if (data) {
        req.write(data);
      }
      
      req.end();
    });
  }

  /**
   * Test Billplz Bill Creation API
   */
  async testCreateBill() {
    console.log('🧪 Testing Billplz Bill Creation...');
    
    const testData = {
      name: 'Test Customer',
      email: 'test@example.com',
      amount: 50.00,
      description: 'Test payment for event tickets',
      callback_url: `${this.baseUrl}/api/callback?payment_id=test123`,
      redirect_url: `${this.baseUrl}/confirmation?payment_id=test123`
    };

    try {
      const url = new URL(`${this.baseUrl}/api/create-bill`);
      const options = {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        }
      };

      const response = await this.makeRequest(options, JSON.stringify(testData));
      
      console.log(`Status: ${response.statusCode}`);
      console.log(`Response: ${response.body}`);
      
      const result = {
        test: 'Create Bill API',
        success: response.statusCode === 200,
        statusCode: response.statusCode,
        response: response.body
      };
      
      this.testResults.push(result);
      
      if (response.statusCode === 200) {
        const billData = JSON.parse(response.body);
        console.log('✅ Bill created successfully');
        console.log(`Bill ID: ${billData.id}`);
        console.log(`Bill URL: ${billData.url}`);
        return billData;
      } else {
        console.log('❌ Bill creation failed');
        return null;
      }
    } catch (error) {
      console.log('❌ Request failed:', error.message);
      this.testResults.push({
        test: 'Create Bill API',
        success: false,
        error: error.message
      });
      return null;
    }
  }

  /**
   * Test Payment Callback Handling
   */
  async testPaymentCallback(billId = 'test_bill_123') {
    console.log('🧪 Testing Payment Callback...');
    
    const callbackData = {
      id: billId,
      paid: true,
      paid_amount: '5000', // In cents
      paid_at: new Date().toISOString(),
      state: 'paid'
    };

    try {
      const url = new URL(`${this.baseUrl}/api/callback?payment_id=test123`);
      const options = {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        }
      };

      // Convert to URL encoded format (like Billplz sends)
      const formData = Object.keys(callbackData)
        .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(callbackData[key])}`)
        .join('&');

      const response = await this.makeRequest(options, formData);
      
      console.log(`Status: ${response.statusCode}`);
      console.log(`Response: ${response.body}`);
      
      this.testResults.push({
        test: 'Payment Callback',
        success: response.statusCode === 200,
        statusCode: response.statusCode,
        response: response.body
      });

      if (response.statusCode === 200) {
        console.log('✅ Callback processed successfully');
      } else {
        console.log('❌ Callback processing failed');
      }
    } catch (error) {
      console.log('❌ Callback test failed:', error.message);
      this.testResults.push({
        test: 'Payment Callback',
        success: false,
        error: error.message
      });
    }
  }

  /**
   * Test Firebase Payment Record Creation
   */
  async testFirebasePayment() {
    console.log('🧪 Testing Firebase Payment Record...');
    
    const paymentData = {
      name: 'Test Customer',
      email: 'test@example.com',
      amount: 50.00,
      description: 'Test F&B order',
      method: 'BillPlz',
      status: 'paid',
      createdAt: new Date().toISOString(),
      items: [
        { id: 'item1', name: 'Test Burger', quantity: 2, price: 25.00 }
      ]
    };

    // This would typically be done through your app's API
    console.log('📝 Payment data to be stored:');
    console.log(JSON.stringify(paymentData, null, 2));
    console.log('ℹ️  This would be stored in Firestore through your app');
  }

  /**
   * Load Test - Simulate Multiple Concurrent Payments
   */
  async loadTest(concurrentRequests = 5) {
    console.log(`🧪 Running Load Test with ${concurrentRequests} concurrent requests...`);
    
    const promises = [];
    for (let i = 0; i < concurrentRequests; i++) {
      promises.push(this.testCreateBill());
    }

    const startTime = Date.now();
    const results = await Promise.allSettled(promises);
    const endTime = Date.now();
    
    const successful = results.filter(r => r.status === 'fulfilled' && r.value !== null).length;
    const failed = results.length - successful;
    
    console.log('📊 Load Test Results:');
    console.log(`Total requests: ${concurrentRequests}`);
    console.log(`Successful: ${successful}`);
    console.log(`Failed: ${failed}`);
    console.log(`Total time: ${endTime - startTime}ms`);
    console.log(`Average time per request: ${(endTime - startTime) / concurrentRequests}ms`);
  }

  /**
   * Test Promo Code Validation
   */
  async testPromoValidation() {
    console.log('🧪 Testing Promo Code Validation...');
    
    const testCases = [
      { code: 'SAVE20', amount: 100, expected: 'valid' },
      { code: 'EXPIRED', amount: 100, expected: 'invalid' },
      { code: 'MINORDER50', amount: 30, expected: 'invalid' },
      { code: 'BOGO2024', amount: 50, expected: 'valid' }
    ];

    for (const testCase of testCases) {
      console.log(`Testing promo code: ${testCase.code}`);
      // This would call your promo validation API
      console.log(`  Amount: RM${testCase.amount}`);
      console.log(`  Expected: ${testCase.expected}`);
      console.log(`  ℹ️  Would validate through your promo service`);
    }
  }

  /**
   * Generate Test Report
   */
  generateReport() {
    console.log('\n📋 TEST REPORT');
    console.log('='.repeat(50));
    
    const successful = this.testResults.filter(r => r.success).length;
    const failed = this.testResults.length - successful;
    
    console.log(`Total Tests: ${this.testResults.length}`);
    console.log(`Passed: ${successful}`);
    console.log(`Failed: ${failed}`);
    
    console.log('\nDetailed Results:');
    this.testResults.forEach(result => {
      const status = result.success ? '✅' : '❌';
      console.log(`${status} ${result.test}`);
      if (result.error) {
        console.log(`    Error: ${result.error}`);
      }
    });
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('🚀 Starting Payment API Tests...\n');
    
    await this.testCreateBill();
    await this.testPaymentCallback();
    await this.testFirebasePayment();
    await this.testPromoValidation();
    await this.loadTest(3); // Light load test
    
    this.generateReport();
  }
}

// Test Data Generators
class TestDataGenerator {
  static generateRandomPayment() {
    return {
      name: `Test User ${Math.floor(Math.random() * 1000)}`,
      email: `test${Math.floor(Math.random() * 1000)}@example.com`,
      amount: parseFloat((Math.random() * 200 + 10).toFixed(2)),
      description: 'Automated test payment'
    };
  }

  static generateCartData() {
    return {
      vendor1: {
        vendor: { id: 'vendor1', businessName: 'Test Restaurant', logoUrl: '' },
        items: [
          { 
            id: 'item1', 
            name: 'Test Burger', 
            basePrice: 15.50, 
            quantity: Math.floor(Math.random() * 5) + 1 
          },
          { 
            id: 'item2', 
            name: 'Test Pizza', 
            basePrice: 22.00, 
            quantity: Math.floor(Math.random() * 3) + 1 
          }
        ]
      }
    };
  }
}

// Environment Configuration
class TestConfig {
  static getConfig() {
    return {
      baseUrl: process.env.TEST_BASE_URL || 'http://localhost:5173',
      billplzKey: process.env.BILLPLZ_API_KEY || 'test_key',
      firebaseProject: process.env.FIREBASE_PROJECT_ID || 'test-project'
    };
  }
}

// Main execution
if (require.main === module) {
  const config = TestConfig.getConfig();
  const tester = new PaymentAPITester(config.baseUrl);
  
  // Parse command line arguments
  const args = process.argv.slice(2);
  
  if (args.includes('--help')) {
    console.log(`
Payment API Testing Tool

Usage:
  node payment-api-test.js [options]

Options:
  --help          Show this help message
  --load-test     Run only load testing
  --create-bill   Test bill creation only
  --callback      Test callback handling only
  --all          Run all tests (default)

Examples:
  node payment-api-test.js --load-test
  node payment-api-test.js --create-bill
    `);
    process.exit(0);
  }
  
  if (args.includes('--load-test')) {
    tester.loadTest(10).then(() => tester.generateReport());
  } else if (args.includes('--create-bill')) {
    tester.testCreateBill().then(() => tester.generateReport());
  } else if (args.includes('--callback')) {
    tester.testPaymentCallback().then(() => tester.generateReport());
  } else {
    tester.runAllTests();
  }
}

module.exports = { PaymentAPITester, TestDataGenerator, TestConfig };