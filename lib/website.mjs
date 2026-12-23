import { normalizeWebsite, PALETTES } from "./campaign.mjs";

export function websiteCampaign(website, data) {
  const url = new URL(normalizeWebsite(website));
  const clean = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const host = url.hostname.replace(/^www\./, "").split(".")[0];
  const publisher = clean(data.publisher);
  const title = clean(data.title) || clean(data.heading) || host;
  const brand = (publisher && !publisher.includes(".") ? publisher : title.split(/\s[|–—-]\s/)[0] || host).slice(0, 40);
  const heading = (clean(data.heading) || title).slice(0, 70);
  const description = (clean(data.description) || clean(data.text)).slice(0, 180);
  const subheading = clean(data.subheading).slice(0, 70);
  const sentences = description.match(/[^.!?]+[.!?]?/g)?.map(s => s.trim()).filter(Boolean) || [];
  const palettes = Object.keys(PALETTES);
  const palette = palettes[Array.from(host).reduce((n, c) => n + c.charCodeAt(0), 0) % palettes.length];
  const short = value => value.length > 70 ? value.slice(0, 67).replace(/\s+\S*$/, "") + "…" : value;
  const captions = [
    ["The reveal", heading],
    ["The overview", short(sentences[0] || description || title)],
    ["The feature", subheading || short(sentences[1] || heading)],
    ["The detail", short(sentences[2] || description || title)],
    ["The perspective", subheading || short(sentences[0] || title)],
    ["The close", short(`Explore ${brand}`)],
  ];
  const kinds = ["reveal", "product", "benefit", "detail", "ritual", "close"];
  let imageUrl = clean(data.image?.url);
  try {
    const image = new URL(imageUrl);
    if (!["https:", "http:"].includes(image.protocol)) imageUrl = "";
  } catch { imageUrl = ""; }
  return {
    brand, product: heading.slice(0, 50), description, website: url.href, palette,
    source: { title: title.slice(0, 100), context: clean(data.text).slice(0, 1800), imageUrl, images: [imageUrl, data.detailImage?.url || data.detailImage, data.featureImage?.url || data.featureImage]
      .filter((v, i, a) => typeof v === "string" && /^https?:\/\//i.test(v) && a.indexOf(v) === i) },
    scenes: captions.map(([title, caption], i) => ({ title, caption, kind: kinds[i], duration: 5 })),
  };
}

export async function analyzeWebsite(input) {
  const website = normalizeWebsite(input);
  if (!website) throw new Error("Enter a website address first.");
  const query = new URLSearchParams({
    url: website, text: "true",
    "data.heading.selector": "h1", "data.heading.attr": "text",
    "data.subheading.selector": "h2", "data.subheading.attr": "text",
    "data.detailImage.selector": "main img", "data.detailImage.attr": "src", "data.detailImage.type": "url",
    "data.featureImage.selector": "article img", "data.featureImage.attr": "src", "data.featureImage.type": "url",
  });
  const response = await fetch(`https://api.microlink.io/?${query}`, { signal: AbortSignal.timeout(45000) });
  const result = await response.json();
  if (!response.ok || result.status !== "success" || !result.data) {
    throw new Error("This website could not be analyzed. Try another public page or try again later.");
  }
  return websiteCampaign(website, result.data);
}
