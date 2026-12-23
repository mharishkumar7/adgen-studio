"use client";

import { useState, useEffect, useRef } from "react";

function hexToRgb(hex) {
  if (!hex) return "99,102,241";
  const h = hex.startsWith("#") ? hex : "#6366f1";
  const r = parseInt(h.slice(1, 3), 16);
  const g = parseInt(h.slice(3, 5), 16);
  const b = parseInt(h.slice(5, 7), 16);
  return `${isNaN(r) ? 99 : r},${isNaN(g) ? 102 : g},${isNaN(b) ? 241 : b}`;
}

function darken(hex, amount = 40) {
  if (!hex || !hex.startsWith("#")) return "#0a0a1a";
  const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - amount);
  const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - amount);
  const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function adjustColorLightness(hex, targetL = 0.75) {
  if (!hex || !hex.startsWith("#")) return "#6366f1";
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const parts = rgb.split(",");
  const r = parseInt(parts[0]);
  const g = parseInt(parts[1]);
  const b = parseInt(parts[2]);
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  if (brightness < 140) {
    // Blend 50% white to make it a bright vivid pastel
    const newR = Math.min(255, Math.round((r + 255) / 2));
    const newG = Math.min(255, Math.round((g + 255) / 2));
    const newB = Math.min(255, Math.round((b + 255) / 2));
    
    // Convert back to Hex for safety in all attributes
    const toHex = (c) => c.toString(16).padStart(2, "0");
    return `#${toHex(newR)}${toHex(newG)}${toHex(newB)}`;
  }
  return hex;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  // Status Polling & Stepper States (Step 23)
  const [pollingJobId, setPollingJobId] = useState(null);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [status, setStatus] = useState("");

  // Canvas Editor States (Step 25)
  const [showCanvas, setShowCanvas] = useState(false);
  const [editableScenes, setEditableScenes] = useState([]);
  const [saving, setSaving] = useState(false);
  const [isReRendering, setIsReRendering] = useState(false);
  const [frameCount, setFrameCount] = useState(6);

  // Interactive Ad Player States
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [musicVolume, setMusicVolume] = useState(0.2);

  const musicRef = useRef(null);
  const voiceRef = useRef(null);
  const lastSceneRef = useRef(-1);
  const timerRef = useRef(null);
  const voiceAudioInstancesRef = useRef([]);

  // Helper to find the active scene index for a given elapsed time
  const getActiveSceneIndexForTime = (time, sceneList) => {
    if (!sceneList || sceneList.length === 0) return 0;
    let accumulated = 0;
    for (let i = 0; i < sceneList.length; i++) {
      const duration = sceneList[i].duration || (30 / sceneList.length);
      accumulated += duration;
      if (time < accumulated) {
        return i;
      }
    }
    return sceneList.length - 1;
  };

  const scenes = editableScenes.length > 0 ? editableScenes : (result?.result?.brandJson?.adScript?.scenes || []);
  const activeSceneIndex = getActiveSceneIndexForTime(currentTime, scenes);

  // Preload voiceover tracks as soon as scenes array is resolved
  useEffect(() => {
    if (scenes && scenes.length > 0) {
      // Clean up previous preloads
      voiceAudioInstancesRef.current.forEach(audio => {
        if (audio) {
          audio.pause();
          audio.src = "";
        }
      });
      // Instantiate and download new clips
      voiceAudioInstancesRef.current = scenes.map(scene => {
        if (scene.voiceUrl) {
          const audio = new Audio(scene.voiceUrl);
          audio.preload = "auto";
          audio.load();
          return audio;
        }
        return null;
      });
    }
    return () => {
      voiceAudioInstancesRef.current.forEach(audio => {
        if (audio) {
          audio.pause();
          audio.src = "";
        }
      });
    };
  }, [scenes]);

  // Sync background music audio instance
  const selectedMusicTheme = scenes[0]?.music || "upbeat";
  const currentMusicUrl = `/music/${selectedMusicTheme}.mp3`;

  useEffect(() => {
    if (!result?.result?.brandJson) return;
    
    const targetUrl = currentMusicUrl;
    if (!musicRef.current) {
      musicRef.current = new Audio(targetUrl);
      musicRef.current.loop = true;
      musicRef.current.preload = "auto";
      musicRef.current.load();
    } else {
      // Parse relative URL to match browser resolved src
      const absoluteTarget = window.location.origin + targetUrl;
      if (musicRef.current.src !== absoluteTarget) {
        const wasPlaying = !musicRef.current.paused;
        musicRef.current.src = targetUrl;
        musicRef.current.preload = "auto";
        musicRef.current.load();
        if (wasPlaying && isPlaying) {
          musicRef.current.play().catch(() => {});
        }
      }
    }
    
    musicRef.current.volume = musicVolume;

    return () => {
      if (musicRef.current) {
        musicRef.current.pause();
        musicRef.current = null;
      }
    };
  }, [currentMusicUrl, result?.result?.brandJson]);

  // Adjust volume
  useEffect(() => {
    if (musicRef.current) {
      musicRef.current.volume = musicVolume;
    }
  }, [musicVolume]);

  // Play/pause controls sync
  useEffect(() => {
    if (!result) return;
    if (isPlaying) {
      if (musicRef.current) {
        musicRef.current.play().catch(e => console.log("Audio play error:", e));
      }
      
      const startTime = Date.now() - (currentTime * 1000);
      timerRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTime) / 1000;
        if (elapsed >= 30.0) {
          setCurrentTime(0);
          setIsPlaying(false);
          lastSceneRef.current = -1;
          if (voiceRef.current) voiceRef.current.pause();
          if (musicRef.current) musicRef.current.pause();
        } else {
          setCurrentTime(elapsed);
        }
      }, 100);
    } else {
      if (musicRef.current) {
        musicRef.current.pause();
      }
      if (voiceRef.current) {
        voiceRef.current.pause();
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying]);

  // Sync scene narration voiceover
  useEffect(() => {
    if (!scenes.length) return;

    if (isPlaying) {
      const preloadedAudio = voiceAudioInstancesRef.current[activeSceneIndex];
      if (preloadedAudio) {
        // Pause any previous voice audio that is not active
        if (voiceRef.current && voiceRef.current !== preloadedAudio) {
          voiceRef.current.pause();
        }
        
        voiceRef.current = preloadedAudio;
        
        // Calculate the exact elapsed time inside the active scene
        let accum = 0;
        for (let i = 0; i < activeSceneIndex; i++) {
          accum += scenes[i].duration || (30 / scenes.length);
        }
        const timeInScene = currentTime - accum;
        const safeTime = Math.max(0, timeInScene);
        
        // Use preloadedAudio's duration if loaded, else use fallback
        const duration = preloadedAudio.duration;
        const safeTargetTime = isNaN(duration) ? safeTime : Math.min(safeTime, duration);

        try {
          if (isNaN(duration) || safeTargetTime < duration) {
            // Adjust currentTime if it has drifted by >0.3s or is at 0
            if (Math.abs(preloadedAudio.currentTime - safeTargetTime) > 0.3) {
              preloadedAudio.currentTime = safeTargetTime;
            }
            if (preloadedAudio.paused) {
              preloadedAudio.play().catch(e => console.log("Voice play error:", e));
            }
          } else {
            preloadedAudio.pause();
          }
        } catch (err) {
          console.warn("Seeking voice audio failed:", err);
        }
      } else {
        if (voiceRef.current) voiceRef.current.pause();
        voiceRef.current = null;
      }
      lastSceneRef.current = activeSceneIndex;
    } else {
      if (voiceRef.current) {
        voiceRef.current.pause();
      }
    }
  }, [isPlaying, activeSceneIndex, scenes, currentTime]);

  const handleSeekChange = (newTime) => {
    setCurrentTime(newTime);
    lastSceneRef.current = -1;
    
    // Pause current audio immediately
    if (voiceRef.current) {
      voiceRef.current.pause();
    }

    if (isPlaying && scenes.length) {
      const idx = getActiveSceneIndexForTime(newTime, scenes);
      const preloadedAudio = voiceAudioInstancesRef.current[idx];
      if (preloadedAudio) {
        voiceRef.current = preloadedAudio;
        
        let accum = 0;
        for (let i = 0; i < idx; i++) {
          accum += scenes[i].duration || (30 / scenes.length);
        }
        const timeInScene = newTime - accum;
        const safeTime = Math.max(0, timeInScene);
        
        const duration = preloadedAudio.duration;
        const safeTargetTime = isNaN(duration) ? safeTime : Math.min(safeTime, duration);
        
        try {
          preloadedAudio.currentTime = safeTargetTime;
          if (isNaN(duration) || safeTargetTime < duration) {
            preloadedAudio.play().catch(e => console.log("Voice play error:", e));
          } else {
            preloadedAudio.pause();
          }
        } catch (err) {
          console.warn("Seeking voice audio failed:", err);
        }
      } else {
        voiceRef.current = null;
      }
      lastSceneRef.current = idx;
    }
  };

  // Poll Job Status in Background
  useEffect(() => {
    if (!pollingJobId) return;

    let isMounted = true;
    let consecutiveErrors = 0;

    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/job?id=${pollingJobId}`);
        const data = await response.json();

        if (!response.ok) {
          // Non-200 response: log and skip this poll cycle, don't crash
          consecutiveErrors++;
          console.warn(`Poll warning (${consecutiveErrors}): ${data.message}`);
          // Only surface error to user after 5 consecutive failures
          if (consecutiveErrors >= 5 && isMounted) {
            setError(data.message || "Lost connection to job pipeline.");
            setPollingJobId(null);
            setLoading(false);
          }
          return;
        }

        consecutiveErrors = 0; // reset on success

        if (isMounted) {
          setProgress(data.progress);
          setStage(data.stage);
          setStatus(data.status);

          if (data.status === "Completed") {
            setResult(data);
            setPollingJobId(null);
            setLoading(false);
            if (data.result?.brandJson?.adScript?.scenes) {
              setEditableScenes(JSON.parse(JSON.stringify(data.result.brandJson.adScript.scenes)));
            }
          } else if (data.status === "Failed") {
            setError(data.result?.error || "Video pipeline compilation failed.");
            setPollingJobId(null);
            setLoading(false);
          }
        }
      } catch (err) {
        // Network error: log and skip, don't crash
        consecutiveErrors++;
        console.warn(`Poll network error (${consecutiveErrors}):`, err.message);
        if (consecutiveErrors >= 5 && isMounted) {
          setError("Connection lost. Please refresh and try again.");
          setPollingJobId(null);
          setLoading(false);
        }
      }
    }, 1500);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [pollingJobId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setShowCanvas(false);
    setEditableScenes([]);
    setIsReRendering(false);

    let normalizedUrl = url.trim();
    if (!url) {
      setError("Please enter a website URL.");
      return;
    }

    try {
      if (!/^https?:\/\//i.test(normalizedUrl)) {
        normalizedUrl = "https://" + normalizedUrl;
      }
      new URL(normalizedUrl);
    } catch (err) {
      setError("Please enter a valid website URL.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url: normalizedUrl, frameCount }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to request video creation.");
      }

      // Check for Cache Hit (200 status completes immediately)
      if (response.status === 200) {
        setResult(data);
        setLoading(false);
        if (data.result?.brandJson?.adScript?.scenes) {
          setEditableScenes(JSON.parse(JSON.stringify(data.result.brandJson.adScript.scenes)));
        }
      } else {
        // Cache Miss (202 status triggers polling stepper)
        setPollingJobId(data.jobId);
        setProgress(data.progress);
        setStage(data.stage);
        setStatus(data.status);
      }
    } catch (err) {
      setError(err.message || "An error occurred starting compilation.");
      setLoading(false);
    }
  };

  const handleReRender = async (e) => {
    e.preventDefault();
    if (!result?.jobId || !editableScenes.length) return;

    setSaving(true);
    setError(null);
    setIsReRendering(true);

    try {
      const updatedBrandJson = {
        ...result.result.brandJson,
        adScript: {
          ...result.result.brandJson.adScript,
          scenes: editableScenes
        }
      };

      const response = await fetch("/api/re-render", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          jobId: result.jobId,
          brandJson: updatedBrandJson
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to submit tweaks for re-render.");
      }

      // Trigger polling loop for re-rendering status stepper (non-blocking)
      setPollingJobId(data.jobId);
      setProgress(data.progress);
      setStage(data.stage);
      setStatus(data.status);
    } catch (err) {
      setError(err.message || "Re-rendering request failed.");
      setSaving(false);
    } finally {
      setSaving(false);
    }
  };

  const cleanCompanyName = (brandJson) => {
    const urlString = brandJson.url || brandJson.metadata?.canonicalUrl || brandJson.metadata?.url || "";
    if (!urlString) {
      const rawName = brandJson.brand?.name || "ADFLOW";
      return rawName.split(/[.:\s]/)[0].toUpperCase();
    }
    try {
      const url = new URL(urlString.startsWith("http") ? urlString : "https://" + urlString);
      let hostname = url.hostname.toLowerCase().split(":")[0];
      const parts = hostname.split(".");
      if (parts.length <= 1) return hostname.toUpperCase();

      const ignoredSubdomains = new Set([
        "www", "web", "m", "mobile", "en", "us", "uk", "fr", "de", "mail", "app", "play", "shop", "blog", "dev", "api", "admin", "login"
      ]);

      let domainIndex = 0;
      while (domainIndex < parts.length - 1 && ignoredSubdomains.has(parts[domainIndex])) {
        domainIndex++;
      }

      return parts[domainIndex].toUpperCase();
    } catch (e) {
      const rawName = brandJson.brand?.name || "ADFLOW";
      return rawName.split(/[.:\s]/)[0].toUpperCase();
    }
  };

  const ICONS = {
    welcome: (color1, color2) => (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="55" height="55" fill="none" stroke="url(#miniIconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "floatIcon 3s ease-in-out infinite alternate" }}>
        <defs>
          <linearGradient id="miniIconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color1} />
            <stop offset="100%" stopColor={color2} />
          </linearGradient>
        </defs>
        <polygon points="12 2 2 22 12 17 22 22 12 2" />
      </svg>
    ),
    product: (color1, color2) => (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="55" height="55" fill="none" stroke="url(#miniIconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "pulseIcon 2s ease-in-out infinite alternate" }}>
        <defs>
          <linearGradient id="miniIconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color1} />
            <stop offset="100%" stopColor={color2} />
          </linearGradient>
        </defs>
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
    tech: (color1, color2) => (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="55" height="55" fill="none" stroke="url(#miniIconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "spinIcon 8s linear infinite" }}>
        <defs>
          <linearGradient id="miniIconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color1} />
            <stop offset="100%" stopColor={color2} />
          </linearGradient>
        </defs>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
    testimonial: (color1, color2) => (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="55" height="55" fill="none" stroke="url(#miniIconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "pulseIcon 2s ease-in-out infinite alternate" }}>
        <defs>
          <linearGradient id="miniIconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color1} />
            <stop offset="100%" stopColor={color2} />
          </linearGradient>
        </defs>
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    ),
    default: (color1, color2) => (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="55" height="55" fill="none" stroke="url(#miniIconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "floatIcon 3.5s ease-in-out infinite alternate" }}>
        <defs>
          <linearGradient id="miniIconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color1} />
            <stop offset="100%" stopColor={color2} />
          </linearGradient>
        </defs>
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
      </svg>
    )
  };

  const getSlideIcon = (captionText, voiceText, isLastScene, primaryColor, accentColor) => {
    if (isLastScene) return ICONS.default(primaryColor, accentColor);
    const fullText = ((captionText || "") + " " + (voiceText || "")).toLowerCase();
    
    if (fullText.includes("welcome") || fullText.includes("discover") || fullText.includes("start") || fullText.includes("hello")) {
      return ICONS.welcome(primaryColor, accentColor);
    }
    if (fullText.includes("product") || fullText.includes("shop") || fullText.includes("buy") || fullText.includes("price") || fullText.includes("delivery") || fullText.includes("grocery") || fullText.includes("store")) {
      return ICONS.product(primaryColor, accentColor);
    }
    if (fullText.includes("tech") || fullText.includes("platform") || fullText.includes("system") || fullText.includes("feature") || fullText.includes("app") || fullText.includes("code") || fullText.includes("site") || fullText.includes("innovat")) {
      return ICONS.tech(primaryColor, accentColor);
    }
    if (fullText.includes("love") || fullText.includes("customer") || fullText.includes("testimonial") || fullText.includes("client") || fullText.includes("happy") || fullText.includes("trust")) {
      return ICONS.testimonial(primaryColor, accentColor);
    }
    return ICONS.default(primaryColor, accentColor);
  };

  const renderCinematicViewport = () => {
    if (!result?.result?.brandJson) {
      return (
        <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
          No ad data loaded. Enter a URL to generate.
        </div>
      );
    }
    const brandJson = result.result.brandJson;
    const activeScene = scenes[activeSceneIndex];
    if (!activeScene) {
      return (
        <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
          Preparing active scene...
        </div>
      );
    }

    const primary   = brandJson.colors?.primary    || "#6366f1";
    const secondary = brandJson.colors?.secondary  || "#4f46e5";
    const accent    = brandJson.colors?.accent     || "#ec4899";

    const brightPrimary = adjustColorLightness(primary);
    const brightAccent  = adjustColorLightness(accent);

    // Dark background: always use dark brand color so text is readable
    const darkBg   = darken(primary, 60);
    const darkBg2  = darken(secondary, 50);

    // All scraped images (up to 6 shown in a collage) — images are {url,alt} objects
    const allImages = (brandJson.images || [])
      .map(img => (typeof img === "string" ? img : img?.url))
      .filter(url => url && url.startsWith("http") && !url.includes("data:") && !url.endsWith(".svg"))
      .slice(0, 6);

    const isLastScene = activeSceneIndex === scenes.length - 1;

    // Map animation name to CSS keyframe animation
    const animMap = {
      'fade-in':    'fadeIn 0.8s cubic-bezier(0.16,1,0.3,1) both',
      'zoom-in':    'zoomIn 0.8s cubic-bezier(0.16,1,0.3,1) both',
      'slide-left': 'slideLeft 0.8s cubic-bezier(0.16,1,0.3,1) both',
      'slide-right':'slideRight 0.8s cubic-bezier(0.16,1,0.3,1) both',
      'slide-up':   'slideUp 0.8s cubic-bezier(0.16,1,0.3,1) both',
    };
    const anim = animMap[activeScene.animation] || animMap['fade-in'];

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          overflow: "hidden",
          background: `linear-gradient(135deg, ${darkBg} 0%, ${darkBg2} 50%, ${darken(accent, 70)} 100%)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Immersive Floating Ambient Orbs */}
        <div style={{
          position: "absolute",
          top: "-15%", left: "-15%",
          width: "250px", height: "250px",
          borderRadius: "50%",
          background: `radial-gradient(circle, rgba(${hexToRgb(brightPrimary)},0.22) 0%, transparent 75%)`,
          filter: "blur(40px)",
          animation: "floatOrb1 15s ease-in-out infinite alternate",
          pointerEvents: "none",
          zIndex: 1,
        }} />
        <div style={{
          position: "absolute",
          bottom: "-15%", right: "-15%",
          width: "280px", height: "280px",
          borderRadius: "50%",
          background: `radial-gradient(circle, rgba(${hexToRgb(brightAccent)},0.18) 0%, transparent 75%)`,
          filter: "blur(40px)",
          animation: "floatOrb2 18s ease-in-out infinite alternate",
          pointerEvents: "none",
          zIndex: 1,
        }} />

        {/* Animated radial glow behind text */}
        <div style={{
          position: "absolute",
          top: "50%", left: "50%",
          transform: "translate(-50%, -50%)",
          width: "100%", height: "100%",
          background: `radial-gradient(ellipse, rgba(${hexToRgb(brightPrimary)},0.15) 0%, transparent 70%)`,
          pointerEvents: "none",
        }} />

        {/* Top decorative line with brand color */}
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0,
          height: "3px",
          background: `linear-gradient(90deg, ${primary}, ${accent}, ${primary})`,
          backgroundSize: "200% 100%",
          animation: "shimmer 2s linear infinite",
        }} />

        {/* Scene number indicator dots */}
        <div style={{
          position: "absolute", top: "15px", right: "20px",
          display: "flex", gap: "4px", alignItems: "center",
        }}>
          {scenes.map((_, i) => (
            <div key={i} style={{
              width: i === activeSceneIndex ? "16px" : "6px",
              height: "6px",
              borderRadius: i === activeSceneIndex ? "3px" : "50%",
              background: i === activeSceneIndex ? brightPrimary : `rgba(${hexToRgb(brightPrimary)},0.35)`,
              transition: "all 0.4s ease",
            }} />
          ))}
        </div>

        {/* Brand name top-left - Solid, attractive, immersive brand name in primary theme color */}
        <div style={{
          position: "absolute", top: "18px", left: "20px",
          fontSize: "0.95rem",
          fontWeight: 900,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: brightPrimary,
          textShadow: "0 2px 8px rgba(0,0,0,0.65)",
          fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
        }}>
          {cleanCompanyName(brandJson)}
        </div>

        {/* ── MAIN CONTENT AREA ── */}
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          padding: "0 30px",
          zIndex: 2,
          width: "100%",
        }}>

          {/* IMAGE/COLLAGE LAYOUT */}
          {/* 1. Collage for the final payoff scene */}
          {isLastScene && allImages.length > 0 && (
            <div style={{
              display: "flex",
              gap: "6px",
              justifyContent: "center",
              alignItems: "center",
              width: "100%",
              overflow: "hidden"
            }}>
              {allImages.map((img, idx) => (
                <div key={idx} style={{
                  width: allImages.length === 1 ? "180px" : allImages.length <= 3 ? "100px" : "70px",
                  height: allImages.length === 1 ? "100px" : "60px",
                  borderRadius: "6px",
                  overflow: "hidden",
                  border: `1.5px solid rgba(${hexToRgb(brightPrimary)},0.4)`,
                  boxShadow: `0 2px 10px rgba(0,0,0,0.3)`,
                  flexShrink: 0,
                }}>
                  <img
                    src={img}
                    alt=""
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                    onError={(e) => { e.target.parentElement.style.display = "none"; }}
                  />
                </div>
              ))}
            </div>
          )}

          {/* 2. Single image for non-last scenes, ONLY if explicitly set (custom) */}
          {!isLastScene && activeScene.image && (
            <div style={{
              width: "180px",
              height: "100px",
              borderRadius: "6px",
              overflow: "hidden",
              border: `1.5px solid rgba(${hexToRgb(brightPrimary)},0.4)`,
              boxShadow: `0 2px 10px rgba(0,0,0,0.3)`,
              flexShrink: 0,
            }}>
              <img
                src={activeScene.image}
                alt=""
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                  animation: "kenBurns 10s ease-in-out infinite alternate",
                }}
                onError={(e) => { e.target.parentElement.style.display = "none"; }}
              />
            </div>
          )}

        {/* Dynamic Graphics Icon with Glassy Circle Background */}
        {!isLastScene && !activeScene.image && (
          <div style={{
            width: "90px",
            height: "90px",
            borderRadius: "50%",
            background: "rgba(255, 255, 255, 0.02)",
            border: `1px solid rgba(${hexToRgb(brightPrimary)}, 0.25)`,
            boxShadow: `0 6px 24px rgba(0,0,0,0.35)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            animation: anim.replace("both", "0.15s both"),
            backdropFilter: "blur(4px)",
            marginBottom: "6px",
            flexShrink: 0,
          }}>
            {getSlideIcon(activeScene.caption, activeScene.voice, isLastScene, brightPrimary, brightAccent)}
          </div>
        )}

        {/* Glassmorphic Text Card Container */}
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          padding: "16px 28px",
          background: "rgba(255, 255, 255, 0.02)",
          backdropFilter: "blur(12px)",
          borderRadius: "16px",
          border: "1px solid rgba(255, 255, 255, 0.06)",
          boxShadow: "0 15px 35px rgba(0,0,0,0.3)",
          animation: anim.replace("both", "0.2s both"),
          gap: "8px",
          marginTop: "6px",
        }}>
          {/* Caption text container */}
          <div 
            key={`${activeSceneIndex}-${activeScene.caption}-${activeScene.animation}-${isPlaying}`}
            style={{
              textAlign: "center",
              maxWidth: "100%",
            }}
          >
            <div style={{
              fontSize: (isLastScene && allImages.length > 0) || (!isLastScene && activeScene.image) ? "1.15rem" : "1.45rem",
              fontWeight: 800,
              color: "#ffffff",
              lineHeight: 1.3,
              letterSpacing: "-0.01em",
              textShadow: `0 2px 10px rgba(0,0,0,0.5)`,
              marginBottom: "6px",
            }}>
              {activeScene.caption}
            </div>

            {/* Underline */}
            <div style={{
              width: "40px", height: "3px",
              background: `linear-gradient(90deg, ${brightPrimary}, ${brightAccent})`,
              borderRadius: "1.5px",
              margin: "0 auto",
            }} />
          </div>

          {/* Voice text */}
          {activeScene.voice && (
            <div style={{
              fontSize: "0.75rem",
              color: `rgba(255,255,255,0.75)`,
              maxWidth: "90%",
              textAlign: "center",
              lineHeight: 1.4,
            }}>
              {activeScene.voice}
            </div>
          )}
        </div>

          {/* Contact details on the last frame */}
          {isLastScene && (brandJson.contact?.email || brandJson.contact?.phone) && (
            <div style={{
              display: "flex",
              gap: "12px",
              fontSize: "0.72rem",
              color: "rgba(255, 255, 255, 0.95)",
              fontWeight: 600,
              background: "rgba(0,0,0,0.45)",
              padding: "4px 12px",
              borderRadius: "15px",
              border: `1px solid rgba(${hexToRgb(brightPrimary)}, 0.3)`,
              boxShadow: `0 3px 10px rgba(0,0,0,0.3)`,
              marginTop: "4px"
            }}>
              {brandJson.contact.email && (
                <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  ✉ {brandJson.contact.email}
                </span>
              )}
              {brandJson.contact.phone && (
                <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  📞 {brandJson.contact.phone}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── BOTTOM BAR ── */}
        <div style={{
          position: "absolute",
          bottom: 0, left: 0, right: 0,
          padding: "10px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "rgba(0,0,0,0.5)",
          backdropFilter: "blur(6px)",
          borderTop: `1px solid rgba(${hexToRgb(brightPrimary)},0.3)`,
        }}>
          <div style={{
            fontSize: "0.7rem",
            color: `rgba(255,255,255,0.6)`,
            letterSpacing: "0.05em",
            maxWidth: "60%",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}>
            {brandJson.brand?.tagline || ""}
          </div>

          {isLastScene && (
            <div style={{
              padding: "4px 10px",
              background: `linear-gradient(135deg, ${brightPrimary}, ${brightAccent})`,
              borderRadius: "10px",
              fontSize: "0.65rem",
              fontWeight: 700,
              color: "#fff",
              textTransform: "uppercase",
            }}>
              {(brandJson.cta?.[0]) || "Learn More →"}
            </div>
          )}

          <div style={{
            fontSize: "0.65rem",
            color: `rgba(255,255,255,0.4)`,
          }}>
            {activeSceneIndex + 1} / {scenes.length}
          </div>
        </div>

        <style dangerouslySetInnerHTML={{ __html: `
          @keyframes fadeIn {
            0%   { opacity: 0; }
            100% { opacity: 1; }
          }
          @keyframes zoomIn {
            0%   { opacity: 0; transform: scale(0.85); }
            100% { opacity: 1; transform: scale(1); }
          }
          @keyframes slideLeft {
            0%   { opacity: 0; transform: translateX(-40px); }
            100% { opacity: 1; transform: translateX(0); }
          }
          @keyframes slideRight {
            0%   { opacity: 0; transform: translateX(40px); }
            100% { opacity: 1; transform: translateX(0); }
          }
          @keyframes slideUp {
            0%   { opacity: 0; transform: translateY(30px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          @keyframes shimmer {
            0%   { background-position:200% 0; }
            100% { background-position:-200% 0; }
          }
          @keyframes pulseDot {
            0%   { opacity: 0.4; box-shadow: 0 0 0 0 rgba(${hexToRgb(accent)},0.4); }
            100% { opacity: 1;   box-shadow: 0 0 0 6px rgba(${hexToRgb(accent)},0); }
          }
          @keyframes floatIcon {
            0% { transform: translateY(0); }
            100% { transform: translateY(-8px); }
          }
          @keyframes pulseIcon {
            0% { transform: scale(1); }
            100% { transform: scale(1.08); }
          }
          @keyframes spinIcon {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          @keyframes floatOrb1 {
            0%   { transform: translate(0, 0) scale(1); }
            50%  { transform: translate(40px, 30px) scale(1.1); }
            100% { transform: translate(-20px, 50px) scale(0.95); }
          }
          @keyframes floatOrb2 {
            0%   { transform: translate(0, 0) scale(1); }
            50%  { transform: translate(-50px, -30px) scale(0.9); }
            100% { transform: translate(30px, -60px) scale(1.05); }
          }
          @keyframes kenBurns {
            0%   { transform: scale(1) translate(0, 0); }
            100% { transform: scale(1.1) translate(-1%, -0.5%); }
          }
        `}} />
      </div>
    );
  };

  return (
    <>
      <main>
        <h1>AdFlow AI</h1>
        <p className="subtitle">
          Transform any product, brand, or landing page URL into a ready-to-publish 30-second video commercial automatically.
        </p>

        <div className="glass-card">
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 200px', gap: '1rem', marginBottom: '1.2rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="url-input" className="form-label">
                  Paste Website URL
                </label>
                <div className="input-wrapper">
                  <input
                    id="url-input"
                    type="text"
                    className="url-input"
                    placeholder="https://nike.com"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={loading}
                    required
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="frames-select" className="form-label">
                  Frame Count (5-8)
                </label>
                <select
                  id="frames-select"
                  value={frameCount}
                  onChange={(e) => setFrameCount(Number(e.target.value))}
                  disabled={loading}
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 0.8rem',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 'var(--radius-sm)',
                    color: '#fff',
                    fontSize: '0.85rem',
                    outline: 'none',
                    transition: 'border-color 0.25s ease'
                  }}
                >
                  <option value="5" style={{ background: '#0d0f1f' }}>5 Frames</option>
                  <option value="6" style={{ background: '#0d0f1f' }}>6 Frames (Default)</option>
                  <option value="7" style={{ background: '#0d0f1f' }}>7 Frames</option>
                  <option value="8" style={{ background: '#0d0f1f' }}>8 Frames</option>
                </select>
              </div>
            </div>

            <button
              id="submit-btn"
              type="submit"
              className="btn-primary"
              disabled={loading}
            >
              {loading && !pollingJobId ? (
                <>
                  <span className="spinner"></span>
                  Processing URL...
                </>
              ) : (
                "Generate Ad"
              )}
            </button>
          </form>

          {/* Error Panel */}
          {error && (
            <div id="error-alert" className="alert alert-error">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="20" height="20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a1 1 0 110 2 1 1 0 010-2zm0 4a1 1 0 00-1 1v4a1 1 0 002 0v-4a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Step 23: Interactive Progress Stepper Checklist */}
          {pollingJobId && !isReRendering && (
            <div style={{
              marginTop: '1.5rem',
              padding: '1.5rem',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.95rem', color: '#fff' }}>Pipeline: {status}</strong>
                <span style={{ fontSize: '0.85rem', color: 'var(--cyan)', fontWeight: 600 }}>{progress}%</span>
              </div>
              
              <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', background: 'linear-gradient(90deg, var(--primary), var(--cyan))', transition: 'width 0.4s ease' }}></div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '0.5rem' }}>
                {[
                  { label: "Validating URL & Check Reachability", target: 10 },
                  { label: "Website Browser Rendering", target: 20 },
                  { label: "Scraping Brand Info & Metadata", target: 40 },
                  { label: "AI Copywriting & Scene Planning", target: 60 },
                  { label: "Voice synthesis & Music mapping", target: 80 },
                  { label: "Video Render Compilation", target: 90 },
                  { label: "Completed", target: 100 }
                ].map((step, idx) => {
                  const isDone = progress > step.target || (progress === 100 && step.target === 100);
                  const isActive = progress === step.target && progress !== 100;
                  
                  return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem' }}>
                      {isDone ? (
                        <span style={{ color: '#4ade80', fontSize: '1rem', fontWeight: 'bold' }}>✓</span>
                      ) : isActive ? (
                        <span className="spinner" style={{ width: '12px', height: '12px', borderWidth: '2px', borderTopColor: 'var(--cyan)', display: 'inline-block' }}></span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>○</span>
                      )}
                      <span style={{ color: isDone ? '#fff' : isActive ? 'var(--cyan)' : 'var(--text-secondary)', fontWeight: isActive ? 600 : 400 }}>
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Success Dashboard Rendering */}
          {result && (
            <div id="success-alert" className="alert alert-success" style={{ flexDirection: 'column', gap: '1.5rem', width: '100%', alignItems: 'stretch' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="24" height="24" style={{ flexShrink: 0, marginTop: '2px' }}>
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                <div>
                  <strong style={{ display: 'block', fontSize: '1.1rem', marginBottom: '0.25rem' }}>Commercial Ad Generated!</strong>
                  <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.9, lineHeight: '1.4' }}>
                    <strong>Job ID:</strong> {result.jobId}<br />
                    <strong>Stage:</strong> {result.stage} (Progress: {result.progress}%)
                  </p>
                </div>
              </div>

              {/* Step 24: Generated Video Advertisement Player */}
              {scenes.length > 0 && (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                  alignItems: 'center',
                  padding: '1.5rem',
                  background: 'rgba(0, 0, 0, 0.3)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: 'var(--radius-lg)',
                  width: '100%'
                }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#fff', textAlign: 'center', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="20" height="20" style={{ color: 'var(--cyan)' }}>
                      <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z" />
                    </svg>
                    Interactive Slideshow Ad Player
                  </h3>
                  
                  {/* Cinematic Video Viewport */}
                  <div style={{
                    width: '100%',
                    height: '340px',
                    position: 'relative',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
                    border: `1px solid ${result.result?.brandJson?.colors?.primary || 'transparent'}`
                  }}>
                    {renderCinematicViewport()}
                  </div>

                  {/* Player Control Bar (Seek, Play, Volume) */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '90px 1fr 150px',
                    alignItems: 'center',
                    gap: '1rem',
                    width: '100%',
                    padding: '0.5rem 1rem',
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid rgba(255,255,255,0.05)'
                  }}>
                    {/* Play/Pause Button */}
                    <button 
                      onClick={() => setIsPlaying(!isPlaying)} 
                      style={{
                        padding: '0.4rem 0.75rem',
                        background: result.result?.brandJson?.colors?.primary || 'var(--cyan)',
                        color: '#000',
                        fontWeight: 'bold',
                        border: 'none',
                        borderRadius: '4px',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        width: '100%'
                      }}
                    >
                      {isPlaying ? "Pause" : "Play Ad"}
                    </button>

                    {/* Seek Bar Slider */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <input 
                        type="range"
                        min="0"
                        max="30"
                        step="0.1"
                        value={currentTime}
                        onChange={(e) => handleSeekChange(parseFloat(e.target.value))}
                        style={{
                          width: '100%',
                          height: '4px',
                          background: 'rgba(255,255,255,0.1)',
                          borderRadius: '2px',
                          outline: 'none',
                          cursor: 'pointer',
                          accentColor: result.result?.brandJson?.colors?.primary || 'var(--cyan)'
                        }}
                      />
                      <span style={{ fontSize: '0.75rem', color: '#fff', fontFamily: 'monospace', width: '50px', textAlign: 'right' }}>
                        {currentTime.toFixed(1)}s
                      </span>
                    </div>

                    {/* Music Volume Control */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Music:</span>
                      <input 
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={musicVolume}
                        onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                        style={{
                          width: '100%',
                          height: '4px',
                          background: 'rgba(255,255,255,0.1)',
                          borderRadius: '2px',
                          outline: 'none',
                          cursor: 'pointer',
                          accentColor: result.result?.brandJson?.colors?.primary || 'var(--cyan)'
                        }}
                      />
                    </div>
                  </div>

                  {/* Real-time Video File Download Button (WebM compiled ad) */}
                  <div style={{ display: 'flex', gap: '1rem', width: '100%', justifyContent: 'center', marginTop: '0.5rem' }}>
                    {pollingJobId && isReRendering ? (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.6rem 1.25rem',
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: '4px',
                        fontSize: '0.85rem',
                        color: 'var(--cyan)'
                      }}>
                        <span className="spinner" style={{ width: '12px', height: '12px', borderWidth: '2px', borderTopColor: 'var(--cyan)', display: 'inline-block' }}></span>
                        <span>Compiling WebM video in background... ({progress}%)</span>
                      </div>
                    ) : (
                      <a 
                        href={result.result.brandJson.videoUrl} 
                        download={`${result.result.brandJson.brand.name.toLowerCase().replace(/\s+/g, '_')}_ad.webm`}
                        className="btn-primary"
                        style={{ 
                          padding: '0.6rem 1.5rem', 
                          fontSize: '0.9rem', 
                          width: 'auto',
                          textDecoration: 'none',
                          background: result.result?.brandJson?.colors?.primary || 'var(--primary)',
                          color: '#000',
                          fontWeight: 'bold',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem'
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
                          <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                        Download Ad Video
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Step 25: Canvas Editor Panel Toggle */}
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <button 
                  onClick={() => setShowCanvas(!showCanvas)} 
                  className="btn-primary" 
                  style={{ width: 'auto', background: 'rgba(99, 102, 241, 0.1)', border: '1px solid var(--primary)', color: '#fff', fontSize: '0.85rem', padding: '0.5rem 1.25rem' }}
                >
                  {showCanvas ? "Close Canvas Editor" : "Edit Script on Canvas"}
                </button>
              </div>

              {/* Step 25: Canvas Editor Drawer container */}
              {showCanvas && editableScenes.length > 0 && (
                <div style={{
                  padding: '1.5rem',
                  background: 'rgba(255,255,255,0.01)',
                  border: '1px solid rgba(255,255,255,0.05)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.25rem'
                }}>
                  <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#fff' }}>Ad Canvas Settings</h4>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Tweak captions, narration texts, slide transitions and music loops, then click Render Again.
                    </p>
                  </div>

                  <form onSubmit={handleReRender} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    {editableScenes.map((scene, idx) => {
                      const primary = result?.result?.brandJson?.colors?.primary || '#6366f1';
                      const accent  = result?.result?.brandJson?.colors?.accent  || '#ec4899';

                      // Map animation name to inline CSS animation
                      const animMap = {
                        'fade-in':    'edFadeIn 0.7s ease both',
                        'zoom-in':    'edZoomIn 0.7s cubic-bezier(0.16,1,0.3,1) both',
                        'slide-left': 'edSlideLeft 0.6s cubic-bezier(0.16,1,0.3,1) both',
                        'slide-right':'edSlideRight 0.6s cubic-bezier(0.16,1,0.3,1) both',
                        'slide-up':   'edSlideUp 0.6s cubic-bezier(0.16,1,0.3,1) both',
                      };
                      const anim = animMap[scene.animation] || animMap['fade-in'];

                      return (
                        <div key={idx} style={{
                          padding: '1rem',
                          background: 'rgba(0,0,0,0.2)',
                          border: '1px solid rgba(255,255,255,0.06)',
                          borderRadius: 'var(--radius-sm)',
                          display: 'flex',
                          gap: '1.25rem',
                        }}>
                          {/* Left: Live animated preview box */}
                          <div style={{
                            flexShrink: 0,
                            width: '220px',
                            height: '130px',
                            borderRadius: '8px',
                            overflow: 'hidden',
                            position: 'relative',
                            background: `linear-gradient(135deg, #0d0d1f 0%, #12122a 100%)`,
                            border: `1px solid rgba(99,102,241,0.25)`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            {/* Mini brand color top bar */}
                            <div style={{
                              position: 'absolute', top: 0, left: 0, right: 0, height: '2px',
                              background: `linear-gradient(90deg, ${primary}, ${accent})`,
                            }} />
                            {/* Scene image thumbnail if available */}
                            {scene.image && (
                              <img src={scene.image} alt=""
                                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.2 }}
                                onError={(e) => { e.target.style.display = 'none'; }}
                              />
                            )}
                            {/* Animated caption text */}
                            <div
                              key={`${idx}-${scene.animation}-${scene.caption}`}
                              style={{
                                animation: anim,
                                textAlign: 'center',
                                padding: '0 12px',
                                zIndex: 1,
                              }}>
                              <div style={{ fontSize: '0.65rem', color: primary, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Scene {scene.sceneNumber}
                              </div>
                              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>
                                {scene.caption || '(empty caption)'}
                              </div>
                              <div style={{ marginTop: '6px', width: '30px', height: '2px', background: `linear-gradient(90deg, ${primary}, ${accent})`, borderRadius: '1px', margin: '6px auto 0' }} />
                            </div>
                            {/* Animation label badge */}
                            <div style={{
                              position: 'absolute', bottom: '6px', right: '6px',
                              fontSize: '0.55rem', padding: '2px 6px',
                              background: `rgba(99,102,241,0.25)`,
                              border: `1px solid rgba(99,102,241,0.4)`,
                              borderRadius: '4px', color: '#a5b4fc',
                              fontWeight: 600, letterSpacing: '0.05em',
                            }}>
                              {scene.animation || 'fade-in'}
                            </div>
                          </div>

                          {/* Right: Edit controls */}
                          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--cyan)' }}>
                              Scene {scene.sceneNumber} — Edit
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                              <div className="form-group" style={{ margin: 0 }}>
                                <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.2rem', display: 'block' }}>Caption Text</label>
                                <input
                                  type="text"
                                  value={scene.caption}
                                  onChange={(e) => {
                                    const newScenes = [...editableScenes];
                                    newScenes[idx].caption = e.target.value;
                                    setEditableScenes(newScenes);
                                  }}
                                  style={{ width: '100%', padding: '0.4rem 0.5rem', background: '#0a0d1a', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '4px', color: '#fff', fontSize: '0.78rem' }}
                                />
                              </div>

                              <div className="form-group" style={{ margin: 0 }}>
                                <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.2rem', display: 'block' }}>Text Animation</label>
                                <select
                                  value={scene.animation}
                                  onChange={(e) => {
                                    const newScenes = [...editableScenes];
                                    newScenes[idx].animation = e.target.value;
                                    setEditableScenes(newScenes);
                                  }}
                                  style={{ width: '100%', padding: '0.4rem 0.5rem', background: '#0a0d1a', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '4px', color: '#fff', fontSize: '0.78rem' }}
                                >
                                  <option value="fade-in">Fade In</option>
                                  <option value="zoom-in">Zoom In</option>
                                  <option value="slide-left">Slide from Left</option>
                                  <option value="slide-right">Slide from Right</option>
                                  <option value="slide-up">Slide Up</option>
                                </select>
                              </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                              <div className="form-group" style={{ margin: 0 }}>
                                <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.2rem', display: 'block' }}>Voiceover Narration</label>
                                <textarea
                                  value={scene.voice}
                                  onChange={(e) => {
                                    const newScenes = [...editableScenes];
                                    newScenes[idx].voice = e.target.value;
                                    setEditableScenes(newScenes);
                                  }}
                                  rows={1}
                                  style={{ width: '100%', padding: '0.4rem 0.5rem', background: '#0a0d1a', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '4px', color: '#fff', fontSize: '0.78rem', resize: 'none', fontFamily: 'inherit' }}
                                />
                              </div>

                              <div className="form-group" style={{ margin: 0 }}>
                                <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.2rem', display: 'block' }}>Custom Image URL (optional)</label>
                                <input
                                  type="text"
                                  placeholder="Leave empty for gradient background"
                                  value={scene.image || ""}
                                  onChange={(e) => {
                                    const newScenes = [...editableScenes];
                                    newScenes[idx].image = e.target.value;
                                    setEditableScenes(newScenes);
                                  }}
                                  style={{ width: '100%', padding: '0.4rem 0.5rem', background: '#0a0d1a', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '4px', color: '#fff', fontSize: '0.78rem' }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* CSS Keyframes for editor preview animations */}
                    <style dangerouslySetInnerHTML={{ __html: `
                      @keyframes edFadeIn    { 0%{opacity:0} 100%{opacity:1} }
                      @keyframes edZoomIn    { 0%{opacity:0;transform:scale(0.75)} 100%{opacity:1;transform:scale(1)} }
                      @keyframes edSlideLeft { 0%{opacity:0;transform:translateX(-30px)} 100%{opacity:1;transform:translateX(0)} }
                      @keyframes edSlideRight{ 0%{opacity:0;transform:translateX(30px)}  100%{opacity:1;transform:translateX(0)} }
                      @keyframes edSlideUp   { 0%{opacity:0;transform:translateY(20px)}  100%{opacity:1;transform:translateY(0)} }
                    `}} />

                    <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '1rem', alignItems: 'center' }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem', display: 'block' }}>Global Ad Music track</label>
                        <select 
                          value={editableScenes[0]?.music || "upbeat"} 
                          onChange={(e) => {
                            const newScenes = [...editableScenes];
                            newScenes.forEach(s => s.music = e.target.value);
                            setEditableScenes(newScenes);
                          }}
                          style={{ width: '100%', padding: '0.5rem', background: '#0a0d1a', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '4px', color: '#fff', fontSize: '0.8rem' }}
                        >
                          <option value="upbeat">Upbeat Loop</option>
                          <option value="corporate">Corporate Pitch</option>
                          <option value="vibrant_tech">Vibrant Tech</option>
                          <option value="indie_bright">Indie Bright</option>
                        </select>
                      </div>

                      <button 
                        type="submit" 
                        className="btn-primary" 
                        disabled={loading || saving}
                        style={{ alignSelf: 'flex-end', height: '36px' }}
                      >
                        {saving ? (
                          <>
                            <span className="spinner"></span>
                            Rendering Again...
                          </>
                        ) : (
                          "Render Again"
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {result.result?.brandJson && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
                  
                  {/* Row 1: Brand Info & Colors */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', width: '100%' }}>
                    {/* Brand Card */}
                    <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                        {result.result.brandJson.brand.logo && (
                          <img 
                            src={result.result.brandJson.brand.logo} 
                            alt="Logo" 
                            style={{ height: '36px', maxWidth: '100px', objectFit: 'contain', background: 'rgba(255, 255, 255, 0.05)', padding: '4px', borderRadius: '4px' }}
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                        )}
                        <div>
                          <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#fff' }}>{result.result.brandJson.brand.name}</h3>
                          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--cyan)' }}>{result.result.brandJson.brand.tagline}</p>
                        </div>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '1.4', margin: 0 }}>
                        {result.result.brandJson.brand.description}
                      </p>
                    </div>

                    {/* Color Swatches */}
                    <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                      <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Colors</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                        {Object.entries(result.result.brandJson.colors || {}).map(([key, val]) => (
                          <div key={key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                            <div style={{ width: '100%', height: '40px', backgroundColor: val, borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)' }}></div>
                            <span style={{ fontSize: '0.75rem', fontWeight: '500', color: '#fff' }}>{val}</span>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{key}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: CTAs, Social, & Contact */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', width: '100%' }}>
                    {/* CTAs */}
                    <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                      <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Detected CTAs</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {result.result.brandJson.cta?.map((cta, idx) => (
                          <span key={idx} style={{ padding: '0.3rem 0.6rem', background: 'rgba(99, 102, 241, 0.15)', border: '1px solid rgba(99, 102, 241, 0.3)', color: '#a5b4fc', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                            {cta}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Socials & Contact */}
                    <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                      <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Socials & Contact</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {result.result.brandJson.contact.email && <div><strong>Email:</strong> {result.result.brandJson.contact.email}</div>}
                        {result.result.brandJson.contact.phone && <div><strong>Phone:</strong> {result.result.brandJson.contact.phone}</div>}
                        {Object.entries(result.result.brandJson.social || {}).filter(([_, v]) => v).map(([k, v]) => (
                          <div key={k}><strong style={{ textTransform: 'capitalize' }}>{k}:</strong> <a href={v} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--cyan)', textDecoration: 'underline' }}>Link</a></div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Products / Services */}
                  <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                    <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Products / Services</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
                      {result.result.brandJson.products?.map((prod, idx) => (
                        <div key={idx} style={{ padding: '0.75rem', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.03)', borderRadius: '4px' }}>
                          {prod.image && (
                            <img src={prod.image} alt={prod.name} style={{ width: '100%', height: '80px', objectFit: 'contain', background: 'rgba(255,255,255,0.03)', marginBottom: '0.5rem', borderRadius: '4px' }} onError={(e) => { e.target.style.display = 'none'; }} />
                          )}
                          <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#fff', marginBottom: '0.25rem' }}>{prod.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', height: '40px', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '0.25rem' }}>{prod.description}</div>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--cyan)' }}>{prod.price}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Row 4: Images */}
                  <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                    <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Scraped Website Images</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: '0.5rem' }}>
                      {result.result.brandJson.images?.slice(0, 12).map((img, idx) => (
                        <div key={idx} style={{ position: 'relative', width: '100%', paddingTop: '100%', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', overflow: 'hidden' }}>
                          <img src={img.url} alt={img.alt} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => { e.target.style.display = 'none'; }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Row 5: AI Generated Ad Script & Timeline */}
                  {result.result.brandJson.adScript && (
                    <div style={{ padding: '1.5rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                      <h4 style={{ margin: '0 0 1rem 0', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cyan)', fontWeight: 600 }}>
                        AI Generated Ad Script & Scene Timeline (30s)
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {result.result.brandJson.adScript.scenes?.map((scene, idx) => (
                          <div key={idx} style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '1.25rem',
                            padding: '1.25rem',
                            background: 'rgba(255,255,255,0.02)',
                            border: '1px solid rgba(255,255,255,0.05)',
                            borderRadius: 'var(--radius-md)',
                            alignItems: 'center',
                            boxShadow: '0 4px 15px rgba(0,0,0,0.15)'
                          }}>
                            {/* Scene Duration indicator */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', minWidth: '70px' }}>
                              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Scene</span>
                              <span style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fff', lineHeight: '1' }}>{scene.sceneNumber}</span>
                              <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', color: 'var(--cyan)', fontWeight: 600, marginTop: '4px' }}>{scene.duration}s</span>
                            </div>

                            {/* Scene Image card / mockup */}
                            <div style={{ position: 'relative', width: '180px', height: '100px', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '6px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {scene.image ? (
                                <img src={scene.image} alt={`Scene ${scene.sceneNumber}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => { e.target.style.display = 'none'; }} />
                              ) : (
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No Scene Image</span>
                              )}
                              {/* Overlay caption mockup */}
                              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '4px 6px', background: 'rgba(0,0,0,0.75)', fontSize: '0.6rem', color: '#fff', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', textAlign: 'center', fontWeight: 600 }}>
                                {scene.caption}
                              </div>
                            </div>

                            {/* Narration script details */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1', minWidth: '280px' }}>
                              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', background: 'rgba(99, 102, 241, 0.15)', color: '#a5b4fc', borderRadius: '4px', textTransform: 'capitalize', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                                  🎬 Animation: {scene.animation}
                                </span>
                                <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', background: 'rgba(236, 72, 153, 0.15)', color: '#fbcfe8', borderRadius: '4px', textTransform: 'capitalize', border: '1px solid rgba(236, 72, 153, 0.25)' }}>
                                  🎵 Audio: {scene.music}
                                </span>
                              </div>
                              <p style={{ margin: 0, fontSize: '0.85rem', color: 'rgba(255,255,255,0.9)', lineHeight: '1.45', fontStyle: 'italic', background: 'rgba(0,0,0,0.2)', padding: '0.6rem 0.8rem', borderRadius: '6px', borderLeft: `3px solid ${result.result?.brandJson?.colors?.primary || 'var(--primary)'}` }}>
                                &ldquo;{scene.voice}&rdquo;
                              </p>
                              {/* Scene Audio Player - Only render if there is active narration text and it is not a silent fallback */}
                              {scene.voice && scene.voice.trim() !== "" && scene.voiceUrl && !scene.voiceUrl.includes("silent=true") && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.25rem', padding: '0.4rem 0.6rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px', width: 'fit-content' }}>
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>🔊 Narration:</span>
                                  <audio src={scene.voiceUrl} controls style={{ height: '36px', width: '220px' }} />
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Row 6: JSON Source Code Inspector */}
                  <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                    <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Single Source of Truth: Brand JSON</h4>
                    <pre style={{
                      margin: 0,
                      padding: '1rem',
                      background: '#040711',
                      borderRadius: '4px',
                      overflowX: 'auto',
                      fontSize: '0.8rem',
                      fontFamily: 'monospace',
                      color: '#a5b4fc',
                      maxHeight: '200px',
                      border: '1px solid rgba(255,255,255,0.05)'
                    }}>
                      <code>{JSON.stringify(result.result.brandJson, null, 2)}</code>
                    </pre>
                  </div>

                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
