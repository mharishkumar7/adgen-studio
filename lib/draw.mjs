import { drawSpot } from "./spot-draw.mjs";

export function drawCampaign(ctx, spot, seconds, width = 1280, height = 720, images = []) {
  drawSpot(ctx, spot, seconds, width, height, Array.isArray(images) ? images[0] : images);
}
