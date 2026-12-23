/**
 * Generates a structured 30-second commercial script.
 * Uses the AI generation API when a key is configured, otherwise
 * falls back to the built-in script generator.
 *
 * @param {Object} brandJson The compiled brand data object
 * @returns {Promise<Object>} Script object { duration: 30, scenes: Array }
 */
export async function generateAdScript(brandJson, frameCount = 6) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      console.log("AI script generation starting...");
      
      const prompt = `You are an expert advertising copywriter and video producer.
Your task is to create a highly personalized, website-specific 30-second commercial script for the following brand details:
${JSON.stringify(brandJson, null, 2)}

You must return exactly ${frameCount} scenes totaling 30 seconds of duration.
The output must be JSON only matching this schema:
{
  "duration": 30,
  "scenes": [
    {
      "sceneNumber": 1,
      "duration": ${(30 / frameCount).toFixed(2)},
      "image": "Leave as empty string \"\" for scenes 1 to ${frameCount - 1} to display clean text animations on gradients. For scene ${frameCount} (last scene), set it to the brand.brand.logo URL.",
      "animation": "slide-left | zoom-in | fade-in | slide-up | slide-right",
      "caption": "Short, punchy frame center heading (max 45 chars, highly specific to this website's unique products, services or features)",
      "voice": "The exact script text for the narration voiceover (max 150 chars, detailed, specific, and personalized using the scraped landing page details, products, and benefits)",
      "music": "upbeat | corporate | vibrant_tech | indie_bright"
    }
  ]
}

Rules:
1. Return ONLY the raw JSON string. Do not wrap it in markdown code blocks like \`\`\`json.
2. For scenes 1 to ${frameCount - 1}, keep the image field as empty string \"\".
3. For scene ${frameCount} (last scene), set the image to the brand logo or main product image.
4. Ensure the sum of scene durations is exactly 30 seconds.
5. The caption MUST be a short, bold heading and the voice text MUST contain the actual details and features of this specific company (never use generic text like 'Welcome to our brand' or 'Loved globally'). Use specific products, pricing, and contact information extracted in the JSON.
6. The last scene voice text must mention the CTA and any contact info (like email or phone) if available.`;

      // Call Gemini 1.5 Flash endpoint
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json"
            }
          }),
          signal: AbortSignal.timeout(15000)
        }
      );

      if (!response.ok) {
        throw new Error(`Script generation API request failed with status ${response.status}`);
      }

      const resData = await response.json();
      const rawText = resData.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!rawText) {
        throw new Error("Empty response received from script generation model.");
      }

      // Parse JSON output
      const adScript = JSON.parse(rawText.trim());
      
      // Clean up and validate basic properties
      if (adScript.scenes && Array.isArray(adScript.scenes)) {
        return adScript;
      }
    } catch (error) {
      console.error("AI script generation failed, falling back to built-in generator:", error.message);
    }
  }

  // Built-in script generator
  console.log("Using built-in script generator.");
  return generateFallbackScript(brandJson, frameCount);
}

/**
 * Built-in script generator — produces a customized commercial script
 * derived from the extracted brand data attributes.
 */
