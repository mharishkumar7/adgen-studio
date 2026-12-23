export const TEMPLATES = [
  { id: "prism", name: "Prism Pulse", label: "Electric · energetic", colors: ["#100c32", "#7038fa", "#ff58bd", "#50e9ff"], music: "pulse" },
  { id: "solar", name: "Solar Flare", label: "Warm · expressive", colors: ["#321326", "#ff654d", "#ffc45b", "#fff0bb"], music: "solar" },
  { id: "tidal", name: "Tidal Glass", label: "Cool · polished", colors: ["#06233a", "#008caa", "#5cf2d2", "#b6efff"], music: "tidal" },
];

export const SAMPLE_BRIEF = {
  mode: "personal", name: "Alex Morgan", role: "Creative Developer",
  description: "I build expressive digital experiences that bring ideas to life.",
  highlight: "Interactive design · Web development", cta: "Let’s create together",
  template: "prism", photo: "",
};

export function createSpot(brief) {
  const name = brief.name.trim();
  if (!name) throw new Error("Enter a name to continue.");
  if (!brief.role.trim() || !brief.description.trim()) throw new Error("Add a short title and description.");
  const personal = brief.mode === "personal";
  const scenes = [
    { title: "Greeting", caption: personal ? "Hello, I’m " + name : "Introducing " + name, kind: "greeting", duration: 4 },
    { title: "Reveal", caption: name, kind: "reveal", duration: 5 },
    { title: personal ? "Expertise" : "The benefit", caption: brief.role.trim(), kind: "feature", duration: 5 },
    { title: "The story", caption: brief.description.trim(), kind: "story", duration: 6 },
    { title: "Highlights", caption: brief.highlight.trim() || brief.role.trim(), kind: "detail", duration: 5 },
    { title: "Closing", caption: brief.cta.trim() || (personal ? "Thanks for watching" : "Discover " + name), kind: "close", duration: 5 },
  ];
  return { ...brief, name, mode: personal ? "personal" : "product", scenes };
}
