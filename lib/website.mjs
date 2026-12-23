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

export function parseReaderPage(markdown) {
  const title = markdown.match(/^Title:\s*(.+)$/m)?.[1]?.trim();
  const body = markdown.split("Markdown Content:").slice(1).join("Markdown Content:").trim();
  if (!title || !body) throw new Error("The reader returned no page content.");
  const headings = Array.from(body.matchAll(/^#{1,3}\s+(.+)$/gm), m => m[1].trim());
  const images = Array.from(body.matchAll(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g), m => m[1]);
  const text = body.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
  return { title, heading: headings[0] || title, subheading: headings[1] || "",
    description: text.slice(0, 180), text, image: { url: images[0] || "" },
    detailImage: images[1], featureImage: images[2] };
}

export async function analyzeWebsite(input) {
  const website = normalizeWebsite(input);
  if (!website) throw new Error("Enter a website address first.");
  try {
    const response = await fetch(`https://r.jina.ai/${website}`, { signal: AbortSignal.timeout(45000) });
    if (!response.ok) throw new Error("Reader unavailable");
    return websiteCampaign(website, parseReaderPage(await response.text()));
  } catch {
    // Metadata provides a second route when the page reader is unavailable.
    try {
      const query = new URLSearchParams({ url: website });
      const response = await fetch(`https://api.microlink.io/?${query}`, { signal: AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok || result.status !== "success" || !result.data) throw new Error("Metadata unavailable");
      return websiteCampaign(website, result.data);
    } catch {
      throw new Error("Both public page readers are unavailable or the site blocks access. Please retry shortly.");
    }
  }
}
