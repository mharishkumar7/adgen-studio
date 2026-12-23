import { generateAdScript } from "../lib/llm.js";

async function test() {
  const brandJson = {
    url: "https://example.com",
    brand: {
      name: "Example Brand",
      logo: "https://example.com/logo.png",
      tagline: "The best example",
      description: "We serve as an example for testing purposes."
    },
    colors: {
      primary: "#6366f1",
      secondary: "#4f46e5",
      accent: "#ec4899",
      background: "#ffffff"
    },
    images: [],
    products: [],
    cta: ["Explore"],
    text: {
      headings: ["Example Domain", "Welcome to Example"],
      paragraphs: ["This domain is for use in illustrative examples.", "More information..."],
      testimonials: []
    },
    social: {},
    contact: {},
    metadata: {}
  };

  console.log("Calling generateAdScript...");
  const start = Date.now();
  const script = await generateAdScript(brandJson, 6);
  console.log(`Finished in ${Date.now() - start}ms`);
  console.log("Script Result:", JSON.stringify(script, null, 2));
}

test();
