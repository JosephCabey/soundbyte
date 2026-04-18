/**
 * Script Sanitizer Utility
 * 
 * Ensures scripts are TTS-safe by removing all URLs, domains, and link artifacts.
 * This is the single source of truth for script cleaning before TTS.
 */

// URL/Domain patterns to detect and remove
const URL_PATTERNS = [
  // Full URLs: http://, https://, www.
  /https?:\/\/[^\s\)\]]+/gi,
  /www\.[^\s\)\]]+/gi,
  
  // Markdown links: [text](url)
  /\[([^\]]+)\]\([^\)]+\)/g,
  
  // Parenthetical domain references: (as.com), (source: espn.com)
  /\((?:source:?\s*)?[a-z0-9\-]+\.(com|net|org|io|co)[^\)]*\)/gi,
  
  // Bare domains: espn.com, as.com, nytimes.com/path (but not in words like "information")
  // Match only standalone domains (not embedded in text)
  /(?<![a-z])[a-z0-9\-]+\.(com|net|org|io|co|gov|edu|uk|de|fr|ca|au|in|br|mx|es|it|ru|jp|cn|kr|tv|info|biz|me|us|mobi|app|news|blog|site|online|store|tech|ai|dev|xyz|club|live|today|pro|expert|link|space|world|media|digital|email|cloud|video|photo|social|shop|money|market|finance|sports|game|music|film|art|design|fashion|food|health|fitness|travel|hotel|flights|cars|auto|realestate|jobs|career|work|business|company|services|solutions|consulting|agency|group|partners|ventures|capital|funds|investment|trading|bank|insurance|law|legal|tax|accountant|medical|doctor|clinic|hospital|pharmacy|dental|vision|beauty|salon|spa|wellness|yoga|gym|training|education|school|college|university|academy|learning|courses|books|library|publishing|press|journal|magazine|newspaper|radio|podcast|stream|watch|play|download|app|software|web|internet|network|hosting|server|domain|email|mail|chat|message|forum|community|social|facebook|twitter|instagram|youtube|linkedin|reddit|pinterest|tiktok|snapchat|whatsapp|telegram|discord|slack|zoom|skype|google|apple|microsoft|amazon|netflix|spotify|uber|airbnb|paypal|stripe|visa|mastercard|amex)(?:\/[^\s\)\]]*)?(?![a-z])/gi,
];

// Artifact patterns left over after URL removal
const ARTIFACT_PATTERNS = [
  // Empty parentheses/brackets
  /\(\s*\)/g,
  /\[\s*\]/g,
  
  // Leftover "source:" prefixes
  /\(source:\s*\)/gi,
  
  // Multiple spaces
  /\s{2,}/g,
];

/**
 * Sanitize a script to remove all URLs and domains
 * @param {string} rawScript - The raw script text
 * @returns {{clean: string, hadUrls: boolean, urlsRemoved: string[]}}
 */
export function sanitizeScript(rawScript) {
  if (!rawScript || typeof rawScript !== 'string') {
    return { clean: '', hadUrls: false, urlsRemoved: [] };
  }
  
  let clean = rawScript;
  const urlsRemoved = [];
  
  // Extract all URLs before removing them (for reporting/debugging)
  for (const pattern of URL_PATTERNS) {
    const matches = rawScript.match(pattern) || [];
    if (matches.length > 0) {
      urlsRemoved.push(...matches);
    }
  }
  
  // Remove all URL patterns
  for (const pattern of URL_PATTERNS) {
    clean = clean.replace(pattern, (match) => {
      // If it's a markdown link like [text](url), try to preserve just the text
      if (match.startsWith('[') && match.includes('](')) {
        const textMatch = match.match(/\[([^\]]+)\]/);
        return textMatch ? textMatch[1] : '';
      }
      return '';
    });
  }
  
  // Remove artifacts left over from URL removal
  for (const pattern of ARTIFACT_PATTERNS) {
    clean = clean.replace(pattern, ' ');
  }
  
  // Final cleanup
  clean = clean
    .trim()
    .replace(/\s+\./g, '.') // Remove spaces before periods
    .replace(/\s+,/g, ',')  // Remove spaces before commas
    .replace(/\s{2,}/g, ' '); // Collapse whitespace
  
  return {
    clean,
    hadUrls: urlsRemoved.length > 0,
    urlsRemoved: [...new Set(urlsRemoved)], // Deduplicate
  };
}

/**
 * Validate that a script is safe for TTS (no URLs remain)
 * @param {string} script - The script to validate
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validateScriptForTTS(script) {
  if (!script || typeof script !== 'string') {
    return { valid: false, errors: ['Script is empty or invalid'] };
  }
  
  const errors = [];
  
  // Check for any remaining URL patterns
  for (const pattern of URL_PATTERNS) {
    const matches = script.match(pattern);
    if (matches && matches.length > 0) {
      errors.push(`Contains URLs: ${matches.slice(0, 3).join(', ')}`);
      break;
    }
  }
  
  // Check minimum length
  if (script.trim().length < 20) {
    errors.push(`Script too short (${script.length} chars, min 20)`);
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Extract URLs from a script to move them into sources metadata
 * @param {string} script - The script to extract from
 * @returns {string[]} - Array of unique URLs found
 */
export function extractUrlsFromScript(script) {
  if (!script || typeof script !== 'string') {
    return [];
  }
  
  const urls = [];
  
  for (const pattern of URL_PATTERNS) {
    const matches = script.match(pattern) || [];
    urls.push(...matches);
  }
  
  // Filter to only valid URLs, deduplicate
  return [...new Set(urls.filter(url => 
    url.startsWith('http') || url.startsWith('www.') || url.includes('.')
  ))];
}

export default {
  sanitizeScript,
  validateScriptForTTS,
  extractUrlsFromScript,
};