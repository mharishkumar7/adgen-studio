"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE_BRIEF, TEMPLATES, createSpot } from "../lib/templates.mjs";
import { formatTime, sceneAt, sceneStart, totalDuration } from "../lib/campaign.mjs";
import { drawCampaign } from "../lib/draw.mjs";
import { loadCampaignImages } from "../lib/images.mjs";
import { composeMusic } from "../lib/music.mjs";
import { downloadFile, exportCampaign } from "../lib/export.mjs";

function Icon({ name, size = 20 }) {
  const paths = {
    spark: "M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5Z",
    play: "M8 5 19 12 8 19Z", pause: "M8 5v14M16 5v14",
    download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
    person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
    box: "m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9",
    music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3c2 0 3 1 3 3Zm11-2a3 3 0 1 1-3-3c2 0 3 1 3 3Z",
    upload: "M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5",
    film: "M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m-4 4h4m10-4h4m-4 4h4",
    reset: "M4 11a8 8 0 1 1 2 6M4 4v7h7",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function TemplateArt({ template }) {
  const [base, mid, bright, pale] = template.colors;
  return <div className="template-art" style={{ "--art-base": base, "--art-mid": mid, "--art-bright": bright, "--art-pale": pale }}>
    <span className="art-orbit one" /><span className="art-orbit two" /><span className="art-orbit three" />
    <span className="art-star">✦</span><span className="art-small">✧</span>
  </div>;
}

export default function Studio() {
  const [brief, setBrief] = useState(SAMPLE_BRIEF);
  const [spot, setSpot] = useState(() => createSpot(SAMPLE_BRIEF));
  const [time, setTime] = useState(1.5);
  const [playing, setPlaying] = useState(false);
  const [music, setMusic] = useState(true);
  const [images, setImages] = useState([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState(null);
  const canvas = useRef(null), clock = useRef(1.5), audio = useRef(null), stopMusic = useRef(null), abort = useRef(null);
  const duration = totalDuration(spot.scenes);
  const active = sceneAt(spot.scenes, time).index;

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = JSON.parse(localStorage.getItem("adgen-motion-spot") || "null");
        if (saved?.brief?.name && saved?.spot?.mode && saved.spot.scenes?.length) {
          setBrief(saved.brief); setSpot(saved.spot);
        }
      } catch { /* Start with the sample if storage is unavailable. */ }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) try { localStorage.setItem("adgen-motion-spot", JSON.stringify({ brief, spot })); } catch { /* Storage can be full. */ }
  }, [brief, spot, ready]);
  useEffect(() => {
    let live = true;
    loadCampaignImages(spot).then(result => { if (live) setImages(result); });
    return () => { live = false; };
  }, [spot]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawCampaign(ctx, spot, time, 1280, 720, images);
  }, [spot, time, images]);
  useEffect(() => {
    if (!playing) return;
    let frame, last = 0;
    const start = performance.now() - clock.current * 1000;
    const tick = now => {
      const t = (now - start) / 1000;
      if (t >= duration) { clock.current = 0; setTime(0); setPlaying(false); return; }
      if (now - last > 32) { clock.current = t; setTime(t); last = now; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);
  useEffect(() => {
    if (!playing || !music || !audio.current) return;
    const stop = composeMusic(audio.current, audio.current.destination, spot.template, duration - clock.current);
    stopMusic.current = stop;
    return () => { stop(); stopMusic.current = null; };
  }, [playing, music, spot.template, duration]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => () => { if (audio.current) audio.current.close(); }, []);

  function play() {
    if (!playing && music) {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!audio.current && Audio) audio.current = new Audio();
        audio.current?.resume();
      } catch { setNotice("Audio playback is unavailable in this browser."); }
    }
    setPlaying(!playing);
  }
  function seek(t) { setPlaying(false); clock.current = t; setTime(t); }
  function generate(e) {
    e.preventDefault();
    try {
      const next = createSpot(brief);
      setSpot(next); seek(0); setNotice("Your motion video is ready to preview.");
    } catch (error) { setNotice(error.message); }
  }
  async function upload(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setNotice("Choose an image file."); return; }
    try {
      const bitmap = await createImageBitmap(file);
      const c = document.createElement("canvas"), scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
      c.width = Math.round(bitmap.width * scale); c.height = Math.round(bitmap.height * scale);
      c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close();
      setBrief(b => ({ ...b, photo: c.toDataURL("image/jpeg", .8) }));
    } catch { setNotice("This image could not be opened."); }
  }
  async function saveVideo() {
    setPlaying(false); setProgress(0);
    const controller = new AbortController(); abort.current = controller;
    try {
      const { blob, extension } = await exportCampaign(spot, setProgress, controller.signal);
      downloadFile(blob, spot.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "." + extension);
      setNotice("Your video has been downloaded.");
    } catch (error) { setNotice(error.message); }
    finally { setProgress(null); abort.current = null; }
  }
  const field = (name, value) => setBrief(b => ({ ...b, [name]: value }));
  const chosen = TEMPLATES.find(t => t.id === spot.template) || TEMPLATES[0];

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand-lockup"><span className="mark"><Icon name="spark" size={25} /></span><span>AdGen <b>Studio</b></span></div>
      <span className="header-tag">Motion creator</span>
      <span className="workspace-label"><span className="status-dot" /> Studio online</span>
    </header>
    <main className="workspace">
      <div className="heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> MOTION WORKSPACE</div>
          <h1>Create a motion story</h1><p>Make a personal spotlight or product promo in minutes.</p></div>
        <button className="button primary" onClick={saveVideo} disabled={progress !== null}><Icon name="download" /> Export video</button>
      </div>
      <div className="studio-grid">
        <section className="brief-card">
          <div className="section-title"><span className="section-icon"><Icon name="spark" /></span><h2>Video details</h2></div>
          <p className="card-description">Choose your video type and fill in the details.</p>
          <form onSubmit={generate}>
            <div className="mode-picker">
              {["personal", "product"].map(mode => <button key={mode} type="button" aria-pressed={brief.mode === mode}
                className={brief.mode === mode ? "active" : ""} onClick={() => field("mode", mode)}>
                <Icon name={mode === "personal" ? "person" : "box"} />{mode === "personal" ? "Personal" : "Product"}</button>)}
            </div>
            <label htmlFor="name">{brief.mode === "personal" ? "Your name" : "Product name"}</label>
            <input id="name" value={brief.name} maxLength={50} required onChange={e => field("name", e.target.value)} />
            <label htmlFor="role">{brief.mode === "personal" ? "Your role or title" : "Product category or benefit"}</label>
            <input id="role" value={brief.role} maxLength={65} required onChange={e => field("role", e.target.value)} />
            <label htmlFor="description">Short description</label>
            <textarea id="description" rows="3" maxLength={160} value={brief.description} required onChange={e => field("description", e.target.value)} />
            <label htmlFor="highlight">Highlights <span className="optional">optional</span></label>
            <input id="highlight" value={brief.highlight} maxLength={90} onChange={e => field("highlight", e.target.value)} />
            <label htmlFor="cta">Closing message <span className="optional">optional</span></label>
            <input id="cta" value={brief.cta} maxLength={60} onChange={e => field("cta", e.target.value)} />
            <label className="upload-label"><Icon name="upload" size={16} /> Add a photo or product image
              <input type="file" accept="image/*" onChange={e => upload(e.target.files?.[0])} /></label>
            {brief.photo && <button type="button" className="text-button" onClick={() => field("photo", "")}>Remove image</button>}
            <button type="submit" className="button primary generate"><Icon name="spark" /> Generate video</button>
          </form>
        </section>
        <div className="preview-column">
          <section className="preview-card">
            <div className="card-head"><div className="section-title"><span className="section-icon"><Icon name="film" /></span><h2>Motion preview</h2></div>
              <span className="ratio">16:9 · 720p</span></div>
            <div className="screen"><canvas ref={canvas} width="1280" height="720" aria-label="Motion video preview" /></div>
            <div className="transport">
              <button className="play-button" aria-label={playing ? "Pause" : "Play"} onClick={play}><Icon name={playing ? "pause" : "play"} size={18} /></button>
              <span className="time-label">{formatTime(time)}</span>
              <input className="scrubber" type="range" min="0" max={duration - .01} step=".1" value={time} aria-label="Preview position"
                style={{ "--played": time / duration * 100 + "%" }} onChange={e => seek(Number(e.target.value))} />
              <span className="time-label muted">{formatTime(duration)}</span>
              <button className={"icon-button " + (music ? "music-on" : "")} aria-label={music ? "Mute music" : "Enable music"} onClick={() => setMusic(!music)}><Icon name="music" /></button>
            </div>
          </section>
          <section className="templates-panel">
            <div className="story-head"><div className="section-title"><span className="section-icon"><Icon name="spark" /></span><h2>Motion templates</h2></div></div>
            <p className="card-description">Select a style, then generate your video.</p>
            <div className="template-grid">{TEMPLATES.map(t => <button type="button" key={t.id}
              className={"template-card " + (brief.template === t.id ? "selected" : "")} aria-pressed={brief.template === t.id}
              onClick={() => { field("template", t.id); setSpot(s => ({ ...s, template: t.id })); }}>
              <TemplateArt template={t} /><strong>{t.name}</strong><small>{t.label}</small>
            </button>)}</div>
          </section>
        </div>
      </div>
      <section className="storyboard">
        <div className="story-head"><div className="section-title"><span className="section-icon"><Icon name="film" /></span><h2>Scene timeline</h2></div>
          <span className="story-meta">{spot.scenes.length} scenes · {duration}s</span></div>
        <div className="scene-grid">{spot.scenes.map((s, i) => <button key={i} className={"scene-tile " + (active === i ? "selected" : "")}
          onClick={() => seek(sceneStart(spot.scenes, i) + .8)}>
          <div className="scene-image" style={{ background: "linear-gradient(135deg," + chosen.colors.slice(0, 3).join(",") + ")" }}><span>{String(i + 1).padStart(2, "0")}</span><i>✦</i></div>
          <div className="scene-name">{s.title}<small>{s.duration}s</small></div></button>)}</div>
        <div className="narration-editor"><label htmlFor="caption">Edit scene text</label>
          <textarea id="caption" rows="2" maxLength="160" value={spot.scenes[active].caption}
            onChange={e => setSpot(s => ({ ...s, scenes: s.scenes.map((v, i) => i === active ? { ...v, caption: e.target.value } : v) }))} /></div>
      </section>
      <footer className="footer"><span>AdGen Studio · Motion creator</span><button onClick={() => { setBrief(SAMPLE_BRIEF); setSpot(createSpot(SAMPLE_BRIEF)); seek(1.5); setNotice("Sample restored."); }}><Icon name="reset" size={15} /> Restore sample</button></footer>
    </main>
    {notice && <div className="toast" role="status">{notice}</div>}
    {progress !== null && <div className="overlay"><div className="dialog" role="dialog" aria-modal="true">
      <h2>Rendering your video</h2><p>Keep this tab open while the video records.</p>
      <div className="progress-track"><span style={{ width: progress + "%" }} /></div><div className="progress-label">{progress}% complete</div>
      <button className="button secondary" onClick={() => abort.current?.abort()}>Cancel export</button>
    </div></div>}
  </div>;
}
