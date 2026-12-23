const cache = new Map();

export function loadCampaignImage(campaign) {
  const url = campaign.source?.imageUrl;
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  if (!cache.has(url)) {
    cache.set(url, new Promise(resolve => {
      const image = new Image();
      const timer = setTimeout(() => resolve(null), 6000);
      image.crossOrigin = "anonymous";
      image.onload = () => { clearTimeout(timer); resolve(image); };
      image.onerror = () => { clearTimeout(timer); resolve(null); };
      image.src = url;
    }));
  }
  return cache.get(url);
}

export function loadCampaignImages(campaign) {
  if (campaign.photo) return Promise.all([loadCampaignImage({ source: { imageUrl: campaign.photo } })]);
  const urls = campaign.source?.images || [campaign.source?.imageUrl];
  return Promise.all(urls.filter(Boolean).map(imageUrl => loadCampaignImage({ source: { imageUrl } })));
}
