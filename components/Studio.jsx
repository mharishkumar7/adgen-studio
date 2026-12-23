"use client";

import { memo, useEffect, useRef, useState } from "react";
import { DEMO, PALETTES, formatTime, makeScenes, sceneAt, sceneStart, totalDuration } from "../lib/campaign.mjs";
import { drawCampaign } from "../lib/draw.mjs";
import { downloadFile, exportCampaign } from "../lib/export.mjs";
import { analyzeWebsite } from "../lib/website.mjs";
import { loadCampaignImages } from "../lib/images.mjs";
import { writeScript } from "../lib/creative.mjs";

const icons = {
  play: <path d="m8 5 11 7-11 7z" />,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M4 16v4h16v-4" /></>,
  spark: <><path d="m12 2 2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z" /></>,
  film: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4" /></>,
  sliders: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="currentColor" /><circle cx="15" cy="17" r="2" fill="currentColor" /></>,
  link: <><path d="m10 13 4-4m-6 8-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 10a4 4 0 0 0 6 0l5-5a4 4 0 0 0-6-6l-1 1" transform="translate(1 0) scale(.92)" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m9 11 6-4m-6 6 6 4" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.7 2.7 0 0 1 5.3.5c0 2-2.8 2.5-2.8 4.5m0 3h.01" /></>,
  reset: <><path d="M4 11a8 8 0 1 1 2 6M4 5v6h6" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
};

function Icon({ name, size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}

function Mark() {
  return <span className="mark" aria-hidden="true"><svg viewBox="0 0 36 36" fill="none"><path d="M8 25 17 8h6L14 25H8Z" fill="white" /><path d="m19 25 5-9 5 9H19Z" fill="#d8c7ff" /></svg></span>;
}

const Thumbnail = memo(function Thumbnail({ campaign, index, image }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) drawCampaign(ctx, campaign, sceneStart(campaign.scenes, index) + 1, 224, 126, image);
  }, [campaign, index, image]);
  return <canvas ref={ref} width="224" height="126" aria-hidden="true" />;
});

function validCampaign(value) {
  return value && typeof value.brand === "string" && typeof value.product === "string" &&
    typeof value.description === "string" && typeof value.website === "string" &&
    Object.hasOwn(PALETTES, value.palette) && Array.isArray(value.scenes) &&
    value.scenes.length > 0 && value.scenes.length <= 8 &&
    value.scenes.every(s => typeof s.caption === "string" && typeof s.title === "string" &&
      typeof s.kind === "string" && Number.isFinite(s.duration) && s.duration >= 2 && s.duration <= 10);
}

