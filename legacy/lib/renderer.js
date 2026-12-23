import { chromium } from "playwright";
import { browserSemaphore } from "./browserLimiter";

/**
 * Renders a website using Playwright headless browser with anti-detection bypass,
 * and extracts the fully rendered outerHTML DOM and brand style colors.
 * 
 * Uses "domcontentloaded" strategy (not "load") to avoid timing out on
 * CDN-heavy enterprise sites like Alibaba, Amazon, Flipkart, etc.
 * Falls back to extracting partial DOM if navigation times out.
 * 
 * @param {string} url The normalized URL to render
 * @returns {Promise<Object>} Rendered HTML and extracted design color tokens
 */
export async function renderUrl(url) {
  console.log(`Queueing/Acquiring browser lock to render URL: ${url}`);
  await browserSemaphore.acquire();

  console.log(`Launching stealth headless browser to render URL: ${url}`);
  let browser = null;
  
  try {
    // Launch headless chromium with stealth flags to bypass bot-checks (AWS WAF, etc.)
    browser = await chromium.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-blink-features=AutomationControlled",
        "--disable-dev-shm-usage",
        "--disable-extensions",
        "--disable-gpu",
        "--no-zygote",
        "--no-first-run",
        "--disable-features=SitePerProcess",
        "--renderer-process-limit=1",
        "--js-flags=--max-old-space-size=128"
      ],
      ignoreDefaultArgs: ["--enable-automation"]
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      extraHTTPHeaders: {
        "Accept-Language": "en-US,en;q=0.9",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8",
        "Upgrade-Insecure-Requests": "1"
      }
    });

    const page = await context.newPage();

    // Inject anti-fingerprinting script to bypass 'navigator.webdriver' detection
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
      });
    });

    // Generous navigation timeout for enterprise/CDN-heavy sites
    page.setDefaultNavigationTimeout(45000);

    console.log(`Navigating page to ${url}...`);

    // Use "domcontentloaded" — fires once the HTML document is parsed,
    // WITHOUT waiting for images/scripts/fonts to finish loading.
    // This is critical for CDN-heavy sites (Alibaba, Amazon, Flipkart)
    // that never fully "load" within the timeout window.
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    } catch (navError) {
      // If even domcontentloaded times out, extract whatever partial DOM
      // was loaded before the timeout — this is better than failing entirely.
      const partialHtml = await page.content().catch(() => "");
      if (partialHtml && partialHtml.length > 2000) {
        console.warn(`Navigation timed out for ${url}, but extracted ${partialHtml.length} bytes of partial DOM. Continuing...`);
        return { html: partialHtml, colors: getDefaultColors() };
      }
      throw navError;
    }
    
    // Wait for WAF challenge resolution and page hydration.
    // Use networkidle (up to 3s) for simple sites; cap at 3s for CDN-heavy sites
    // with continuous background XHR/analytics that never reach true idle.
    console.log("Waiting for anti-bot challenge validation and page hydration...");
    try {
      await page.waitForLoadState("networkidle", { timeout: 3000 });
    } catch (_) {
      // Site has continuous background activity; proceed with current DOM state.
    }

    console.log("Extracting rendered HTML and brand colors...");

    // Extract color tokens client-side inside the loaded DOM
    const colors = await page.evaluate(() => {
      function rgbToHex(rgbStr) {
        if (!rgbStr) return null;
        const matches = rgbStr.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
        if (!matches) return null;
        const a = parseFloat(matches[4] ?? 1);
        if (a < 0.1) return null; // skip transparent
        const r = parseInt(matches[1]).toString(16).padStart(2, '0');
        const g = parseInt(matches[2]).toString(16).padStart(2, '0');
        const b = parseInt(matches[3]).toString(16).padStart(2, '0');
        return `#${r}${g}${b}`;
      }

      function getSaturation(hex) {
        if (!hex || !hex.startsWith('#') || hex.length < 7) return 0;
        const r = parseInt(hex.slice(1, 3), 16) / 255;
        const g = parseInt(hex.slice(3, 5), 16) / 255;
        const b = parseInt(hex.slice(5, 7), 16) / 255;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return 0;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const d = max - min;
        return max === 0 ? 0 : d / max;
      }

      function isColorful(hex) {
        if (!hex) return false;
        const s = getSaturation(hex);
        // Saturation > 15% is considered colorful (avoids white/black/grey)
        return s > 0.15;
      }

      const candidates = [];

      // 1. Check meta tags
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta && themeMeta.getAttribute('content')) {
        const val = themeMeta.getAttribute('content').trim();
        const hex = val.startsWith('#') ? val : rgbToHex(val);
        if (hex) candidates.push({ hex, score: 100 });
      }

      // 2. Check logo/brand SVGs and elements
      const logoElements = document.querySelectorAll('svg, [class*="logo"], [id*="logo"], [class*="brand"], [id*="brand"]');
      for (let i = 0; i < logoElements.length; i++) {
        if (i >= 30) break;
        const el = logoElements[i];
        // Check attributes of SVG children
        const paths = el.querySelectorAll('path, circle, rect, polygon, polyline, ellipse');
        for (let j = 0; j < paths.length; j++) {
          if (j >= 20) break;
          const p = paths[j];
          const fill = p.getAttribute('fill');
          const stroke = p.getAttribute('stroke');
          if (fill && fill.startsWith('#') && isColorful(fill)) candidates.push({ hex: fill, score: 80 });
          if (stroke && stroke.startsWith('#') && isColorful(stroke)) candidates.push({ hex: stroke, score: 70 });
        }
        // Check computed colors
        const fill = window.getComputedStyle(el).fill;
        const stroke = window.getComputedStyle(el).stroke;
        const fillHex = rgbToHex(fill);
        const strokeHex = rgbToHex(stroke);
        if (fillHex && isColorful(fillHex)) candidates.push({ hex: fillHex, score: 75 });
        if (strokeHex && isColorful(strokeHex)) candidates.push({ hex: strokeHex, score: 65 });
      }

      // 3. Header/Navbar colors
      const headerElements = document.querySelectorAll('header, nav, [role="banner"], [class*="header"], [class*="navbar"], [class*="nav-bar"], [id*="header"]');
      for (let i = 0; i < headerElements.length; i++) {
        if (i >= 10) break;
        const el = headerElements[i];
        const bg = window.getComputedStyle(el).backgroundColor;
        const hex = rgbToHex(bg);
        if (hex && isColorful(hex)) candidates.push({ hex, score: 60 });
      }

      // 4. Primary buttons and links
      const buttonElements = document.querySelectorAll('button[class*="primary"], a[class*="primary"], button[class*="cta"], a[class*="cta"], .btn-primary, button, a');
      for (let i = 0; i < buttonElements.length; i++) {
        if (i >= 40) break;
        const el = buttonElements[i];
        const bg = window.getComputedStyle(el).backgroundColor;
        const fg = window.getComputedStyle(el).color;
        const bgHex = rgbToHex(bg);
        const fgHex = rgbToHex(fg);
        if (bgHex && isColorful(bgHex)) candidates.push({ hex: bgHex, score: 50 });
        if (fgHex && isColorful(fgHex)) candidates.push({ hex: fgHex, score: 45 });
      }

      // 5. Headings
      const headings = document.querySelectorAll('h1, h2, h3');
      for (let i = 0; i < headings.length; i++) {
        if (i >= 20) break;
        const el = headings[i];
        const color = window.getComputedStyle(el).color;
        const hex = rgbToHex(color);
        if (hex && isColorful(hex)) candidates.push({ hex, score: 40 });
      }

      // 6. CSS custom properties
      const docStyle = getComputedStyle(document.documentElement);
      const vars = ['--primary', '--brand-color', '--color-primary', '--main-color', '--theme-color', '--accent-color', '--secondary', '--color-secondary', '--brand-secondary'];
      vars.forEach(v => {
        const val = docStyle.getPropertyValue(v).trim();
        if (val) {
          const hex = val.startsWith('#') ? val : rgbToHex(val);
          if (hex && isColorful(hex)) candidates.push({ hex, score: 70 });
        }
      });

      // Rank unique candidates by score
      const uniqueCandidates = {};
      candidates.forEach(c => {
        const hex = c.hex.toLowerCase();
        if (!uniqueCandidates[hex] || uniqueCandidates[hex] < c.score) {
          uniqueCandidates[hex] = c.score;
        }
      });

      const sorted = Object.entries(uniqueCandidates)
        .map(([hex, score]) => ({ hex, score }))
        .sort((a, b) => b.score - a.score);

      // Fallback defaults
      let primary = sorted[0]?.hex || '#6366f1';
      let secondary = sorted[1]?.hex || sorted[0]?.hex || '#4f46e5';
      let accent = sorted[2]?.hex || sorted[1]?.hex || '#ec4899';

      // Background
      const bodyBg = window.getComputedStyle(document.body).backgroundColor;
      let background = rgbToHex(bodyBg) || '#ffffff';
      if (background === '#000000') background = '#0a0a0a'; // warm dark black

      return {
        primary:    primary,
        secondary:  secondary,
        accent:     accent,
        background: background
      };
    }).catch(() => getDefaultColors());

    const html = await page.content();
    console.log(`Successfully extracted ${html.length} bytes from ${url}`);

    return { html, colors };
  } catch (error) {
    console.error(`Playwright rendering failed for ${url}:`, error.message);
    throw new Error(`Failed to render website: ${error.message}`);
  } finally {
    if (browser) {
      console.log("Closing browser instance.");
      await browser.close();
    }
    browserSemaphore.release();
    console.log(`Released browser lock for URL: ${url}`);
  }
}

function getDefaultColors() {
  return {
    primary: "#6366f1",
    secondary: "#4f46e5",
    accent: "#ec4899",
    background: "#ffffff"
  };
}
