import { PALETTES, sceneAt } from "./campaign.mjs";
import { drawSpot } from "./spot-draw.mjs";

function rounded(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function gradient(ctx, x, y, x2, y2, stops) {
  const g = ctx.createLinearGradient(x, y, x2, y2);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}

function fitText(ctx, value, x, y, maxWidth, size, weight, color) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  let s = size;
  while (ctx.measureText(value).width > maxWidth && s > 16) {
    s -= 2;
    ctx.font = `${weight} ${s}px Arial, sans-serif`;
  }
  ctx.fillText(value, x, y);
}

function bottle(ctx, brand, product, colors, t) {
  const [, mid, dark] = colors;
  ctx.save();
  ctx.translate(918, 360 + Math.sin(t * 2) * 5);
  ctx.rotate(-0.075 + Math.sin(t * 1.3) * 0.012);
  ctx.shadowColor = "rgba(29, 12, 57, .32)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetX = 20;
  ctx.shadowOffsetY = 24;
  rounded(ctx, -113, -115, 226, 300, 43,
    gradient(ctx, -113, 0, 113, 0, [[0, dark], [.08, mid], [.23, "#f4eaff"], [.42, "#e4d8fa"], [.75, mid], [.94, dark], [1, mid]]));
  ctx.shadowColor = "transparent";
  rounded(ctx, -101, -101, 202, 266, 33,
    gradient(ctx, 0, -101, 0, 165, [[0, "rgba(255,255,255,.3)"], [.5, "rgba(255,255,255,.05)"], [1, "rgba(40,15,60,.18)"]]));
  rounded(ctx, -65, -183, 130, 77, 15,
    gradient(ctx, -65, 0, 65, 0, [[0, dark], [.16, mid], [.4, "#f0e8ff"], [.6, mid], [1, dark]]));
  rounded(ctx, -44, -225, 88, 57, 25,
    gradient(ctx, -44, 0, 44, 0, [[0, dark], [.3, mid], [.55, "#e8dcfc"], [1, dark]]));
  for (let i = -57; i < 60; i += 6) {
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(i, -173, 2, 57);
  }
  rounded(ctx, -88, -26, 176, 133, 5, "rgba(250,246,255,.83)");
  ctx.textAlign = "center";
  fitText(ctx, brand.toUpperCase(), 0, 22, 150, 33, 700, dark);
  ctx.fillStyle = mid;
  ctx.fillRect(-22, 36, 44, 2);
  fitText(ctx, product.toUpperCase(), 0, 67, 150, 15, 600, dark);
  ctx.font = "11px Arial";
  ctx.fillStyle = dark;
  ctx.fillText("STUDIO EDITION", 0, 90);
  ctx.restore();
}

function websiteVisual(ctx, campaign, colors, image, t, visual) {
  const [light, mid, dark] = colors;
  ctx.save();
  ctx.translate(925, 355 + Math.sin(t * 2) * 4);
  ctx.rotate(visual === "vibrant" ? .07 : visual === "minimal" ? 0 : -.045);
  if (visual === "cinematic" && image) {
    ctx.beginPath();
    ctx.roundRect(-228, -225, 456, 450, 32);
    ctx.clip();
    const scale = Math.max(456 / image.width, 450 / image.height) * (1 + .025 * Math.sin(t));
    ctx.drawImage(image, -image.width * scale / 2, -image.height * scale / 2, image.width * scale, image.height * scale);
    ctx.restore();
    return;
  }
  ctx.shadowColor = "rgba(25, 12, 52, .35)";
  ctx.shadowBlur = 35;
  ctx.shadowOffsetY = 18;
  rounded(ctx, -225, -185, 450, 370, 24, "#f8f5ff");
  ctx.shadowColor = "transparent";
  rounded(ctx, -207, -166, 414, 35, 11, "#e9e3f6");
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-190 + i * 14, -149, 4, 0, Math.PI * 2);
    ctx.fillStyle = mid;
    ctx.fill();
  }
  ctx.textAlign = "left";
  let hostname = "";
  try { hostname = new URL(campaign.website).hostname; } catch { /* Shared campaigns may omit a URL. */ }
  fitText(ctx, hostname, -143, -143, 335, 15, 600, dark);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-207, -116, 414, 210, 14);
  ctx.clip();
  ctx.fillStyle = gradient(ctx, -207, -116, 207, 94, [[0, light], [.5, mid], [1, dark]]);
  ctx.fillRect(-207, -116, 414, 210);
  if (image) {
    const scale = Math.max(414 / image.width, 210 / image.height);
    ctx.drawImage(image, -207 + (414 - image.width * scale) / 2, -116 + (210 - image.height * scale) / 2, image.width * scale, image.height * scale);
  } else {
    ctx.strokeStyle = "rgba(255,255,255,.45)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(60, -15, 55 + i * 17, 70 + i * 13, -.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    fitText(ctx, campaign.brand, -185, 55, 280, 28, 700, "#fff");
  }
  ctx.restore();
  fitText(ctx, campaign.source.title, -199, 130, 390, 23, 700, dark);
  rounded(ctx, -199, 148, 270, 6, 3, light);
  ctx.restore();
}

