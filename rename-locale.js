/**
 * Contentful Locale Rename Script (Zero-Migration Approach)
 * 
 * This script renames the default locale to effectively change what locale
 * your content uses, WITHOUT migrating any content. This is the recommended
 * approach from Contentful.
 * 
 * Example: Space has Spanish content incorrectly stored as "en-US" default locale.
 * Solution: Rename "en-US" → "es-CL", then create new "en-US" that falls back to "es-CL"
 * 
 * Prerequisites:
 * - Install dependencies: npm install contentful-management
 * - Create a config.json file (see config.example.json)
 * - Set environment variable: CONTENTFUL_MANAGEMENT_TOKEN=your_token
 * 
 * Usage:
 *   node rename-locale.js --config=config.json
 *   node rename-locale.js --config=config.json --dry-run
 */

const contentful = require('contentful-management');
const fs = require('fs');
const path = require('path');

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {
    config: null,
    dryRun: false,
    help: false
  };
  
  args.forEach(arg => {
    if (arg.startsWith('--config=')) {
      parsed.config = arg.split('=')[1];
    } else if (arg === '--dry-run') {
      parsed.dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      parsed.help = true;
    }
  });
  
  return parsed;
}

// Display help
function showHelp() {
  console.log(`
Contentful Locale Rename Script (Zero-Migration Approach)

This script renames your default locale without migrating content.
Perfect for fixing locale mismatches (e.g., Spanish content stored as en-US).

Usage:
  node rename-locale.js --config=<path> [options]

Options:
  --config=<path>    Path to configuration JSON file (required)
  --dry-run          Preview changes without modifying locales
  --help, -h         Show this help message

Environment Variables:
  CONTENTFUL_MANAGEMENT_TOKEN    Your Contentful management token (required)

Example:
  node rename-locale.js --config=config.json
  node rename-locale.js --config=uss-rename.json --dry-run

`);
}

// Load and validate configuration
function loadConfig(configPath) {
  if (!configPath) {
    console.error('❌ Error: --config parameter is required');
    console.log('Run with --help for usage information');
    process.exit(1);
  }
  
  const fullPath = path.resolve(configPath);
  
  if (!fs.existsSync(fullPath)) {
    console.error(`❌ Error: Config file not found: ${fullPath}`);
    process.exit(1);
  }
  
  try {
    const configData = fs.readFileSync(fullPath, 'utf8');
    const config = JSON.parse(configData);
    
    // Validate required fields for rename approach
    const required = ['spaceId', 'environmentId', 'renameDefaultTo', 'createNewDefault'];
    const missing = required.filter(field => !config[field]);
    
    if (missing.length > 0) {
      console.error(`❌ Error: Missing required config fields: ${missing.join(', ')}`);
      process.exit(1);
    }
    
    // Set defaults
    config.makeNewDefaultOptional = config.makeNewDefaultOptional !== undefined ? config.makeNewDefaultOptional : true;
    
    return config;
  } catch (error) {
    console.error(`❌ Error parsing config file: ${error.message}`);
    process.exit(1);
  }
}

// Get management token
function getManagementToken() {
  const token = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
  if (!token) {
    console.error('❌ Error: CONTENTFUL_MANAGEMENT_TOKEN environment variable is required');
    process.exit(1);
  }
  return token;
}

// Parse arguments and load config
const args = parseArgs();

if (args.help) {
  showHelp();
  process.exit(0);
}

const config = loadConfig(args.config);
const MANAGEMENT_TOKEN = getManagementToken();
const DRY_RUN = args.dryRun;

// Extract config values
const SPACE_ID = config.spaceId;
const ENVIRONMENT_ID = config.environmentId;
const RENAME_TO_CODE = config.renameDefaultTo.code;
const RENAME_TO_NAME = config.renameDefaultTo.name;
const NEW_DEFAULT_CODE = config.createNewDefault.code;
const NEW_DEFAULT_NAME = config.createNewDefault.name;
const MAKE_NEW_OPTIONAL = config.makeNewDefaultOptional;

// Initialize Contentful client
async function initializeClient() {
  console.log('🔌 Connecting to Contentful...');
  const client = contentful.createClient({
    accessToken: MANAGEMENT_TOKEN
  });
  
  const space = await client.getSpace(SPACE_ID);
  const environment = await space.getEnvironment(ENVIRONMENT_ID);
  
  console.log(`✅ Connected to space: ${space.name}`);
  console.log(`✅ Environment: ${ENVIRONMENT_ID}\n`);
  
  return { client, space, environment };
}

