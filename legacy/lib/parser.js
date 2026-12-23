import * as cheerio from "cheerio";

/**
 * Clean the HTML by removing script, style, iframe, noscript, svg,
 * and elements matching typical cookie consent banners, ads, and modals.
 * 
 * @param {string} htmlString The raw HTML string
 * @returns {string} The cleaned HTML string
 */
export function cleanHtml(htmlString) {
  if (!htmlString) return "";
  
  const $ = cheerio.load(htmlString);

  // Remove standard non-content tags
  $("script, style, iframe, noscript, svg").remove();

  // Common selectors for cookie banners, cookie consents, newsletters, modals, popups, and ads
  const junkSelectors = [
    // Cookie / GDPR / Consent banners
    '[class*="cookie-consent" i]', '[class*="cookie-banner" i]', '[id*="cookie-banner" i]',
    '[class*="consent-banner" i]', '[class*="consent-modal" i]',
    '[class*="gdpr" i]', '[id*="gdpr" i]',
    
    // Modals & Popups that are overlays
    '[class*="popup-modal" i]', '[class*="promo-popup" i]',
    
    // Ads
    '[class*="ad-" i]', '[id*="ad-" i]',
    '[class*="ads-" i]', '[id*="ads-" i]',
    'ins.adsbygoogle',
    
    // Newsletters
    '[class*="newsletter-signup" i]'
  ];

  junkSelectors.forEach(selector => {
    try {
      $(selector).remove();
    } catch (e) {
      // Ignore selectors that might fail evaluation
    }
  });

  // Clean empty tags or comments
  $("*").each((_, el) => {
    const text = $(el).text().trim();
    if (!text && el.children.length === 0 && !$(el).is("img, input, hr, br")) {
      $(el).remove();
    }
  });

  return $.html();
}

/**
 * Helper to resolve a relative URL to absolute URL.
 */
function resolveUrl(url, baseUrl) {
  if (!url) return "";
  try {
    return new URL(url, baseUrl).toString();
  } catch (e) {
    return url;
  }
}

/**
 * Extract SEO and social metadata tags.
 * 
 * @param {string} htmlString The raw HTML string
 * @param {string} baseUrl The base URL of the site to resolve relative URLs
 * @returns {Object} Extracted metadata object
 */
export function extractMetadata(htmlString, baseUrl) {
  const $ = cheerio.load(htmlString);

  const title = $("title").text().trim() ||
                $('meta[property="og:title"]').attr("content") ||
                $('meta[name="twitter:title"]').attr("content") || "";

  const description = $('meta[name="description"]').attr("content") ||
                      $('meta[property="og:description"]').attr("content") ||
                      $('meta[name="twitter:description"]').attr("content") || "";

  const keywords = $('meta[name="keywords"]').attr("content") || "";

  const language = $("html").attr("lang") ||
                   $('meta[name="language"]').attr("content") ||
                   $('meta[http-equiv="content-language"]').attr("content") || "en";

  // Favicon extraction
  let favicon = $('link[rel="shortcut icon"]').attr("href") ||
                $('link[rel="icon"]').attr("href") ||
                $('link[rel="apple-touch-icon"]').attr("href") || "";
  
  if (favicon) {
    favicon = resolveUrl(favicon, baseUrl);
  } else {
    favicon = resolveUrl("/favicon.ico", baseUrl);
  }

  // Social Images
  let ogImage = $('meta[property="og:image"]').attr("content") || "";
  if (ogImage) ogImage = resolveUrl(ogImage, baseUrl);

  let twitterImage = $('meta[name="twitter:image"]').attr("content") ||
                     $('meta[name="twitter:image:src"]').attr("content") || "";
  if (twitterImage) twitterImage = resolveUrl(twitterImage, baseUrl);

  // Canonical URL
  let canonicalUrl = $('link[rel="canonical"]').attr("href") || "";
  if (canonicalUrl) canonicalUrl = resolveUrl(canonicalUrl, baseUrl);

  return {
    title,
    description,
    keywords,
    language,
    favicon,
    ogImage,
    twitterImage,
    canonicalUrl: canonicalUrl || baseUrl
  };
}

