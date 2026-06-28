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
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = "https://" + cleaned;
  }

  // Parse as URL object
  const urlObj = new URL(cleaned);

  // Force HTTPS protocol
  urlObj.protocol = "https:";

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
 * Checks if a URL is reachable by making a GET request with a user agent and a timeout.
 * 
 * @param {string} urlStr The normalized URL to check
 * @returns {Promise<boolean>} True if reachable (2xx or 3xx status code), false otherwise
 */
export async function checkReachable(urlStr) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000); // 5-second timeout

  try {
    const response = await fetch(urlStr, {
      method: "GET", // GET is more reliable than HEAD as some CDNs/web servers block HEAD requests
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8"
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    // 2xx or 3xx responses are considered reachable
    return response.status >= 200 && response.status < 400;
  } catch (error) {
    clearTimeout(timeoutId);
    console.error(`Reachability check failed for ${urlStr}:`, error.message);
    return false;
  }
}