// Step 1: Check for conflicts
async function checkForConflicts(environment) {
  console.log('🔍 Step 1: Checking for conflicts...');
  
  try {
    const locales = await environment.getLocales();
    const defaultLocale = locales.items.find(l => l.default);
    
    if (!defaultLocale) {
      throw new Error('No default locale found in space');
    }
    
    console.log(`   Current default locale: ${defaultLocale.code} (${defaultLocale.name})`);
    
    // Check if target name already exists
    const conflictingLocale = locales.items.find(l => l.code === RENAME_TO_CODE);
    if (conflictingLocale) {
      console.log(`\n⚠️  WARNING: Locale ${RENAME_TO_CODE} already exists!`);
      console.log(`   ID: ${conflictingLocale.sys.id}`);
      console.log(`   Name: ${conflictingLocale.name}`);
      console.log(`\n   You need to delete or rename this locale first.`);
      
      if (!DRY_RUN) {
        throw new Error(`Locale ${RENAME_TO_CODE} already exists. Cannot proceed.`);
      }
    }
    
    // Check if any locales use default as fallback
    const localesWithFallback = locales.items.filter(l => l.fallbackCode === defaultLocale.code);
    if (localesWithFallback.length > 0) {
      console.log(`\n⚠️  WARNING: ${localesWithFallback.length} locale(s) use ${defaultLocale.code} as fallback:`);
      localesWithFallback.forEach(l => {
        console.log(`   - ${l.code} (${l.name})`);
      });
      console.log(`\n   These fallbacks will need to be updated after renaming.`);
    }
    
    console.log('\n✅ Conflict check complete\n');
    
    return { defaultLocale, localesWithFallback, conflictingLocale };
  } catch (error) {
    console.error('❌ Error checking conflicts:', error.message);
    throw error;
  }
}

// Step 2: Rename default locale
async function renameDefaultLocale(environment, defaultLocale) {
  console.log(`📝 Step 2: Renaming default locale ${defaultLocale.code} → ${RENAME_TO_CODE}...`);
  
  try {
    if (DRY_RUN) {
      console.log(`[DRY RUN] Would rename locale:`);
      console.log(`[DRY RUN]   From: ${defaultLocale.code} (${defaultLocale.name})`);
      console.log(`[DRY RUN]   To: ${RENAME_TO_CODE} (${RENAME_TO_NAME})`);
      console.log(`[DRY RUN]   Locale ID: ${defaultLocale.sys.id}`);
      console.log(`[DRY RUN]   Version: ${defaultLocale.sys.version}\n`);
      return null;
    }
    
    // Fetch latest version
    const locale = await environment.getLocale(defaultLocale.sys.id);
    
    // Update code and name
    locale.code = RENAME_TO_CODE;
    locale.name = RENAME_TO_NAME;
    
    const updatedLocale = await locale.update();
    
    console.log(`✅ Renamed default locale to: ${RENAME_TO_CODE}`);
    console.log(`   Name: ${RENAME_TO_NAME}`);
    console.log(`   All content now identified as ${RENAME_TO_CODE}\n`);
    
    return updatedLocale;
  } catch (error) {
    console.error('❌ Error renaming locale:', error.message);
    throw error;
  }
}

// Step 3: Create new default locale code
async function createNewDefaultLocale(environment, fallbackCode) {
  console.log(`📍 Step 3: Creating new ${NEW_DEFAULT_CODE} locale...`);
  
  try {
    if (DRY_RUN) {
      console.log(`[DRY RUN] Would create locale:`);
      console.log(`[DRY RUN]   Code: ${NEW_DEFAULT_CODE}`);
      console.log(`[DRY RUN]   Name: ${NEW_DEFAULT_NAME}`);
      console.log(`[DRY RUN]   Fallback to: ${fallbackCode}`);
      console.log(`[DRY RUN]   Optional: ${MAKE_NEW_OPTIONAL}\n`);
      return null;
    }
    
    const locale = await environment.createLocale({
      name: NEW_DEFAULT_NAME,
      code: NEW_DEFAULT_CODE,
      fallbackCode: fallbackCode,
      optional: MAKE_NEW_OPTIONAL,
      contentDeliveryApi: true,
      contentManagementApi: true
    });
    
    console.log(`✅ Created new locale: ${NEW_DEFAULT_CODE}`);
    console.log(`   Name: ${NEW_DEFAULT_NAME}`);
    console.log(`   Fallback: ${fallbackCode}`);
    console.log(`   Optional: ${MAKE_NEW_OPTIONAL}\n`);
    
    return locale;
  } catch (error) {
    console.error('❌ Error creating new locale:', error.message);
    throw error;
  }
}

