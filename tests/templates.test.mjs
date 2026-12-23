import test from "node:test";
import assert from "node:assert/strict";
import { createSpot, SAMPLE_BRIEF, TEMPLATES } from "../lib/templates.mjs";
import { totalDuration } from "../lib/campaign.mjs";

test("personal spot has greeting, story and closing", () => {
  const spot = createSpot(SAMPLE_BRIEF);
  assert.equal(spot.scenes.length, 6);
  assert.equal(spot.scenes[0].caption, "Hello, I’m Alex Morgan");
  assert.equal(totalDuration(spot.scenes), 30);
});
test("product spot uses product details", () => {
  const spot = createSpot({ ...SAMPLE_BRIEF, mode: "product", name: "Nova Bottle", role: "Insulated bottle" });
  assert.equal(spot.scenes[0].caption, "Introducing Nova Bottle");
  assert.equal(spot.scenes[2].caption, "Insulated bottle");
  assert.equal(TEMPLATES.length, 3);
  assert.throws(() => createSpot({ ...SAMPLE_BRIEF, name: "" }));
});
