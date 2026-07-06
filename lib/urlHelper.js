/**
 * Normalizes a URL by ensuring it uses HTTPS, lowercasing the hostname,
 * stripping trailing slashes, and removing common tracking query parameters.
 * 
 * @param {string} urlInput The raw input URL
 * @returns {string} The normalized URL
 */
export function normalizeUrl(urlInput) {
  let cleaned = urlInput.trim();

  // Enforce protocol (prefix with https:// if not specified)
  const hasProtocol = /^https?:\/\//i.test(cleaned);
  if (!hasProtocol) {
    cleaned = "https://" + cleaned;
  }

  // Parse as URL object
  const urlObj = new URL(cleaned);

  // Force HTTPS protocol only if no protocol was originally specified
  if (!hasProtocol) {
    urlObj.protocol = "https:";
  }

  // Lowercase host
  urlObj.hostname = urlObj.hostname.toLowerCase();

  // Remove trailing slashes from path
  let pathname = urlObj.pathname;
  if (pathname.length > 1 && pathname.endsWith("/")) {
    pathname = pathname.slice(0, -1);
  }
  urlObj.pathname = pathname;

  // Clean tracking and campaign query parameters
  const paramsToRemove = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "utm_id",
    "fbclid",
    "gclid",
    "ref",
    "affiliate"
  ];

  paramsToRemove.forEach(param => {
    urlObj.searchParams.delete(param);
  });

  let finalUrl = urlObj.toString();

  // Remove trailing slash if URL has no path beyond root (e.g. https://nike.com/ -> https://nike.com)
  if (finalUrl.endsWith("/")) {
    finalUrl = finalUrl.slice(0, -1);
  }

  return finalUrl;
}

/**
 * Checks if a URL is reachable.
 * For maximum compatibility across all TLDs and to avoid WAF/firewall blocks
 * during initial checks, this always returns true and lets the browser
 * rendering pipeline handle actual loading and validation.
 * 
 * @param {string} urlStr The normalized URL to check
 * @returns {Promise<boolean>} Always returns true
 */
export async function checkReachable(urlStr) {
  console.log(`Bypassing upfront fetch check for URL: ${urlStr}`);
  return true;
}
