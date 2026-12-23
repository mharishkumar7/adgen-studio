import test from "node:test";
import assert from "node:assert/strict";
import { websiteCampaign } from "../lib/website.mjs";
import { enrichScenes } from "../lib/creative.mjs";

test("creative scenes include narration and varied visual directions", () => {
  const campaign = enrichScenes(websiteCampaign("example.com", {
    title: "Example", description: "A useful platform for teams."
  }));
  assert.ok(campaign.scenes.every(s => s.narration && s.visual && s.palette));
  assert.ok(new Set(campaign.scenes.map(s => s.palette)).size > 1);
});

test("generated script is applied to the timeline", () => {
  const base = websiteCampaign("example.com", { title: "Example" });
  const generated = { scenes: base.scenes.map((_, i) => ({ caption: `Caption ${i}`, narration: `Voice ${i}` })) };
  const result = enrichScenes(base, generated);
  assert.equal(result.scenes[2].narration, "Voice 2");
  assert.equal(result.scenes[2].caption, "Caption 2");
});