function encodeCampaign(campaign) {
  const bytes = new TextEncoder().encode(JSON.stringify(campaign));
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeCampaign(value) {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
}

export default function Studio() {
  const [campaign, setCampaign] = useState(DEMO);
  const [brief, setBrief] = useState(DEMO);
  const [time, setTime] = useState(1.5);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState(0);
  const [ready, setReady] = useState(false);
  const [importing, setImporting] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState("");
  const [exportProgress, setExportProgress] = useState(null);
  const [image, setImage] = useState(null);
  const [geminiKey, setGeminiKey] = useState("");
  const [narrationEnabled, setNarrationEnabled] = useState(true);
  const canvasRef = useRef(null);
  const timeRef = useRef(time);
  const abortRef = useRef(null);
  const duration = totalDuration(campaign.scenes);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const shared = new URLSearchParams(window.location.hash.slice(1)).get("campaign");
        const saved = shared ? decodeCampaign(shared) : JSON.parse(localStorage.getItem("adgen-campaign") || "null");
        if (validCampaign(saved)) { setCampaign(saved); setBrief(saved); }
      } catch { setNotice("The saved campaign could not be opened. The sample is ready to edit."); }
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (ready) {
      try { localStorage.setItem("adgen-campaign", JSON.stringify(campaign)); } catch { /* Storage may be unavailable. */ }
    }
  }, [campaign, ready]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let active = true;
    loadCampaignImages(campaign).then(value => { if (active) setImage(value); });
    return () => { active = false; };
  }, [campaign]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawCampaign(ctx, campaign, time, 1280, 720, image);
  }, [campaign, time, image]);

  useEffect(() => {
    if (!playing) return;
    let frame;
    const start = performance.now() - timeRef.current * 1000;
    let last = 0;
    const tick = now => {
      const t = (now - start) / 1000;
      if (t >= duration) {
        timeRef.current = 0; setTime(0); setPlaying(false); return;
      }
      if (now - last > 32) {
        timeRef.current = t; setTime(t); setSelected(sceneAt(campaign.scenes, t).index); last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration, campaign.scenes]);

  useEffect(() => {
    if (!playing || !narrationEnabled || !("speechSynthesis" in window)) return;
    const speech = window.speechSynthesis;
    speech.cancel();
    const scene = campaign.scenes[selected];
    if (scene) {
      const utterance = new SpeechSynthesisUtterance(scene.narration || scene.caption);
      utterance.rate = 1;
      speech.speak(utterance);
    }
    return () => speech.cancel();
  }, [playing, selected, campaign.scenes, narrationEnabled]);

  function seek(t) {
    const next = Math.max(0, Math.min(duration - .01, t));
    timeRef.current = next; setTime(next); setSelected(sceneAt(campaign.scenes, next).index);
  }

  function selectScene(index) {
    setPlaying(false); seek(sceneStart(campaign.scenes, index) + .8);
  }

  function generate(event) {
    event.preventDefault();
    if (!brief.brand.trim() || !brief.product.trim()) { setNotice("Add a brand and product name first."); return; }
    const next = { ...brief, brand: brief.brand.trim(), product: brief.product.trim(),
      scenes: makeScenes(brief.brand, brief.product, brief.description) };
    setCampaign(next); setBrief(next); setPlaying(false); setSelected(0);
    timeRef.current = 1.5; setTime(1.5); setNotice("Campaign generated. Your storyboard is ready to edit.");
  }

  async function importWebsite(value) {
    if (importing) return;
    try {
      setImporting(true);
      setAnalysisError("");
      setNotice("");
      const analyzed = await analyzeWebsite(value);
      const next = await writeScript(analyzed, geminiKey.trim());
      setCampaign(next); setBrief(next); setPlaying(false); setSelected(0);
      timeRef.current = 1.5; setTime(1.5);
      window.history.replaceState(null, "", window.location.pathname);
      setNotice("Website analyzed. Your campaign is ready.");
    } catch (error) {
      setAnalysisError(error.name === "TimeoutError" ? "Website analysis timed out. Please try again." : error.message || "Website analysis failed.");
    }
    finally { setImporting(false); }
  }

  function updateScene(field, value) {
    const scenes = campaign.scenes.map((scene, index) => index === selected ? { ...scene, [field]: value } : scene);
    setCampaign(previous => ({ ...previous, scenes }));
    setPlaying(false);
  }

  async function startExport() {
    setPlaying(false); setExportProgress(0);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { blob, extension } = await exportCampaign(campaign, setExportProgress, controller.signal, geminiKey.trim());
      downloadFile(blob, `${campaign.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "campaign"}-ad.${extension}`);
      setNotice("Your video has been downloaded.");
    } catch (error) { setNotice(error.message); }
    finally { setExportProgress(null); abortRef.current = null; }
  }

  async function share() {
    const url = new URL(window.location.href);
    url.hash = `campaign=${encodeCampaign(campaign)}`;
    try { await navigator.clipboard.writeText(url.href); setNotice("Campaign link copied to clipboard."); }
    catch { setModal("share"); }
  }

  function reset() {
    setCampaign(DEMO); setBrief(DEMO); setSelected(0); setPlaying(false);
    timeRef.current = 1.5; setTime(1.5); setModal(""); setNotice("Sample campaign restored.");
    window.history.replaceState(null, "", window.location.pathname);
  }

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand-lockup"><Mark /><span>AdGen <b>Studio</b></span></div>
      <div className="nav-divider" />
      <span className="nav-active"><Icon name="film" size={17} /> Studio</span>
      <div className="header-actions">
        <button className="icon-button" aria-label="How it works" title="How it works" onClick={() => setModal("help")}><Icon name="help" size={20} /></button>
        <span className="workspace-label"><span className="status-dot" /> Local workspace</span>
      </div>
    </header>
    <main className="workspace">
      <div className="heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> CREATIVE WORKSPACE</div>
          <h1>Campaign studio</h1>
          <p>Turn a website into a motion-ready campaign.</p></div>
        <div className="heading-actions">
          <button className="button secondary" onClick={share}><Icon name="share" /> Share</button>
          <button className="button primary" onClick={startExport} disabled={exportProgress !== null}><Icon name="download" /> Export video</button>
        </div>
      </div>
      <div className="studio-grid">
        <section className="preview-card" aria-label="Campaign preview">
          <div className="card-head"><div className="section-title"><span className="section-icon"><Icon name="film" /></span><h2>Live preview</h2></div>
            <span className="ratio">16:9 <span>·</span> 720p</span></div>
          <div className="screen"><canvas ref={canvasRef} width="1280" height="720" aria-label="Animated campaign preview" /></div>
          <div className="transport">
            <button className="play-button" aria-label={playing ? "Pause preview" : "Play preview"} onClick={() => setPlaying(!playing)}><Icon name={playing ? "pause" : "play"} size={19} /></button>
            <span className="time-label">{formatTime(time)}</span>
            <input className="scrubber" aria-label="Preview position" type="range" min="0" max={duration} step=".1" value={time}
              style={{ "--played": `${time / duration * 100}%` }} onChange={e => seek(Number(e.target.value))} />
            <span className="time-label muted">{formatTime(duration)}</span>
          </div>
        </section>
        <aside className="brief-card">
          <div className="section-title"><span className="section-icon"><Icon name="link" /></span><h2>Website to campaign</h2></div>
          <p className="card-description">Paste a public website URL to generate your ad automatically.</p>
          <form onSubmit={e => { e.preventDefault(); importWebsite(brief.website); }}>
            <label htmlFor="website">Website URL</label>
            <input id="website" placeholder="https://example.com" value={brief.website} disabled={importing} required
              onChange={e => { setBrief({ ...brief, website: e.target.value }); setAnalysisError(""); }}
              onPaste={e => {
                const value = e.clipboardData.getData("text").trim();
                if (/^(https?:\/\/|(?:www\.)?[\w-]+\.[a-z]{2,})/i.test(value)) {
                  e.preventDefault(); setBrief(previous => ({ ...previous, website: value })); importWebsite(value);
                }
              }} />
            <button className="button primary generate" type="submit" disabled={importing}>
              <Icon name="spark" /> {importing ? "Analyzing website…" : "Analyze & generate"}
            </button>
            {analysisError && <p className="analysis-error" role="alert">{analysisError}</p>}
            <p className="source-note">Public pages are analyzed through Jina Reader, with Microlink as a fallback. Some sites may limit access.</p>
          </form>
          <details className="brief-details">
            <summary><Icon name="sliders" size={16} /> Optional brief settings</summary>
            <form onSubmit={generate}>
            <label htmlFor="brand">Brand name</label>
            <input id="brand" maxLength={40} value={brief.brand} onChange={e => setBrief({ ...brief, brand: e.target.value })} required />
            <label htmlFor="product">Product name</label>
            <input id="product" maxLength={50} value={brief.product} onChange={e => setBrief({ ...brief, product: e.target.value })} required />
            <label htmlFor="description">Key message</label>
            <textarea id="description" maxLength={180} rows="3" value={brief.description} onChange={e => setBrief({ ...brief, description: e.target.value })} />
            <label>Color palette</label>
            <div className="palettes">{Object.entries(PALETTES).map(([key, palette]) =>
              <button key={key} type="button" title={palette.name} aria-label={palette.name} aria-pressed={brief.palette === key}
                className={`palette ${brief.palette === key ? "chosen" : ""}`} onClick={() => setBrief({ ...brief, palette: key })}>
                <span style={{ background: `linear-gradient(135deg,${palette.colors.join(",")})` }} />
              </button>)}</div>
            <button className="button secondary generate" type="submit"><Icon name="spark" /> Generate from brief</button>
            </form>
          </details>
          <details className="brief-details">
            <summary><Icon name="spark" size={16} /> AI & narration</summary>
            <p className="source-note">Add a Gemini API key to write a custom script and include spoken narration in exports. The key stays in this tab and is sent to Google for generation.</p>
            <label htmlFor="gemini-key">Gemini API key (optional)</label>
            <input id="gemini-key" type="password" autoComplete="off" value={geminiKey} onChange={e => setGeminiKey(e.target.value)} />
            <label className="voice-toggle"><input type="checkbox" checked={narrationEnabled} onChange={e => setNarrationEnabled(e.target.checked)} /> Preview spoken narration</label>
            <p className="source-note">Without a key, preview uses your device’s voice. Exports include music only.</p>
          </details>
        </aside>
      </div>
      <section className="storyboard">
        <div className="story-head"><div className="section-title"><span className="section-icon"><Icon name="film" /></span><h2>Scene storyboard</h2></div>
          <span className="story-meta"><Icon name="clock" size={15} /> {campaign.scenes.length} scenes <span>·</span> {duration}s</span></div>
        <div className="scene-grid">{campaign.scenes.map((scene, index) =>
          <button key={index} className={`scene-tile ${selected === index ? "selected" : ""}`} onClick={() => selectScene(index)} aria-pressed={selected === index}>
            <div className="scene-image"><Thumbnail campaign={campaign} index={index} image={image} /><span>{String(index + 1).padStart(2, "0")}</span></div>
            <div className="scene-name">{scene.title}<small>{scene.duration}s</small></div>
          </button>)}</div>
        <div className="scene-editor">
          <div><div className="edit-kicker">SCENE {String(selected + 1).padStart(2, "0")}</div><h3>Edit scene</h3></div>
          <div className="edit-fields"><label htmlFor="caption">On-screen caption</label>
            <input id="caption" maxLength={70} value={campaign.scenes[selected]?.caption || ""} onChange={e => updateScene("caption", e.target.value)} />
          </div>
          <div className="duration-field"><label htmlFor="duration">Duration</label>
            <select id="duration" value={campaign.scenes[selected]?.duration || 5} onChange={e => updateScene("duration", Number(e.target.value))}>
              {[2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>{n}s</option>)}
            </select></div>
        </div>
        <div className="narration-editor"><label htmlFor="narration">Spoken narration</label>
          <textarea id="narration" maxLength={220} rows="2" value={campaign.scenes[selected]?.narration || campaign.scenes[selected]?.caption || ""}
            onChange={e => updateScene("narration", e.target.value)} /></div>
      </section>
      <footer className="footer"><span>AdGen Studio <span>·</span> Browser-based creative tools</span>
        <button onClick={() => setModal("reset")}><Icon name="reset" size={15} /> Restore sample</button></footer>
    </main>
    {notice && <div className="toast" role="status">{notice}</div>}
    {(modal || exportProgress !== null) && <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget && exportProgress === null) setModal(""); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={exportProgress !== null ? "Export video" : "Studio dialog"}>
        {exportProgress === null && <button className="close" aria-label="Close dialog" onClick={() => setModal("")}><Icon name="close" /></button>}
        {exportProgress !== null ? <><div className="dialog-icon"><Icon name="download" size={24} /></div><h2>Rendering your video</h2>
          <p>Keep this tab open while your {duration}-second campaign is recorded.</p>
          <div className="progress-track"><span style={{ width: `${exportProgress}%` }} /></div>
          <div className="progress-label">{exportProgress}% complete</div>
          <button className="button secondary" onClick={() => abortRef.current?.abort()}>Cancel export</button></> :
        modal === "help" ? <><div className="dialog-icon"><Icon name="spark" size={24} /></div><h2>How Studio works</h2>
          <p>Paste a public website address to analyze its title, description and page headings and generate a campaign. You can also use the optional brief settings.</p>
          <p>Select any scene to edit its caption and duration.</p>
          <p>Export records a 720p video with an original synthesized soundtrack in your browser. Share creates a link containing your editable campaign.</p>
          <button className="button primary" onClick={() => setModal("")}>Got it</button></> :
        modal === "reset" ? <><h2>Restore the sample?</h2><p>This replaces your current local campaign.</p><div className="dialog-actions">
          <button className="button secondary" onClick={() => setModal("")}>Cancel</button><button className="button primary" onClick={reset}>Restore sample</button></div></> :
        modal === "share" ? <><h2>Share campaign</h2><p>Copy this link to share the editable campaign.</p>
          <input readOnly value={`${window.location.origin}${window.location.pathname}#campaign=${encodeCampaign(campaign)}`} onFocus={e => e.target.select()} /></> : null}
      </div>
    </div>}
  </div>;
}
