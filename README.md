# Contentful Locale Rename Tool

**Zero-migration approach** to fix locale mismatches in Contentful spaces. Rename your default locale instead of migrating content.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)

## ⚠️ Important Disclaimer

**This is sample code provided for demonstration purposes only.**

- This script is **NOT covered by any Contentful SLAs**
- Use with **extreme caution** in production environments
- Always test in a development or staging environment first
- We strongly recommend creating a backup environment before running
- Review all changes with dry-run mode before applying
- Contentful is not responsible for any issues or data loss resulting from the use of this script

## Problem

Your Contentful space has content in the wrong locale. For example:
- Spanish content stored as `en-US` (default locale)
- You can't change the default locale after space creation
- Migrating 1000s of entries is slow and risky

## Solution

**Rename the default locale** to what it should be, then create the old locale code as a non-default with fallback.

### Example: Spanish content in en-US

**Current state:**
- Default locale: `en-US` (but contains Spanish content ❌)

**After running script:**
- Default locale: `es-CL` (same content, correct label ✅)
- New locale: `en-US` (falls back to `es-CL`, ready for English)

**Result:** Zero content migration, zero downtime, perfect locale setup!

## Quick Start

```bash
# Install dependencies
npm install

# Set your management token
export CONTENTFUL_MANAGEMENT_TOKEN="your_token"

# Create configuration
cp config.example.json config.json
# Edit config.json with your space details

# Run dry-run to preview
node rename-locale.js --config=config.json --dry-run

# Run actual rename
node rename-locale.js --config=config.json
```

## Configuration

```json
{
  "spaceId": "your_space_id",
  "environmentId": "master",
  "renameDefaultTo": {
    "code": "es-CL",
    "name": "Spanish (Chile)"
  },
  "createNewDefault": {
    "code": "en-US",
    "name": "English (United States)"
  },
  "makeNewDefaultOptional": true
}
```

### Config Fields

| Field | Required | Description |
|-------|----------|-------------|
| `spaceId` | ✅ | Your Contentful space ID |
| `environmentId` | ✅ | Environment to modify (usually `master`) |
| `renameDefaultTo.code` | ✅ | New code for default locale (what content actually is) |
| `renameDefaultTo.name` | ✅ | New name for default locale |
| `createNewDefault.code` | ✅ | Create this locale with fallback (old locale code) |
| `createNewDefault.name` | ✅ | Name for the new locale |
| `makeNewDefaultOptional` | ❌ | Make new locale optional (default: `true`) |

## How It Works

### Step 1: Check for Conflicts
- Verifies default locale exists
- Checks if target locale code already exists
- Warns about any locales using default as fallback

### Step 2: Rename Default Locale
- Renames `en-US` → `es-CL` (or your configured locales)
- All content stays attached to same locale entity
- No content migration needed!

### Step 3: Create New Locale
- Creates `en-US` as new non-default locale
- Sets fallback to `es-CL`
- Makes it optional (can publish without English)

### Step 4: Verification
- Confirms locale configuration
- Shows fallback chain
- Reports success

## Use Cases

### Scenario 1: Spanish in en-US (USS case)
```json
{
  "renameDefaultTo": { "code": "es-CL", "name": "Spanish (Chile)" },
  "createNewDefault": { "code": "en-US", "name": "English (United States)" }
}
```

### Scenario 2: French in en-GB
```json
{
  "renameDefaultTo": { "code": "fr-FR", "name": "French (France)" },
  "createNewDefault": { "code": "en-GB", "name": "English (United Kingdom)" }
}
```

### Scenario 3: Regional to Specific
```json
{
  "renameDefaultTo": { "code": "es-MX", "name": "Spanish (Mexico)" },
  "createNewDefault": { "code": "es", "name": "Spanish (Generic)" }
}
```

## Advantages Over Content Migration