/**
 * Extract brand information (Brand Name, Logo, Tagline, Company Description).
 * 
 * @param {string} htmlString The cleaned HTML string
 * @param {Object} metadata The extracted metadata object
 * @param {string} baseUrl The base URL of the site
 * @returns {Object} Extracted brand details
 */
export function extractBrand(htmlString, metadata, baseUrl) {
  const $ = cheerio.load(htmlString);
  const brandDetails = {
    brandName: "",
    logo: "",
    tagline: "",
    companyDescription: metadata.description || ""
  };

  // 1. Resolve Brand Name
  const ogSiteName = $('meta[property="og:site_name"]').attr("content");
  const ogTitle = $('meta[property="og:title"]').attr("content");
  
  if (ogSiteName) {
    brandDetails.brandName = ogSiteName.trim();
  } else if (ogTitle && !ogTitle.includes("|") && !ogTitle.includes("-")) {
    brandDetails.brandName = ogTitle.trim();
  } else if (metadata.title) {
    const titleParts = metadata.title.split(/[|·\-\–\—]/);
    brandDetails.brandName = titleParts[0].trim();
  }
  
  // Fallbacks for Brand Name
  if (!brandDetails.brandName) {
    const firstH1 = $("h1").first().text().trim();
    if (firstH1 && firstH1.length < 30) {
      brandDetails.brandName = firstH1;
    } else {
      try {
        const urlObj = new URL(baseUrl);
        const hostParts = urlObj.hostname.replace("www.", "").split(".");
        brandDetails.brandName = hostParts[0].charAt(0).toUpperCase() + hostParts[0].slice(1);
      } catch (e) {
        brandDetails.brandName = "Brand";
      }
    }
  }

  // 2. Resolve Logo
  const logoSelectors = [
    'img[src*="logo" i]',
    'img[class*="logo" i]',
    'img[id*="logo" i]',
    'a[class*="logo" i] img',
    'header img',
    'nav img'
  ];

  let logoUrl = "";
  for (const selector of logoSelectors) {
    const imgEl = $(selector).first();
    const src = imgEl.attr("src") || imgEl.attr("data-src");
    if (src) {
      logoUrl = src;
      break;
    }
  }

  if (logoUrl) {
    brandDetails.logo = resolveUrl(logoUrl, baseUrl);
  } else {
    brandDetails.logo = metadata.ogImage || metadata.favicon || "";
  }

  // 3. Resolve Tagline
  const subheadings = $("h2, h3, p.subtitle, .hero-subtitle");
  let bestTagline = "";
  subheadings.each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length >= 10 && text.length <= 80 && !bestTagline) {
      bestTagline = text;
    }
  });

  if (!bestTagline && metadata.title) {
    // Attempt to extract tagline from title (e.g. after divider)
    const titleParts = metadata.title.split(/[|·\-\–\—\:]/);
    if (titleParts.length > 1) {
      const candidate = titleParts.slice(1).join(" ").trim();
      if (candidate && candidate.length >= 10 && candidate.length <= 80) {
        bestTagline = candidate;
      }
    }
  }

  brandDetails.tagline = bestTagline || `Experience premium quality with ${brandDetails.brandName}`;

  // 4. Resolve Company Description
  if (!brandDetails.companyDescription || brandDetails.companyDescription.length < 30) {
    let bestDesc = brandDetails.companyDescription || "";
    $("p").each((_, el) => {
      const text = $(el).text().trim();
      if (text && text.length > 50 && text.length < 350 && (!bestDesc || bestDesc.length < text.length)) {
        bestDesc = text;
      }
    });
    brandDetails.companyDescription = bestDesc;
  }

  if (!brandDetails.companyDescription || brandDetails.companyDescription.length < 30) {
    if (metadata.description) {
      brandDetails.companyDescription = metadata.description;
    } else if (metadata.title) {
      brandDetails.companyDescription = `Welcome to ${brandDetails.brandName}. Discover ${metadata.title} - browse our latest features, catalog, and contact details online.`;
    } else {
      brandDetails.companyDescription = `Welcome to ${brandDetails.brandName}. Explore our brand services, features, and values online.`;
    }
  }

  return brandDetails;
}