// Step 4: Verify setup
async function verifySetup(environment) {
  console.log('🔍 Step 4: Verifying locale configuration...');
  
  try {
    const locales = await environment.getLocales();
    const defaultLocale = locales.items.find(l => l.default);
    const newLocale = locales.items.find(l => l.code === NEW_DEFAULT_CODE);
    
    console.log('\n   Locale Configuration:');
    console.log(`   ✅ Default locale: ${defaultLocale.code} (${defaultLocale.name})`);
    
    if (newLocale) {
      console.log(`   ✅ New locale: ${newLocale.code} (${newLocale.name})`);
      console.log(`      Fallback: ${newLocale.fallbackCode || 'none'}`);
      console.log(`      Optional: ${newLocale.optional}`);
    }
    
    console.log('\n✅ Verification complete!\n');
  } catch (error) {
    console.error('❌ Error verifying setup:', error.message);
    throw error;
  }
}

// Main execution
async function main() {
  const dryRunLabel = DRY_RUN ? ' (DRY RUN)' : '';
  console.log(`🚀 Contentful Locale Rename${dryRunLabel}`);
  console.log('=====================================\n');
  
  // Display configuration
  console.log('📋 Configuration:');
  console.log(`   Space ID: ${SPACE_ID}`);
  console.log(`   Environment: ${ENVIRONMENT_ID}`);
  console.log(`   Rename default to: ${RENAME_TO_CODE} (${RENAME_TO_NAME})`);
  console.log(`   Create new locale: ${NEW_DEFAULT_CODE} (${NEW_DEFAULT_NAME})`);
  console.log(`   Make new locale optional: ${MAKE_NEW_OPTIONAL}\n`);
  
  if (DRY_RUN) {
    console.log('⚠️  DRY RUN MODE - No changes will be made\n');
  }
  
  try {
    // Initialize
    const { environment } = await initializeClient();
    
    // Step 1: Check for conflicts
    const { defaultLocale, localesWithFallback, conflictingLocale } = await checkForConflicts(environment);
    
    if (conflictingLocale && !DRY_RUN) {
      console.error('\n❌ Cannot proceed due to conflicting locale.');
      console.error('   Please delete or rename the existing locale first.');
      process.exit(1);
    }
    
    // Step 2: Rename default locale
    await renameDefaultLocale(environment, defaultLocale);
    
    // Step 3: Create new default locale code with fallback
    await createNewDefaultLocale(environment, RENAME_TO_CODE);
    
    // Step 4: Verify
    if (!DRY_RUN) {
      await verifySetup(environment);
    }
    
    if (DRY_RUN) {
      console.log('\n✅ Dry run completed successfully!');
      console.log('\n📋 Next Steps:');
      console.log('   1. Review the analysis above');
      console.log('   2. If everything looks good, run without --dry-run flag');
      console.log(`   3. Command: node rename-locale.js --config=${args.config}\n`);
    } else {
      console.log('\n🎉 Locale rename completed successfully!');
      console.log('\n📋 Next Steps:');
      console.log(`   1. All content is now identified as ${RENAME_TO_CODE}`);
      console.log(`   2. API requests for ${NEW_DEFAULT_CODE} will fall back to ${RENAME_TO_CODE}`);
      console.log('   3. No content migration needed - zero downtime!');
      console.log(`   4. Editors can now add ${NEW_DEFAULT_CODE} content when ready`);
      
      if (localesWithFallback && localesWithFallback.length > 0) {
        console.log(`\n⚠️  IMPORTANT: Update fallback codes for these locales:`);
        localesWithFallback.forEach(l => {
          console.log(`   - ${l.code}: Update fallback from old code to ${RENAME_TO_CODE}`);
        });
      }
      
      console.log('\n');
    }
    
  } catch (error) {
    console.error('\n❌ Rename failed:', error.message);
    if (!DRY_RUN) {
      console.error('\n⚠️  The space may be in a partial state. Please review locale configuration.');
    }
    process.exit(1);
  }
}

// Handle uncaught errors
process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled error:', error);
  process.exit(1);
});

// Run the script
main();