| Feature | Locale Rename | Content Migration |
|---------|---------------|-------------------|
| **Speed** | Instant | Hours for large spaces |
| **Risk** | Very low | Medium (data movement) |
| **Downtime** | Zero | Possible |
| **Complexity** | Simple API calls | Batch processing |
| **Rollback** | Easy | Difficult |
| **Content** | Never moved | Moved between locales |

## Post-Rename Steps

### 1. Verify in Contentful UI
- Log into Contentful web app
- Go to Settings → Locales
- Confirm default locale shows new code
- Confirm new locale exists with fallback

### 2. Update Application Code
Your API requests don't need to change if:
- You weren't specifying locale (default used automatically)
- You query by locale dynamically

If you hardcoded locale:
```javascript
// Before (if you specified en-US)
client.getEntries({ locale: 'en-US' })

// After - either works:
client.getEntries({ locale: 'es-CL' }) // Get Spanish directly
client.getEntries({ locale: 'en-US' }) // Falls back to Spanish
```

### 3. Enable Locale in Editor
Each content editor needs to:
1. Open any entry
2. Click "Edit locales list" (right sidebar)
3. Check the box for new locale code
4. Save

This is a one-time per-user setting.

### 4. Plan for New Language
If adding English later:
1. Content editors can now add `en-US` translations
2. Until English is added, `en-US` falls back to `es-CL`
3. Gradual translation without breaking anything

## Troubleshooting

### Conflict Error: "Locale es-CL already exists"
**Problem:** You already have a locale with the target code  
**Solution:** Delete or rename the existing locale first, then retry

### Cannot Rename: "Locale is used as fallback"
**Problem:** Other locales use current default as fallback  
**Solution:** Temporarily remove those fallback settings, rename, then restore

### Content Not Visible
**Problem:** Contentful UI showing wrong locale  
**Solution:** Use locale selector (top-right) to switch to renamed locale

### API Returns No Content
**Problem:** Querying old locale code  
**Solution:** Query new locale code or let it fall back automatically

## Safety Features

- ✅ **Dry-run mode** - Preview before making changes
- ✅ **Conflict detection** - Warns about existing locales
- ✅ **Fallback warnings** - Identifies locales that need updates  
- ✅ **Verification step** - Confirms configuration after changes
- ✅ **Error handling** - Clear messages if something fails

## Requirements

- Node.js v18 or higher
- Contentful Management Token with full access
- Admin rights on target space

## CLI Options

```bash
node rename-locale.js --config=<path> [options]

Options:
  --config=<path>    Path to configuration JSON file (required)
  --dry-run          Preview changes without modifying locales
  --help, -h         Show this help message
```

## Best Practices

1. ✅ **Always run dry-run first**
2. ✅ **Backup your space** (create environment copy)
3. ✅ **Test in non-production** if possible
4. ✅ **Communicate with team** before renaming
5. ✅ **Document the change** for future reference
6. ✅ **Verify API behavior** after rename

## Comparison with Content Migration

This tool focuses on **renaming locales**, not migrating content between them.

**When to use locale rename:**
- ✅ Content is in wrong locale code
- ✅ Want zero downtime
- ✅ Want instant change
- ✅ Don't need to move content

**When to migrate content instead:**
- Want to keep both locales with different content
- Need to duplicate content across locales
- Default locale code is already correct

## License

MIT - This sample code is provided as-is without warranty. Use at your own risk.

## Support

This is unofficial sample code provided as-is. For questions about:
- **The script itself**: Review the code or modify it for your needs
- **Contentful APIs**: Consult the [Contentful documentation](https://www.contentful.com/developers/docs/)
- **Your Contentful subscription**: Contact Contentful support through official channels

**Resources:**
- [Example Configs](config.example.json)
- [Contentful Locale Docs](https://www.contentful.com/developers/docs/concepts/locales/)

---

**⚠️ Important:** This renames the default locale entity. The locale is still the "default" but with a new code/name. You cannot change which locale is the default, only rename it.

**Remember**: When in doubt, run dry-run mode first! Always create a backup environment before making changes to production.