/**
 * Extract non-junk images from the HTML document.
 * 
 * @param {string} htmlString The raw or cleaned HTML string
 * @param {string} baseUrl The base URL to resolve relative paths
 * @returns {Array<Object>} List of image objects { url, alt }
 */
export function extractImages(htmlString, baseUrl) {
  const $ = cheerio.load(htmlString);
  const images = [];
  const seenUrls = new Set();

  $("img").each((_, el) => {
    const src = $(el).attr("src") || $(el).attr("data-src") || $(el).attr("data-original");
    const alt = $(el).attr("alt")?.trim() || "";

    if (!src) return;

    const srcLower = src.toLowerCase();
    const classLower = ($(el).attr("class") || "").toLowerCase();
    const idLower = ($(el).attr("id") || "").toLowerCase();

    const isJunk = 
      srcLower.includes("avatar") || srcLower.includes("icon") || srcLower.includes("logo") ||
      srcLower.includes("emoji") || srcLower.includes("spinner") || srcLower.includes("loader") ||
      classLower.includes("avatar") || classLower.includes("icon") || classLower.includes("logo") ||
      idLower.includes("avatar") || idLower.includes("icon") || idLower.includes("logo") ||
      srcLower.endsWith(".svg") || srcLower.includes("sprite") || srcLower.includes("bg-") ||
      srcLower.includes("pixel") || srcLower.includes("track") || srcLower.includes("analytics");

    if (isJunk) return;

    const resolvedUrl = resolveUrl(src, baseUrl);
    if (resolvedUrl && !seenUrls.has(resolvedUrl)) {
      seenUrls.add(resolvedUrl);
      images.push({
        url: resolvedUrl,
        alt: alt || "Website Image"
      });
    }
  });

  return images.slice(0, 12);
}

/**
 * Extract all main headings, body paragraphs, testimonials, and call-to-actions.
 * 
 * @param {string} htmlString The cleaned HTML string
 * @returns {Object} { headings: string[], paragraphs: string[], testimonials: string[], ctas: string[] }
 */
export function extractTextAndCTA(htmlString) {
  const $ = cheerio.load(htmlString);
  const headings = [];
  const paragraphs = [];
  const testimonials = [];
  const ctas = new Set();

  // 1. Gather headings
  $("h1, h2, h3").each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 4 && text.length < 100 && !headings.includes(text)) {
      headings.push(text);
    }
  });

  // 2. Gather paragraphs
  $("p").each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 30 && text.length < 400 && !paragraphs.includes(text)) {
      paragraphs.push(text);
    }
  });

  // 3. Testimonials heuristic check
  $('[class*="testimonial" i], [id*="testimonial" i], [class*="review" i], [id*="review" i], blockquote').each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 25 && text.length < 350) {
      const cleanedText = text.replace(/\s+/g, ' ');
      if (!testimonials.includes(cleanedText)) {
        testimonials.push(cleanedText);
      }
    }
  });

  // 4. Gather CTAs
  const ctaHooks = [
    /buy\s+now/i, /get\s+started/i, /shop\s+now/i, /shop\s+the/i, /download/i, 
    /register/i, /contact\s+us/i, /sign\s+up/i, /join\s+free/i, /try\s+now/i,
    /learn\s+more/i, /add\s+to\s+cart/i, /subscribe/i, /book\s+now/i
  ];

  $("a, button, input[type='button'], input[type='submit']").each((_, el) => {
    const text = $(el).text().trim().replace(/\s+/g, ' ');
    if (text && text.length > 2 && text.length < 30) {
      const isCta = ctaHooks.some(hook => hook.test(text));
      if (isCta) {
        ctas.add(text);
      }
    }
  });

  return {
    headings: headings.slice(0, 15),
    paragraphs: paragraphs.slice(0, 15),
    testimonials: testimonials.slice(0, 6),
    ctas: Array.from(ctas)
  };
}

/**
 * Extract products or services from the website content.
 * 
 * @param {string} htmlString The cleaned HTML string
 * @param {string} baseUrl The base URL to resolve relative URLs
 * @returns {Array<Object>} List of products/services
 */
