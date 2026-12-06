#!/usr/bin/env node

/**
 * Safe Deployment Script for Fixed OTP Feature
 * 
 * This script handles the deployment process safely with verification steps.
 * Usage: node scripts/safe-deploy.cjs
 */

const { execSync } = require('child_process');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function askQuestion(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.toLowerCase().trim());
    });
  });
}

function runCommand(command, description) {
  console.log(`\n🔧 ${description}...`);
  try {
    const output = execSync(command, { encoding: 'utf8' });
    console.log('✅ Success');
    return output;
  } catch (error) {
    console.error('❌ Failed:', error.message);
    throw error;
  }
}

async function preDeploymentChecks() {
  console.log('🔍 Running Pre-Deployment Checks...\n');
  
  // Run the pre-deployment test
  try {
    runCommand('node scripts/pre-deployment-test.cjs', 'Running safety tests');
  } catch (error) {
    console.error('❌ Pre-deployment tests failed. Aborting deployment.');
    return false;
  }
  
  // Check if Firebase CLI is available
  try {
    runCommand('firebase --version', 'Checking Firebase CLI');
  } catch (error) {
    console.error('❌ Firebase CLI not found. Please install: npm install -g firebase-tools');
    return false;
  }
  
  // Check Firebase project
  try {
    const projectInfo = runCommand('firebase projects:list', 'Checking Firebase projects');
    console.log('📋 Available projects shown above');
  } catch (error) {
    console.error('❌ Not logged into Firebase. Run: firebase login');
    return false;
  }
  
  return true;
}

async function confirmDeployment() {
  console.log('\n⚠️  DEPLOYMENT CONFIRMATION\n');
  console.log('You are about to deploy the Fixed OTP feature which:');
  console.log('✅ Allows test@gmail.com to use OTP 123456 (never expires)');
  console.log('✅ Allows admin@test.com to use OTP 654321 (never expires)');
  console.log('✅ Allows vendor@test.com to use OTP 111111 (never expires)');
  console.log('✅ Maintains normal behavior for all other emails');
  console.log('');
  console.log('🔒 Safety measures in place:');
  console.log('- Comprehensive testing completed');
  console.log('- Logging and monitoring enabled');
  console.log('- Rollback plan documented');
  console.log('- Only affects specific test emails');
  
  const confirm = await askQuestion('\n📝 Type "DEPLOY" to confirm deployment: ');
  return confirm === 'deploy';
}

async function deployFunctions() {
  console.log('\n🚀 Deploying Firebase Functions...\n');
  
  try {
    // First, build the project to ensure no TypeScript errors
    runCommand('npm run build', 'Building project');
    
    // Deploy only the functions
    runCommand('firebase deploy --only functions', 'Deploying Firebase Functions');
    
    console.log('\n✅ Deployment completed successfully!');
    return true;
  } catch (error) {
    console.error('\n❌ Deployment failed:', error.message);
    return false;
  }
}

async function postDeploymentVerification() {
  console.log('\n🔍 Post-Deployment Verification...\n');
  
  console.log('Please manually verify the following:');
  console.log('1. Open your app and try login with test@gmail.com');
  console.log('2. Use OTP: 123456');
  console.log('3. Verify it works');
  console.log('4. Try with a real email address');
  console.log('5. Verify normal OTP behavior');
  
  const verificationPassed = await askQuestion('\n✅ Did all verifications pass? (y/n): ');
  
  if (verificationPassed === 'y' || verificationPassed === 'yes') {
    console.log('\n🎉 Deployment successful and verified!');
    
    // Run monitoring script
    console.log('\n📊 Starting monitoring...');
    try {
      runCommand('node scripts/monitor-otp-health.cjs', 'Running health check');
    } catch (error) {
      console.log('⚠️  Monitoring script had issues, but deployment is still successful');
    }
    
    return true;
  } else {
    console.log('\n🚨 Verification failed. Consider rollback if needed.');
    console.log('See docs/ROLLBACK_PLAN.md for rollback instructions.');
    return false;
  }
}

async function main() {
  console.log('🛡️  SAFE DEPLOYMENT FOR FIXED OTP FEATURE\n');
  console.log('='.repeat(50));
  
  try {
    // Step 1: Pre-deployment checks
    const checksPass = await preDeploymentChecks();
    if (!checksPass) {
      process.exit(1);
    }
    
    // Step 2: Confirmation
    const confirmed = await confirmDeployment();
    if (!confirmed) {
      console.log('\n❌ Deployment cancelled by user.');
      process.exit(0);
    }
    
    // Step 3: Deploy
    const deploySuccess = await deployFunctions();
    if (!deploySuccess) {
      console.log('\n🚨 Deployment failed. No changes have been made to production.');
      process.exit(1);
    }
    
    // Step 4: Verify
    const verifySuccess = await postDeploymentVerification();
    
    // Final summary
    console.log('\n' + '='.repeat(50));
    if (verifySuccess) {
      console.log('✅ DEPLOYMENT COMPLETE AND VERIFIED');
      console.log('🧪 Test accounts are now active:');
      console.log('   - test@gmail.com → 123456');
      console.log('   - admin@test.com → 654321');
      console.log('   - vendor@test.com → 111111');
    } else {
      console.log('⚠️  DEPLOYMENT COMPLETE BUT VERIFICATION ISSUES');
      console.log('📋 Please check the system and run rollback if needed');
    }
    console.log('='.repeat(50));
    
  } catch (error) {
    console.error('\n💥 Unexpected error during deployment:', error.message);
    console.log('\n🆘 Emergency rollback may be needed. See docs/ROLLBACK_PLAN.md');
  } finally {
    rl.close();
  }
}

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
  console.log('\n\n🛑 Deployment interrupted by user');
  rl.close();
  process.exit(0);
});

main().catch(console.error);