export function drawCampaign(ctx, campaign, seconds, width = 1280, height = 720, images = []) {
  if (campaign.mode) { drawSpot(ctx, campaign, seconds, width, height, Array.isArray(images) ? images[0] : images); return; }
  const { index, local } = sceneAt(campaign.scenes, seconds);
  const scene = campaign.scenes[index];
  if (!scene) return;
  const palette = PALETTES[scene.palette || campaign.palette] || PALETTES.lavender;
  const [light, mid, dark] = palette.colors;
  const image = Array.isArray(images) ? images[index % images.length] || images.find(Boolean) : images;
  const t = local / scene.duration;
  ctx.save();
  ctx.scale(width / 1280, height / 720);
  ctx.fillStyle = gradient(ctx, 0, 0, 1280, 720, [[0, light], [.47, mid], [1, dark]]);
  ctx.fillRect(0, 0, 1280, 720);
  const glow = ctx.createRadialGradient(910, 200, 10, 910, 200, 560);
  glow.addColorStop(0, "rgba(255,255,255,.62)");
  glow.addColorStop(.55, "rgba(255,255,255,.12)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 720);
  // Sculptural rings and fine lines create a consistent visual system across scenes.
  ctx.save();
  ctx.translate(947 + (index % 3) * 40, 301);
  ctx.rotate(-.38 + index * .27);
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    if (scene.visual === "minimal") ctx.rect(-220 - i * 20, -220 - i * 20, 440 + i * 40, 440 + i * 40);
    else if (scene.visual === "vibrant") {
      for (let j = 0; j <= 6; j++) {
        const a = j * Math.PI / 3, r = 230 + i * 20;
        if (j === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    } else ctx.ellipse(0, 0, 215 + i * 19, 260 + i * 19, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,255,255,${.28 - i * .014})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = gradient(ctx, 0, 530, 0, 720, [[0, "rgba(255,255,255,.07)"], [1, "rgba(30,12,60,.28)"]]);
  ctx.fillRect(0, 530, 1280, 190);
  ctx.save();
  ctx.translate(916, 561);
  ctx.scale(1, .23);
  const shadow = ctx.createRadialGradient(0, 0, 8, 0, 0, 240);
  shadow.addColorStop(0, "rgba(28,10,52,.5)");
  shadow.addColorStop(1, "rgba(28,10,52,0)");
  ctx.fillStyle = shadow;
  ctx.fillRect(-245, -245, 490, 490);
  ctx.restore();
  ctx.save();
  const transition = Math.min(1, local / .65);
  const eased = 1 - Math.pow(1 - transition, 3);
  ctx.globalAlpha = .35 + .65 * eased;
  ctx.translate((1 - eased) * 45, 0);
  ctx.translate(918, 360);
  const zoom = scene.kind === "detail" ? 1.23 : scene.kind === "benefit" ? .88 : 1;
  ctx.scale(zoom, zoom);
  ctx.rotate(scene.kind === "ritual" ? .12 : scene.kind === "close" ? -.08 : 0);
  ctx.translate(-918, -360);
  if (campaign.source) websiteVisual(ctx, campaign, palette.colors, image, t * 2, scene.visual);
  else bottle(ctx, campaign.brand, campaign.product, palette.colors, t * 2);
  ctx.restore();
  const enter = Math.min(1, local * 3 + .25);
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.translate((1 - enter) * -18, 0);
  ctx.textAlign = "left";
  rounded(ctx, 67, 78, 44, 4, 2, "#fff");
  ctx.font = "600 18px Arial";
  ctx.fillStyle = "rgba(255,255,255,.92)";
  ctx.letterSpacing = "3px";
  ctx.fillText(campaign.brand.toUpperCase().slice(0, 24), 67, 117);
  ctx.letterSpacing = "0px";
  const words = scene.caption.split(/\s+/);
  const lines = [];
  let line = "";
  ctx.font = "700 68px Arial";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > 555) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(41,20,75,.14)";
  ctx.shadowBlur = 12;
  lines.slice(0, 3).forEach((l, i) => fitText(ctx, l, 63, 286 + i * 72, 570, 68, 700, "#fff"));
  ctx.shadowColor = "transparent";
  ctx.font = "500 21px Arial";
  ctx.fillStyle = "rgba(255,255,255,.87)";
  ctx.fillText(index === 0 ? "A signature campaign" : scene.title, 67, 319 + Math.min(lines.length, 3) * 72);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.font = "600 15px Arial";
  ctx.fillText(`0${index + 1} / 0${campaign.scenes.length}`, 67, 665);
  ctx.restore();
}
