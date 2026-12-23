import test from "node:test";
import assert from "node:assert/strict";
import { formatTime, sceneAt, sceneStart, totalDuration } from "../lib/campaign.mjs";

const scenes = [{ duration: 4 }, { duration: 6 }, { duration: 5 }];
test("timeline resolves scene boundaries", () => {
  assert.equal(totalDuration(scenes), 15);
  assert.equal(sceneStart(scenes, 2), 10);
  assert.deepEqual(sceneAt(scenes, 4), { index: 1, local: 0, start: 4 });
  assert.equal(sceneAt(scenes, 15).index, 2);
});
test("time labels are formatted", () => {
  assert.equal(formatTime(65.9), "1:05");
  assert.equal(formatTime(-1), "0:00");
});
