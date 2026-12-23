import test from "node:test";
import assert from "node:assert/strict";
import { DEMO, formatTime, makeScenes, normalizeWebsite, sceneAt, sceneStart, totalDuration } from "../lib/campaign.mjs";

test("sample timeline spans thirty seconds", () => {
  assert.equal(totalDuration(DEMO.scenes), 30);
  assert.deepEqual(sceneAt(DEMO.scenes, 5), { index: 1, local: 0, start: 5 });
  assert.equal(sceneStart(DEMO.scenes, 4), 20);
  assert.equal(sceneAt(DEMO.scenes, 30).index, 5);
});

test("timeline respects edited durations", () => {
  const scenes = [{ duration: 2 }, { duration: 8 }, { duration: 4 }];
  assert.equal(totalDuration(scenes), 14);
  assert.deepEqual(sceneAt(scenes, 7), { index: 1, local: 5, start: 2 });
  assert.equal(sceneStart(scenes, 2), 10);
});

test("generated scenes use the brief", () => {
  const scenes = makeScenes(" Atlas ", " Bottle ", "Light and refreshing. Made daily.");
  assert.equal(scenes.length, 6);
  assert.equal(scenes[0].caption, "Meet Atlas");
  assert.equal(scenes[1].caption, "Bottle");
  assert.equal(scenes[2].caption, "Light and refreshing");
  assert.equal(totalDuration(scenes), 30);
});

test("website addresses and time labels are normalized", () => {
  assert.equal(normalizeWebsite(" example.com "), "https://example.com/");
  assert.equal(normalizeWebsite(""), "");
  assert.throws(() => normalizeWebsite("invalid"));
  assert.equal(formatTime(65.9), "1:05");
  assert.equal(formatTime(-1), "0:00");
});
