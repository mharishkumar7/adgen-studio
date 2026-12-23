import test from "node:test";
import assert from "node:assert/strict";
import { parseReaderPage, websiteCampaign } from "../lib/website.mjs";
import { totalDuration } from "../lib/campaign.mjs";

test("website content becomes an editable campaign", () => {
  const campaign = websiteCampaign("https://example.com", {
    publisher: "Example", title: "Example tools", heading: "Build better tools",
    subheading: "Made for teams", description: "A platform for teams. Share projects easily.",
    image: { url: "https://example.com/cover.png" },
  });
  assert.equal(campaign.brand, "Example");
  assert.equal(campaign.scenes[0].caption, "Build better tools");
  assert.equal(campaign.scenes[1].caption, "A platform for teams.");
  assert.equal(campaign.scenes[2].caption, "Made for teams");
  assert.equal(campaign.source.imageUrl, "https://example.com/cover.png");
  assert.equal(totalDuration(campaign.scenes), 30);
});

test("missing page fields still produce a complete timeline", () => {
  const campaign = websiteCampaign("example.com", { title: "Example", image: null });
  assert.equal(campaign.scenes.length, 6);
  assert.equal(campaign.source.imageUrl, "");
  assert.ok(campaign.scenes.every(scene => scene.caption));
});

test("reader output supplies headings, text and images", () => {
  const page = parseReaderPage("Title: Example Studio\n\nURL Source: https://example.com\n\nMarkdown Content:\n# Welcome\n\nA useful product.\n\n## Features\n\n![Product](https://example.com/product.jpg)");
  assert.equal(page.title, "Example Studio");
  assert.equal(page.heading, "Welcome");
  assert.equal(page.subheading, "Features");
  assert.equal(page.image.url, "https://example.com/product.jpg");
  assert.throws(() => parseReaderPage("Request failed"));
});