function generateFallbackScript(brandJson, frameCount = 6) {
  const brandName = brandJson.brand?.name || "Our Brand";
  const logoUrl = brandJson.brand?.logo || "";
  const tagline = brandJson.brand?.tagline || "Innovating for a better tomorrow.";
  const description = brandJson.brand?.description || "Discover premium services tailored to your needs.";

  // URL company name extractor for nice fallback headings
  const cleanBrandName = (() => {
    const urlString = brandJson.url || brandJson.metadata?.canonicalUrl || brandJson.metadata?.url || "";
    if (!urlString) {
      const rawName = brandJson.brand?.name || "ADFLOW";
      return rawName.split(/[.:\s]/)[0].toUpperCase();
    }
    try {
      const url = new URL(urlString.startsWith("http") ? urlString : "https://" + urlString);
      let hostname = url.hostname.toLowerCase().split(":")[0];
      const parts = hostname.split(".");
      if (parts.length <= 1) return hostname.toUpperCase();
      const ignoredSubdomains = new Set([
        "www", "web", "m", "mobile", "en", "us", "uk", "fr", "de", "mail", "app", "play", "shop", "blog", "dev", "api", "admin", "login"
      ]);
      let domainIndex = 0;
      while (domainIndex < parts.length - 1 && ignoredSubdomains.has(parts[domainIndex])) {
        domainIndex++;
      }
      return parts[domainIndex].toUpperCase();
    } catch (e) {
      const rawName = brandJson.brand?.name || "ADFLOW";
      return rawName.split(/[.:\s]/)[0].toUpperCase();
    }
  })();

  const productsList = brandJson.products || [];
  const primaryCta = brandJson.cta && brandJson.cta.length > 0 
    ? brandJson.cta[0] 
    : "Get Started";

  const slideDuration = 30 / frameCount;

  // Extract clean headings & paragraphs from scraped text
  const headings = (brandJson.text?.headings || [])
    .map(h => h.trim())
    .filter(h => h.length > 4 && h.length < 50 && !h.toUpperCase().includes("COOKIE"));
    
  const paragraphs = (brandJson.text?.paragraphs || [])
    .map(p => p.trim())
    .filter(p => p.length > 15 && p.length < 120 && !p.toLowerCase().includes("privacy") && !p.toLowerCase().includes("cookie"));

  // Track unique items to completely eliminate duplicates
  const uniqueCaptions = new Set();
  const uniqueVoices = new Set();

  const getUniqueHeading = (index, defaultVal) => {
    for (let j = index; j < headings.length + index; j++) {
      const h = headings[j % headings.length];
      if (h && !uniqueCaptions.has(h.toUpperCase())) {
        uniqueCaptions.add(h.toUpperCase());
        return h.toUpperCase();
      }
    }
    let val = defaultVal;
    let counter = 1;
    while (uniqueCaptions.has(val.toUpperCase())) {
      val = `${defaultVal} - Part ${counter}`;
      counter++;
    }
    uniqueCaptions.add(val.toUpperCase());
    return val.toUpperCase();
  };

  const getUniqueVoice = (index, defaultVal) => {
    for (let j = index; j < paragraphs.length + index; j++) {
      const p = paragraphs[j % paragraphs.length];
      if (p && !uniqueVoices.has(p)) {
        uniqueVoices.add(p);
        return p;
      }
    }
    let val = defaultVal;
    let counter = 1;
    while (uniqueVoices.has(val)) {
      val = `${defaultVal} Moreover, we are dedicated to bringing you the best. (Part ${counter})`;
      counter++;
    }
    uniqueVoices.add(val);
    return val;
  };

  const scenes = [];
  const animations = ["fade-in", "zoom-in", "slide-left", "slide-right", "slide-up"];
  const musicThemes = ["upbeat", "corporate", "vibrant_tech", "indie_bright"];

  for (let i = 0; i < frameCount; i++) {
    const isFirst = (i === 0);
    const isLast = (i === frameCount - 1);
    
    let caption = "";
    let voice = "";

    if (isFirst) {
      caption = getUniqueHeading(0, `DISCOVER ${cleanBrandName}`);
      voice = getUniqueVoice(0, `Welcome to ${brandName}. ${tagline} ${description.slice(0, 80)}`);
    } else if (isLast) {
      caption = `${primaryCta.toUpperCase()} WITH ${cleanBrandName}`;
      const email = brandJson.contact?.email ? `Email us at ${brandJson.contact.email}.` : "";
      const phone = brandJson.contact?.phone ? `Or call ${brandJson.contact.phone}.` : "";
      voice = `Experience the difference with ${cleanBrandName} today. ${email} ${phone} Click ${primaryCta} now!`;
    } else {
      // Intermediate slides
      if (i === 1) {
        caption = getUniqueHeading(1, "TAILORED EXCELLENCE");
        voice = getUniqueVoice(1, `${description.slice(0, 110)} We provide top-tier features to elevate your standards.`);
      } 
      else if (i === 2 && productsList[0]) {
        caption = productsList[0].name ? productsList[0].name.toUpperCase() : "FEATURED CHOICE";
        voice = productsList[0].description 
          ? `${productsList[0].description.slice(0, 110)} ${productsList[0].price ? `Available for ${productsList[0].price}` : ""}`
          : `Discover our premium offering designed specifically to make your life easier.`;
      } 
      else if (i === 3 && productsList[1]) {
        caption = productsList[1].name ? productsList[1].name.toUpperCase() : "PREMIUM SELECTION";
        voice = productsList[1].description
          ? `${productsList[1].description.slice(0, 110)} ${productsList[1].price ? `Starting at ${productsList[1].price}` : ""}`
          : `Explore additional options tailored for individuals and growing businesses alike.`;
      }
      else if (i === 4 && brandJson.text?.testimonials && brandJson.text.testimonials.length > 0) {
        caption = "LOVED BY CUSTOMERS";
        voice = `Here is what our clients say: "${brandJson.text.testimonials[0].slice(0, 100)}..."`;
      }
      else {
        caption = getUniqueHeading(i, `EXPERIENCE ${cleanBrandName}`);
        voice = getUniqueVoice(i, `We are committed to delivering state-of-the-art results for all our clients worldwide.`);
      }
    }

    scenes.push({
      sceneNumber: i + 1,
      duration: Number(slideDuration.toFixed(2)),
      image: isLast ? logoUrl : "",
      animation: animations[i % animations.length],
      caption: caption,
      voice: voice,
      music: musicThemes[i % musicThemes.length]
    });
  }

  return {
    duration: 30,
    scenes
  };
}
