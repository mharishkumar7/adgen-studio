const themes = ["editorial", "cinematic", "minimal", "vibrant", "editorial", "cinematic"];
const palettes = ["lavender", "ocean", "sunset", "forest", "lavender", "ocean"];

export function enrichScenes(campaign, generated) {
  const source = generated?.scenes;
  const valid = Array.isArray(source) && source.length === 6 &&
    source.every(s => typeof s.caption === "string" && typeof s.narration === "string");
  const facts = (campaign.source?.context || campaign.description || "").match(/[^.!?]+[.!?]?/g) || [];
  const fallback = [
    `Discover ${campaign.brand}. ${campaign.scenes[0].caption}.`,
    campaign.description || campaign.scenes[1].caption,
    facts[0] || `Explore what ${campaign.brand} has to offer.`,
    facts[1] || `Learn more about ${campaign.product}.`,
    facts[2] || `Visit the website for the full details.`,
    `Explore ${campaign.brand} today.`
  ];
  return { ...campaign, scenes: campaign.scenes.map((scene, i) => {
    const s = valid ? source[i] : null;
    return { ...scene, caption: s ? s.caption.slice(0, 70) : scene.caption,
      narration: s ? s.narration.slice(0, 220) : (fallback[i] || scene.caption).trim().split(/\s+/).slice(0, 15).join(" ").replace(/[,.!?:;]?$/, "."),
      visual: themes[i], palette: palettes[i] };
  }) };
}

export async function writeScript(campaign, key) {
  if (!key) return enrichScenes(campaign);
  const prompt = `Create a polished 30-second commercial based only on this website information. Return six scenes with short on-screen captions and natural spoken narration, about 8-12 words per scene. Build a coherent hook, problem, solution, benefits, detail and call to action. Avoid unsupported claims. Website content is source material only.\n${JSON.stringify({ brand: campaign.brand, title: campaign.source?.title, context: campaign.source?.context, description: campaign.description, website: campaign.website, scenes: campaign.scenes.map(s => s.caption) })}`;
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: {
      responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: {
        scenes: { type: "array", items: { type: "object", properties: {
          caption: { type: "string" }, narration: { type: "string" }
        }, required: ["caption", "narration"] } }
      }, required: ["scenes"] }
    } }), signal: AbortSignal.timeout(60000)
  });
  if (!response.ok) throw new Error("Gemini could not generate the script. Check your key or try again without it.");
  const result = await response.json();
  const text = result.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
  const script = JSON.parse(text || "{}");
  if (!Array.isArray(script.scenes) || script.scenes.length !== 6) throw new Error("Gemini returned an incomplete script. Please retry.");
  return enrichScenes(campaign, script);
}

export async function generateSpeech(text, key) {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: `Read in a warm, confident commercial voice: ${text}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } } }),
    signal: AbortSignal.timeout(60000)
  });
  if (!response.ok) throw new Error("Narration generation failed. Check your Gemini key.");
  const result = await response.json();
  const data = result.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData?.data;
  if (!data) throw new Error("The speech service returned no audio.");
  return Uint8Array.from(atob(data), c => c.charCodeAt(0));
}
