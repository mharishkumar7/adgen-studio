import { TEMPLATES } from "./templates.mjs";
import { sceneAt } from "./campaign.mjs";

function box(c, x, y, w, h, r, fill) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
}
function star(c, x, y, r, color) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2, s = i % 2 ? r * .26 : r;
    if (!i) c.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
    else c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
  }
  c.closePath(); c.fillStyle = color; c.fill();
}
function illustration(c, spot, index, bright, pale, mid) {
  c.save();
  if (index === 0) {
    c.translate(0, -35); c.rotate(-.24);
    box(c, -68, -6, 136, 119, 42, bright);
    for (let i = 0; i < 4; i++) box(c, -68 + i * 34, -98 - (i === 1 ? 18 : 0), 29, 112, 15, pale);
    c.save(); c.translate(-70, 23); c.rotate(-.55); box(c, -22, -53, 39, 90, 19, bright); c.restore();
    c.strokeStyle = pale; c.lineWidth = 5; c.lineCap = "round";
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(69, -63, 24 + i * 20, -.8, .3); c.stroke(); }
  } else if (index === 5) {
    box(c, -140, -100, 280, 185, 20, bright);
    c.strokeStyle = pale; c.lineWidth = 7; c.lineJoin = "round";
    c.beginPath(); c.moveTo(-130, -84); c.lineTo(0, 13); c.lineTo(130, -84); c.stroke();
    star(c, 112, -125, 30, pale);
  } else if (spot.mode === "personal") {
    c.fillStyle = bright; c.beginPath(); c.arc(0, -78, 66, 0, Math.PI * 2); c.fill();
    box(c, -108, 8, 216, 130, 65, pale);
  } else {
    c.fillStyle = bright; c.beginPath(); c.moveTo(0, -145); c.lineTo(135, -75); c.lineTo(0, 0); c.lineTo(-135, -75); c.closePath(); c.fill();
    c.fillStyle = mid; c.beginPath(); c.moveTo(-135, -75); c.lineTo(0, 0); c.lineTo(0, 145); c.lineTo(-135, 70); c.closePath(); c.fill();
    c.fillStyle = pale; c.beginPath(); c.moveTo(135, -75); c.lineTo(0, 0); c.lineTo(0, 145); c.lineTo(135, 70); c.closePath(); c.fill();
  }
  c.restore();
}
function words(c, text, x, y, width, size, color) {
  c.fillStyle = color; c.font = `800 ${size}px Arial, sans-serif`;
  const lines = []; let line = "";
  for (const word of String(text).split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (line && c.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  lines.slice(0, 4).forEach((s, i) => c.fillText(s, x, y + i * size * 1.08, width));
}

export function drawSpot(c, spot, time, width, height, photo) {
  const { index, local } = sceneAt(spot.scenes, time);
  const scene = spot.scenes[index];
  const [base, mid, bright, pale] = (TEMPLATES.find(t => t.id === spot.template) || TEMPLATES[0]).colors;
  const phase = local / scene.duration;
  const enter = 1 - Math.pow(1 - Math.min(1, local / .75), 3);
  c.save(); c.scale(width / 1280, height / 720);
  const bg = c.createLinearGradient(0, 0, 1280, 720);
  bg.addColorStop(0, base); bg.addColorStop(.55, index % 2 ? mid : base); bg.addColorStop(1, mid);
  c.fillStyle = bg; c.fillRect(0, 0, 1280, 720);
  const glow = c.createRadialGradient(920, 310, 0, 920, 310, 540);
  glow.addColorStop(0, bright + "99"); glow.addColorStop(1, bright + "00");
  c.fillStyle = glow; c.fillRect(0, 0, 1280, 720);
  // Moving rings, particles and diagonal bands form the template background.
  c.save(); c.translate(930, 340); c.rotate(-.4 + time * .035);
  for (let i = 0; i < 16; i++) {
    c.beginPath(); c.ellipse(0, 0, 140 + i * 24, 180 + i * 19, 0, 0, Math.PI * 2);
    c.strokeStyle = bright + (i % 3 ? "35" : "75"); c.lineWidth = i % 3 ? 1.5 : 3; c.stroke();
  }
  c.restore();
  for (let i = 0; i < 38; i++) {
    const x = (i * 173 + time * (8 + i % 5)) % 1320;
    const y = (i * 97 + Math.sin(time * .8 + i) * 22 + 720) % 720;
    c.fillStyle = pale + "77"; c.beginPath(); c.arc(x, y, 1 + i % 3, 0, Math.PI * 2); c.fill();
  }
  c.save();
  c.globalAlpha = .3 + .7 * enter;
  c.translate((1 - enter) * -45, 0);
  c.fillStyle = pale; c.font = "700 18px Arial"; c.letterSpacing = "3px";
  c.fillText(spot.mode === "personal" ? "PERSONAL SPOTLIGHT" : "PRODUCT SPOTLIGHT", 66, 76);
  c.letterSpacing = "0px";
  words(c, scene.caption, 62, 254, index === 3 ? 590 : 565, index === 3 ? 48 : 70, "#ffffff");
  box(c, 66, 609, 140, 5, 3, bright);
  c.font = "600 20px Arial"; c.fillStyle = pale; c.fillText(scene.title.toUpperCase(), 66, 650);
  c.restore();
  c.save(); c.translate(930, 355 + Math.sin(time * 2) * 9);
  c.rotate((1 - enter) * .12 + Math.sin(time * .7) * .035);
  const scale = .86 + .14 * enter + .025 * phase; c.scale(scale, scale);
  c.shadowColor = "#00000066"; c.shadowBlur = 38; c.shadowOffsetY = 16;
  const panel = c.createLinearGradient(-205, -225, 205, 225);
  panel.addColorStop(0, mid); panel.addColorStop(.5, base); panel.addColorStop(1, mid);
  box(c, -210, -230, 420, 460, 42, panel);
  c.shadowColor = "transparent";
  if (photo && index > 0 && index < 5) {
    c.save(); c.beginPath(); c.roundRect(-199, -219, 398, 438, 34); c.clip();
    const z = Math.max(398 / photo.width, 438 / photo.height);
    c.drawImage(photo, -photo.width * z / 2, -photo.height * z / 2, photo.width * z, photo.height * z); c.restore();
  } else {
    const halo = c.createRadialGradient(0, -35, 4, 0, -35, 170);
    halo.addColorStop(0, bright + "dd"); halo.addColorStop(1, bright + "00");
    c.fillStyle = halo; c.fillRect(-195, -210, 390, 410);
    if (index === 0 || index === 5) {
      illustration(c, spot, index, bright, pale, mid);
      star(c, 121, -130, 23, pale); star(c, -130, 55, 19, pale);
      c.textAlign = "center"; c.font = "800 31px Arial"; c.fillStyle = "#fff";
      c.fillText(index === 0 ? "HELLO" : "THANK YOU", 0, 150);
    } else {
      illustration(c, spot, index, bright, pale, mid);
      c.textAlign = "center"; c.fillStyle = "#fff"; c.font = "800 28px Arial";
      c.fillText(spot.name.toUpperCase().slice(0, 18), 0, 180, 340);
    }
  }
  c.restore();
  c.fillStyle = bright; c.fillRect(0, 711, 1280 * Math.min(1, (time / spot.scenes.reduce((a, s) => a + s.duration, 0))), 9);
  c.restore();
}
