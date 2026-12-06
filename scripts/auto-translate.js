// Auto-translate script using @google-cloud/translate
// This will automatically translate en.json to ms.json

const { Translate } = require('@google-cloud/translate').v2;
const fs = require('fs');
const path = require('path');

// OPTION 1: Use Google Cloud Translate (FREE tier: 500k characters/month)
// Set up: https://cloud.google.com/translate/docs/setup
// Set GOOGLE_APPLICATION_CREDENTIALS environment variable

// OPTION 2: Use free translation library (no API key needed)
const translate = require('@vitalets/google-translate-api');

async function autoTranslateToMalay() {
  const enPath = path.join(__dirname, '../src/lib/i18n/locales/en.json');
  const msPath = path.join(__dirname, '../src/lib/i18n/locales/ms.json');
  
  // Read English JSON
  const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  const msData = {};
  
  console.log('🚀 Starting automatic translation to Malay...\n');
  
  // Recursively translate all strings
  async function translateObject(obj, targetObj, path = '') {
    for (const key in obj) {
      const currentPath = path ? `${path}.${key}` : key;
      
      if (typeof obj[key] === 'string') {
        try {
          // Translate string to Malay
          const result = await translate(obj[key], { to: 'ms' });
          targetObj[key] = result.text;
          console.log(`✅ ${currentPath}: "${obj[key]}" → "${result.text}"`);
          
          // Add small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 100));
        } catch (error) {
          console.error(`❌ Failed to translate ${currentPath}:`, error.message);
          targetObj[key] = obj[key]; // Fallback to English
        }
      } else if (typeof obj[key] === 'object') {
        targetObj[key] = {};
        await translateObject(obj[key], targetObj[key], currentPath);
      }
    }
  }
  
  await translateObject(enData, msData);
  
  // Save translated JSON
  fs.writeFileSync(msPath, JSON.stringify(msData, null, 2), 'utf8');
  
  console.log('\n✅ Translation complete! Saved to:', msPath);
  console.log('📊 Total translations:', countStrings(msData));
}

function countStrings(obj) {
  let count = 0;
  for (const key in obj) {
    if (typeof obj[key] === 'string') count++;
    else if (typeof obj[key] === 'object') count += countStrings(obj[key]);
  }
  return count;
}

// Run the script
autoTranslateToMalay().catch(console.error);
