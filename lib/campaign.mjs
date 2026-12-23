export const PALETTES = {
  lavender: { name: "Lavender", colors: ["#cab9fa", "#8057d5", "#352164"], ink: "#251747" },
  ocean: { name: "Ocean", colors: ["#a5e5e5", "#298b9c", "#123f59"], ink: "#103a46" },
  sunset: { name: "Sunset", colors: ["#ffd1a5", "#e46d57", "#853b59"], ink: "#542336" },
  forest: { name: "Forest", colors: ["#c8e8ba", "#648b59", "#263f38"], ink: "#253c31" },
};

export const DEMO = {
  brand: "Aura",
  product: "Daily Serum",
  description: "A lightweight hydrating serum with a fresh, dewy finish.",
  website: "",
  palette: "lavender",
  scenes: [
    { title: "The reveal", caption: "Meet your daily glow", kind: "reveal", duration: 5 },
    { title: "The product", caption: "Aura Daily Serum", kind: "product", duration: 5 },
    { title: "The benefit", caption: "Hydration, reimagined", kind: "benefit", duration: 5 },
    { title: "The detail", caption: "Light as air. Rich in care.", kind: "detail", duration: 5 },
    { title: "The ritual", caption: "Your morning ritual", kind: "ritual", duration: 5 },
    { title: "The close", caption: "Discover Aura", kind: "close", duration: 5 },
  ],
};

export function makeScenes(brand, product, description) {
  const b = brand.trim() || "Your brand";
  const p = product.trim() || "Signature product";
  const benefit = description.trim().split(/[.!?]/)[0].split(/\s+/).slice(0, 7).join(" ");
  return [
    { title: "The reveal", caption: `Meet ${b}`, kind: "reveal", duration: 5 },
    { title: "The product", caption: p, kind: "product", duration: 5 },
    { title: "The benefit", caption: benefit || "Made for your everyday", kind: "benefit", duration: 5 },
    { title: "The detail", caption: `Discover ${p}`, kind: "detail", duration: 5 },
    { title: "The ritual", caption: `Experience ${b}`, kind: "ritual", duration: 5 },
    { title: "The close", caption: `Discover ${b}`, kind: "close", duration: 5 },
  ];
}

export function totalDuration(scenes) {
  return scenes.reduce((sum, scene) => sum + scene.duration, 0);
}

export function sceneAt(scenes, seconds) {
  let start = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (seconds < start + scenes[i].duration || i === scenes.length - 1) {
      return { index: i, local: Math.max(0, seconds - start), start };
    }
    start += scenes[i].duration;
  }
  return { index: 0, local: 0, start: 0 };
}

export function sceneStart(scenes, index) {
  return totalDuration(scenes.slice(0, index));
}

export function formatTime(seconds) {
  const n = Math.max(0, Math.floor(seconds));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

export function normalizeWebsite(value) {
  const input = value.trim();
  if (!input) return "";
  const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) throw new Error("Enter a valid website address.");
  return url.href;
}
