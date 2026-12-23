import { normalizeWebsite } from "../../../lib/campaign.mjs";

function decode(value = "") {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}

function meta(html, key) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const attrs = Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g),
      match => [match[1].toLowerCase(), match[2]]));
    if ((attrs.property || attrs.name || "").toLowerCase() === key && attrs.content) return decode(attrs.content);
  }
  return "";
}

export async function POST(request) {
  try {
    const { website } = await request.json();
    const url = normalizeWebsite(website || "");
    if (!url) return Response.json({ message: "Enter a website address." }, { status: 400 });
    const response = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "AdGenStudio/1.0", Accept: "text/html" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Website unavailable");
    const html = (await response.text()).slice(0, 1500000);
    const title = meta(html, "og:site_name") || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
    const host = new URL(url).hostname.replace(/^www\./, "").split(".")[0];
    const brand = (title.split(/\s[|–—-]\s/)[0] || host).slice(0, 40);
    const description = (meta(html, "description") || meta(html, "og:description")).slice(0, 180);
    return Response.json({ brand, description, website: url });
  } catch {
    return Response.json({ message: "Could not import this website. You can enter the brief manually." }, { status: 400 });
  }
}
