export function totalDuration(scenes) {
  return scenes.reduce((sum, scene) => sum + scene.duration, 0);
}

export function sceneAt(scenes, seconds) {
  let start = 0;
  for (let index = 0; index < scenes.length; index++) {
    if (seconds < start + scenes[index].duration || index === scenes.length - 1) {
      return { index, local: Math.max(0, seconds - start), start };
    }
    start += scenes[index].duration;
  }
  return { index: 0, local: 0, start: 0 };
}

export function sceneStart(scenes, index) {
  return totalDuration(scenes.slice(0, index));
}

export function formatTime(seconds) {
  const n = Math.max(0, Math.floor(seconds));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}