export function extractProductsOrServices(htmlString, baseUrl) {
  const $ = cheerio.load(htmlString);
  const products = [];

  const productCards = $('[class*="product" i], [class*="item" i], [class*="card" i]');
  
  productCards.each((_, card) => {
    const text = $(card).text();
    const hasPrice = /[\$\€\£\¥]\s*\d+/.test(text) || /price|cost/i.test(text);
    
    if (hasPrice) {
      let name = $(card).find('h3, h4, h5, [class*="title" i], [class*="name" i]').first().text().trim();
      if (!name) {
        name = $(card).find('a').first().text().trim();
      }
      
      const imgEl = $(card).find('img').first();
      const imageSrc = imgEl.attr("src") || imgEl.attr("data-src");
      const resolvedImg = imageSrc ? resolveUrl(imageSrc, baseUrl) : "";
      
      const priceMatches = text.match(/([\$\€\£\¥]\s*\d+(?:\.\d{2})?)/);
      const price = priceMatches ? priceMatches[0] : "";
      
      const desc = $(card).find('p, [class*="desc" i], [class*="detail" i]').first().text().trim();

      if (name && name.length > 3 && name.length < 80) {
        if (!products.some(p => p.name === name)) {
          products.push({
            name,
            image: resolvedImg,
            description: desc.slice(0, 150) || "Explore our featured item.",
            price: price || "Contact for Price"
          });
        }
      }
    }
  });

  // Fallback: Services / Features
  if (products.length === 0) {
    $('[class*="feature" i], [class*="service" i], section').each((_, sec) => {
      $(sec).find('h3, h4, li').each((_, item) => {
        const titleText = $(item).text().trim();
        if (titleText && titleText.length > 5 && titleText.length < 60) {
          const descText = $(item).next('p').text().trim() || "High quality professional service.";
          if (!products.some(p => p.name === titleText)) {
            products.push({
              name: titleText,
              image: "",
              description: descText.slice(0, 150),
              price: "Service"
            });
          }
        }
      });
    });
  }

  return products.slice(0, 6);
}

/**
 * Extract social media links and contact details.
 * 
 * @param {string} htmlString The cleaned HTML string
 * @returns {Object} { social: Object, contact: Object }
 */
export function extractSocialAndContact(htmlString) {
  const $ = cheerio.load(htmlString);
  const social = {
    instagram: "",
    facebook: "",
    linkedin: "",
    twitter: "",
    youtube: ""
  };

  const contact = {
    email: "",
    phone: "",
    address: ""
  };

  $("a").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;

    if (href.includes("instagram.com/")) social.instagram = href;
    else if (href.includes("facebook.com/")) social.facebook = href;
    else if (href.includes("linkedin.com/")) social.linkedin = href;
    else if (href.includes("twitter.com/") || href.includes("x.com/")) social.twitter = href;
    else if (href.includes("youtube.com/")) social.youtube = href;
    
    if (href.startsWith("mailto:")) {
      const email = href.replace("mailto:", "").trim();
      if (email && !contact.email) {
        contact.email = email.split("?")[0];
      }
    }

    if (href.startsWith("tel:")) {
      const phone = href.replace("tel:", "").trim();
      if (phone && !contact.phone) {
        contact.phone = phone.split("?")[0];
      }
    }
  });

  const pageText = $("body").text();

  if (!contact.email) {
    const emailMatch = pageText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch) {
      contact.email = emailMatch[0];
    }
  }

  if (!contact.phone) {
    const phoneMatch = pageText.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
    if (phoneMatch) {
      contact.phone = phoneMatch[0];
    }
  }

  $('[class*="address" i], [id*="address" i], footer, [class*="contact" i]').each((_, el) => {
    const text = $(el).text().trim();
    const matchesAddress = /(?:street|ave|road|rd|blvd|st\.|suite|building|floor|zip\s*code|\b\d{5}\b)/i.test(text);
    if (matchesAddress && text.length > 15 && text.length < 180 && !contact.address) {
      contact.address = text.replace(/\s+/g, ' ');
    }
  });

  return { social, contact };
}
