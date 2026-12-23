const cache = new Map();

export function loadCampaignImages(spot) {
  if (!spot.photo || typeof Image === "undefined") return Promise.resolve([]);
  if (!cache.has(spot.photo)) {
    cache.set(spot.photo, new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = spot.photo;
    }));
  }
  return cache.get(spot.photo).then(image => [image]);
}
