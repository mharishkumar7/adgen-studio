"use client";

import { useState, useEffect, useRef, Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";

// ─── Cinematic Ad Player ────────────────────────────────────────────────────
// Each scene uses:
//   • Brand-color gradient background (never broken images)
//   • All scraped images shown in a compact collage strip
//   • Animated cinematic text (brand name → headline caption → tagline)
//   • 6 seconds per scene × 5 scenes = 30 seconds total

function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r},${g},${b}`;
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

function cleanCompanyName(brandJson) {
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
}

const ICONS = {
  welcome: (color1, color2) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="url(#iconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "floatIcon 3s ease-in-out infinite alternate" }}>
      <defs>
        <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color1} />
          <stop offset="100%" stopColor={color2} />
        </linearGradient>
      </defs>
      <polygon points="12 2 2 22 12 17 22 22 12 2" />
    </svg>
  ),
  product: (color1, color2) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="url(#iconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "pulseIcon 2s ease-in-out infinite alternate" }}>
      <defs>
        <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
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
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="url(#iconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "spinIcon 8s linear infinite" }}>
      <defs>
        <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color1} />
          <stop offset="100%" stopColor={color2} />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  testimonial: (color1, color2) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="url(#iconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "pulseIcon 2s ease-in-out infinite alternate" }}>
      <defs>
        <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color1} />
          <stop offset="100%" stopColor={color2} />
        </linearGradient>
      </defs>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  ),
  default: (color1, color2) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="url(#iconGrad)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "floatIcon 3.5s ease-in-out infinite alternate" }}>
      <defs>
        <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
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

// ─── Scene Slide ────────────────────────────────────────────────────────────
function SceneSlide({ scene, brandJson, sceneIndex, totalScenes, animKey }) {
  const primary   = brandJson.colors?.primary    || "#6366f1";
  const secondary = brandJson.colors?.secondary  || "#4f46e5";
  const accent    = brandJson.colors?.accent     || "#ec4899";
  const bgBase    = brandJson.colors?.background || "#0a0a0a";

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

  const isLastScene = sceneIndex === totalScenes - 1;

  // Map animation name to CSS keyframe animation
  const animMap = {
    'fade-in':    'fadeIn 0.8s cubic-bezier(0.16,1,0.3,1) both',
    'zoom-in':    'zoomIn 0.8s cubic-bezier(0.16,1,0.3,1) both',
    'slide-left': 'slideLeft 0.8s cubic-bezier(0.16,1,0.3,1) both',
    'slide-right':'slideRight 0.8s cubic-bezier(0.16,1,0.3,1) both',
    'slide-up':   'slideUp 0.8s cubic-bezier(0.16,1,0.3,1) both',
  };
  const anim = animMap[scene.animation] || animMap['fade-in'];

  const companyTitle = cleanCompanyName(brandJson);

  return (
    <div
      key={animKey}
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
        width: "450px", height: "450px",
        borderRadius: "50%",
        background: `radial-gradient(circle, rgba(${hexToRgb(brightPrimary)},0.22) 0%, transparent 75%)`,
        filter: "blur(60px)",
        animation: "floatOrb1 15s ease-in-out infinite alternate",
        pointerEvents: "none",
        zIndex: 1,
      }} />
      <div style={{
        position: "absolute",
        bottom: "-15%", right: "-15%",
        width: "500px", height: "500px",
        borderRadius: "50%",
        background: `radial-gradient(circle, rgba(${hexToRgb(brightAccent)},0.18) 0%, transparent 75%)`,
        filter: "blur(60px)",
        animation: "floatOrb2 18s ease-in-out infinite alternate",
        pointerEvents: "none",
        zIndex: 1,
      }} />

      {/* Animated radial glow behind text */}
      <div style={{
        position: "absolute",
        top: "50%", left: "50%",
        transform: "translate(-50%, -50%)",
        width: "600px", height: "400px",
        background: `radial-gradient(ellipse, rgba(${hexToRgb(brightPrimary)},0.18) 0%, transparent 70%)`,
        animation: "pulseGlow 3s ease-in-out infinite alternate",
        pointerEvents: "none",
      }} />

      {/* Top decorative line with brand color */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0,
        height: "4px",
        background: `linear-gradient(90deg, ${primary}, ${accent}, ${primary})`,
        backgroundSize: "200% 100%",
        animation: "shimmer 2s linear infinite",
      }} />

      {/* Scene number + total */}
      <div style={{
        position: "absolute", top: "20px", right: "40px",
        display: "flex", gap: "6px", alignItems: "center",
      }}>
        {Array.from({ length: totalScenes }).map((_, i) => (
          <div key={i} style={{
            width: i === sceneIndex ? "24px" : "8px",
            height: "8px",
            borderRadius: i === sceneIndex ? "4px" : "50%",
            background: i === sceneIndex ? brightPrimary : `rgba(${hexToRgb(brightPrimary)},0.35)`,
            transition: "all 0.4s ease",
          }} />
        ))}
      </div>

      {/* Brand name top-left - Solid, attractive, immersive brand name in primary theme color */}
      <div style={{
        position: "absolute", top: "24px", left: "40px",
        fontSize: "1.2rem",
        fontWeight: 900,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: brightPrimary,
        textShadow: "0 2px 8px rgba(0,0,0,0.65)",
        fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
        animation: "fadeInDown 0.6s ease both",
      }}>
        {companyTitle}
      </div>

      {/* ── MAIN CONTENT AREA ── */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "12px",
        padding: "0 60px",
        zIndex: 2,
        width: "100%",
      }}>

        {/* IMAGE/COLLAGE LAYOUT */}
        {/* 1. Collage for the final payoff scene */}
        {isLastScene && allImages.length > 0 && (
          <div style={{
            display: "flex",
            gap: "10px",
            justifyContent: "center",
            alignItems: "center",
            animation: "fadeInScale 0.8s ease both",
            animationDelay: "0.1s",
          }}>
            {allImages.map((img, idx) => (
              <div key={idx} style={{
                width: allImages.length === 1 ? "340px" : allImages.length <= 3 ? "200px" : "140px",
                height: allImages.length === 1 ? "180px" : "110px",
                borderRadius: "10px",
                overflow: "hidden",
                border: `2px solid rgba(${hexToRgb(brightPrimary)},0.4)`,
                boxShadow: `0 4px 20px rgba(0,0,0,0.4)`,
                flexShrink: 0,
                animation: `fadeInScale 0.6s ease both`,
                animationDelay: `${0.1 + idx * 0.08}s`,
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
        {!isLastScene && scene.image && (
          <div style={{
            width: "380px",
            height: "210px",
            borderRadius: "10px",
            overflow: "hidden",
            border: `2px solid rgba(${hexToRgb(brightPrimary)},0.4)`,
            boxShadow: `0 4px 20px rgba(0,0,0,0.4)`,
            animation: "fadeInScale 0.8s ease both",
            animationDelay: "0.1s",
            flexShrink: 0,
          }}>
            <img
              src={scene.image}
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
        {!isLastScene && !scene.image && (
          <div style={{
            width: "90px",
            height: "90px",
            borderRadius: "50%",
            background: "rgba(255, 255, 255, 0.02)",
            border: `1px solid rgba(${hexToRgb(brightPrimary)}, 0.25)`,
            boxShadow: `0 8px 32px rgba(0,0,0,0.35)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            animation: anim.replace("both", "0.15s both"),
            backdropFilter: "blur(4px)",
            marginBottom: "4px",
            flexShrink: 0,
          }}>
            {getSlideIcon(scene.caption, scene.voice, isLastScene, brightPrimary, brightAccent)}
          </div>
        )}

        {/* Glassmorphic Text Card Container */}
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          maxWidth: "960px",
          padding: "20px 40px",
          background: "rgba(255, 255, 255, 0.02)",
          backdropFilter: "blur(12px)",
          borderRadius: "20px",
          border: "1px solid rgba(255, 255, 255, 0.06)",
          boxShadow: "0 20px 50px rgba(0,0,0,0.3)",
          animation: anim.replace("both", "0.2s both"),
          gap: "12px",
          marginTop: "12px",
        }}>
          {/* Caption text — main animated headline */}
          <div style={{
            textAlign: "center",
            maxWidth: "900px",
          }}>
            <div style={{
              fontSize: (isLastScene && allImages.length > 0) || (!isLastScene && scene.image) ? "2.2rem" : "2.8rem",
              fontWeight: 800,
              color: "#ffffff",
              lineHeight: 1.25,
              letterSpacing: "-0.01em",
              textShadow: `0 2px 20px rgba(0,0,0,0.5)`,
              marginBottom: "6px",
            }}>
              {scene.caption}
            </div>

            {/* Accent underline bar */}
            <div style={{
              width: "60px", height: "4px",
              background: `linear-gradient(90deg, ${brightPrimary}, ${brightAccent})`,
              borderRadius: "2px",
              margin: "0 auto",
              animation: "expandWidth 0.5s ease both",
              animationDelay: "0.5s",
            }} />
          </div>

          {/* Voice/subtitle text */}
          {scene.voice && (
            <div style={{
              fontSize: "0.9rem",
              color: `rgba(255,255,255,0.75)`,
              maxWidth: "700px",
              textAlign: "center",
              lineHeight: 1.5,
              padding: "0 20px",
            }}>
              {scene.voice}
            </div>
          )}
        </div>

        {/* Contact details on the last frame */}
        {isLastScene && (brandJson.contact?.email || brandJson.contact?.phone) && (
          <div style={{
            display: "flex",
            gap: "20px",
            fontSize: "0.9rem",
            color: "rgba(255, 255, 255, 0.95)",
            fontWeight: 600,
            background: "rgba(0,0,0,0.45)",
            padding: "8px 18px",
            borderRadius: "20px",
            border: `1px solid rgba(${hexToRgb(brightPrimary)}, 0.3)`,
            boxShadow: `0 4px 15px rgba(0,0,0,0.3)`,
            animation: "fadeInUp 0.6s ease both",
            animationDelay: "0.5s",
            marginTop: "4px"
          }}>
            {brandJson.contact.email && (
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                ✉ {brandJson.contact.email}
              </span>
            )}
            {brandJson.contact.phone && (
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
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
        padding: "18px 40px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "rgba(0,0,0,0.5)",
        backdropFilter: "blur(8px)",
        borderTop: `1px solid rgba(${hexToRgb(brightPrimary)},0.3)`,
        animation: "fadeInUp 0.5s ease both",
        animationDelay: "0.3s",
      }}>
        <div style={{
          fontSize: "0.85rem",
          color: `rgba(255,255,255,0.6)`,
          letterSpacing: "0.05em",
        }}>
          {brandJson.brand?.tagline || ""}
        </div>

        {isLastScene && (
          <div style={{
            padding: "8px 20px",
            background: `linear-gradient(135deg, ${primary}, ${accent})`,
            borderRadius: "20px",
            fontSize: "0.8rem",
            fontWeight: 700,
            color: "#fff",
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            animation: "pulseBtn 1.5s ease infinite",
          }}>
            {(brandJson.cta?.[0]) || "Learn More →"}
          </div>
        )}

        <div style={{
          fontSize: "0.75rem",
          color: `rgba(255,255,255,0.4)`,
        }}>
          {sceneIndex + 1} / {totalScenes}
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
        @keyframes fadeInDown {
          0%   { opacity:0; transform:translateY(-16px); }
          100% { opacity:1; transform:translateY(0); }
        }
        @keyframes slideUpFade {
          0%   { opacity:0; transform:translateY(32px); }
          100% { opacity:1; transform:translateY(0); }
        }
        @keyframes fadeInUp {
          0%   { opacity:0; transform:translateY(16px); }
          100% { opacity:1; transform:translateY(0); }
        }
        @keyframes fadeInScale {
          0%   { opacity:0; transform:scale(0.9); }
          100% { opacity:1; transform:scale(1); }
        }
        @keyframes expandWidth {
          0%   { width:0; opacity:0; }
          100% { width:60px; opacity:1; }
        }
        @keyframes pulseGlow {
          0%   { opacity:0.5; transform:translate(-50%,-50%) scale(1); }
          100% { opacity:1;   transform:translate(-50%,-50%) scale(1.15); }
        }
        @keyframes shimmer {
          0%   { background-position:200% 0; }
          100% { background-position:-200% 0; }
        }
        @keyframes pulseBtn {
          0%,100% { box-shadow: 0 0 0 0 rgba(${hexToRgb(primary)},0.5); }
          50%      { box-shadow: 0 0 0 8px rgba(${hexToRgb(primary)},0); }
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
}

// ─── Main Ad Preview Content ─────────────────────────────────────────────────
function AdPreviewContent() {
  const searchParams = useSearchParams();
  const jobId = searchParams.get("id");
  const encodedData = searchParams.get("d");

  // Decode compact brand data injected by the Playwright recorder.
  // This eliminates the 10+ second API polling delay during video recording.
  const inlineData = useMemo(() => {
    if (!encodedData) return null;
    try {
      return JSON.parse(atob(encodedData));
    } catch (e) {
      console.warn("Failed to decode inline brand data, falling back to API polling.");
      return null;
    }
  }, [encodedData]);

  const [brandJson, setBrandJson] = useState(() => inlineData || null);
  const [scenes, setScenes] = useState(() => inlineData?.adScript?.scenes || []);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState(null);
  const [animKey, setAnimKey] = useState(0);

  const mountTimeRef = useRef(null);
  const [loadDelay, setLoadDelay] = useState(null);

  useEffect(() => {
    mountTimeRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (brandJson && scenes.length > 0 && loadDelay === null) {
      let delay = 0;
      if (typeof window !== "undefined" && window.performance && window.performance.timing) {
        delay = Date.now() - window.performance.timing.navigationStart;
      } else {
        delay = mountTimeRef.current ? (Date.now() - mountTimeRef.current) : 0;
      }
      setLoadDelay(delay);
      console.log(`Measured page load delay: ${delay}ms`);
    }
  }, [brandJson, scenes, loadDelay]);

  // Poll job API until status is Completed (or Failed).
  // Entirely skipped when inline brand data is provided via URL param (Playwright recording mode).
  useEffect(() => {
    if (inlineData) return; // inline data already loaded — skip polling entirely
    if (!jobId) {
      const timer = setTimeout(() => setError("No job ID provided"), 0);
      return () => clearTimeout(timer);
    }
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch(`/api/job?id=${jobId}`);
        if (!res.ok) throw new Error(`API ${res.status}`);
        const data = await res.json();

        if ((data.status === "Completed" || data.status === "Rendering Video") && data.result?.brandJson) {
          if (!cancelled) {
            setBrandJson(data.result.brandJson);
            const adScenes = data.result.brandJson.adScript?.scenes;
            if (adScenes?.length > 0) setScenes(adScenes);
            else setError("No scenes in job data");
          }
        } else if (data.status === "Failed") {
          if (!cancelled) setError(`Job failed: ${data.result?.error || "Unknown"}`);
        } else {
          if (!cancelled) setTimeout(poll, 2000);
        }
      } catch (err) {
        if (!cancelled) setError(`Load failed: ${err.message}`);
      }
    };

    poll();
    return () => { cancelled = true; };
  }, [jobId, inlineData]);

  // Scene timer: dynamic delay based on scene.duration, then mark finished
  useEffect(() => {
    if (scenes.length === 0) return;
    let currentIdx = 0;
    let cancelled = false;

    const advance = () => {
      if (cancelled) return;
      if (currentIdx >= scenes.length) {
        setFinished(true);
        return;
      }
      if (currentIdx === 0 && typeof window !== "undefined" && window.performance) {
        window.slidesStartOffset = window.performance.now() / 1000;
        console.log("Slides started at visual WebM timeline offset:", window.slidesStartOffset);
      }
      setActiveSceneIndex(currentIdx);
      setAnimKey(k => k + 1);
      
      const currentScene = scenes[currentIdx];
      const durationSec = currentScene?.duration || (30 / scenes.length);
      const delayMs = Math.round(durationSec * 1000);
      
      currentIdx++;
      setTimeout(advance, delayMs);
    };

    advance();
    return () => { cancelled = true; };
  }, [scenes]);

  // Error → also show #record-finished so Playwright doesn't hang
  if (error) {
    return (
      <div id="record-finished" style={{
        background: "#0d0d1a", color: "#f87171",
        display: "flex", alignItems: "center", justifyContent: "center",
        width: "100vw", height: "100vh", fontSize: "1rem",
        fontFamily: "monospace", padding: "2rem", textAlign: "center",
      }}>
        ⚠ {error}
      </div>
    );
  }

  if (!brandJson || scenes.length === 0) {
    const primary = "#6366f1";
    return (
      <div style={{
        background: "#0a0a14", color: "#fff",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        width: "100vw", height: "100vh", gap: "20px",
        fontFamily: "system-ui",
      }}>
        <div style={{
          width: "48px", height: "48px", borderRadius: "50%",
          border: `3px solid rgba(99,102,241,0.2)`,
          borderTop: `3px solid ${primary}`,
          animation: "spin 0.8s linear infinite",
        }} />
        <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.9rem" }}>
          Preparing ad preview...
        </div>
        <style dangerouslySetInnerHTML={{ __html: `@keyframes spin { to { transform:rotate(360deg); } }` }} />
      </div>
    );
  }

  if (finished) {
    return (
      <div id="record-finished" style={{
        background: "#050510", color: "#4ade80",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        width: "100vw", height: "100vh", gap: "12px",
        fontFamily: "system-ui", fontSize: "1.25rem", fontWeight: 600,
      }}>
        <div style={{ fontSize: "2rem" }}>✓</div>
        Ad Recording Complete
      </div>
    );
  }

  const currentScene = scenes[activeSceneIndex];
  if (!currentScene) return null;

  return (
    <div style={{ width: "1280px", height: "720px", overflow: "hidden", position: "relative" }}>
      <div id="load-delay" data-delay={loadDelay ?? 0} style={{ display: "none" }} />
      {activeSceneIndex === 0 && (
        <div id="slide-1-rendered" style={{ display: "none" }} />
      )}
      <SceneSlide
        key={animKey}
        scene={currentScene}
        brandJson={brandJson}
        sceneIndex={activeSceneIndex}
        totalScenes={scenes.length}
        animKey={animKey}
      />
    </div>
  );
}

export default function AdPreview() {
  return (
    <Suspense fallback={
      <div style={{
        background: "#0a0a14", color: "#fff",
        display: "flex", alignItems: "center", justifyContent: "center",
        width: "100vw", height: "100vh",
      }}>
        Initializing...
      </div>
    }>
      <AdPreviewContent />
    </Suspense>
  );
}
