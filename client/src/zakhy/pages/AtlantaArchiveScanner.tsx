import { useEffect, useRef, useState } from "react";

declare global { interface Window { cv: any; } }

const ARCHIVES = [
  { id: "rod-tracy", name: "Rod & Tracy", subtitle: "Herndon Homes · Burgundy", image: "/money-bosses/targets/rod-tracy.jpg", color: "#782b3a", copy: "A tribute to Rod and Tracy, and the community of Herndon Homes. The original photograph is the inspiration for the burgundy Atlanta Archives garment." },
  { id: "tony-tripp", name: "Tony Tripp", subtitle: "Dark Green", image: "/money-bosses/targets/tony-tripp.jpg", color: "#3a5949", copy: "The dark green Atlanta Archives garment pays tribute to Tony Tripp. A piece of the collection dedicated to preserving Atlanta's cultural memories." },
  { id: "cal-pack", name: "Cal Pack", subtitle: "Navy", image: "/money-bosses/targets/cal-pack.jpg", color: "#334763", copy: "The navy Atlanta Archives garment pays tribute to Cal Pack. The photograph is part of the Money Bosses celebration of the people who came before us." },
] as const;

type Archive = typeof ARCHIVES[number];
type Target = { archive: Archive; descriptors: any[] };
const STORY = "/zakhybuildsai/portfolio/story-of-atlanta";

let enginePromise: Promise<any> | undefined;
function loadEngine(): Promise<any> {
  if (window.cv?.ORB) return Promise.resolve(window.cv);
  if (enginePromise) return enginePromise;
  enginePromise = new Promise<any>((resolve, reject) => {
    const start = Date.now();
    const script = document.querySelector("script[data-mb-opencv]") || document.createElement("script");
    const timer = window.setInterval(() => {
      if (window.cv?.ORB) { window.clearInterval(timer); resolve(window.cv); }
      else if (Date.now() - start > 20000) {
        window.clearInterval(timer); reject(new Error("Scanner unavailable. You can still explore the archives below."));
      }
    }, 100);
    if (!script.parentNode) {
      (script as HTMLScriptElement).src = "https://docs.opencv.org/4.x/opencv.js";
      (script as HTMLScriptElement).async = true;
      script.setAttribute("data-mb-opencv", "1");
      script.addEventListener("error", () => { window.clearInterval(timer); reject(new Error("Scanner unavailable. You can still explore the archives below.")); }, { once: true });
      document.head.appendChild(script);
    }
  }).catch((error) => { enginePromise = undefined; throw error; });
  return enginePromise;
}

async function loadArtwork(cv: any, archive: Archive): Promise<Target> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = archive.image;
  });
  const canvas = document.createElement("canvas");
  const descriptors: any[] = [];
  try {
    for (const side of [350, 550, 850]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const mat = cv.imread(canvas), gray = new cv.Mat(), mask = new cv.Mat();
      const kp = new cv.KeyPointVector(), des = new cv.Mat(), orb = new cv.ORB(1500);
      let retained = false;
      try {
        cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
        orb.detectAndCompute(gray, mask, kp, des);
        if (!des.empty()) { descriptors.push(des); retained = true; }
      } finally {
        if (!retained) des.delete();
        mat.delete(); gray.delete(); mask.delete(); kp.delete(); orb.delete();
      }
    }
    if (!descriptors.length) throw new Error("No usable artwork features");
    return { archive, descriptors };
  } catch (e) {
    descriptors.forEach(d => d.delete());
    throw e;
  }
}

function rankFrame(cv: any, canvas: HTMLCanvasElement, targets: Target[]) {
  const frame = cv.imread(canvas), gray = new cv.Mat(), mask = new cv.Mat();
  const orb = new cv.ORB(1500), kp = new cv.KeyPointVector(), des = new cv.Mat();
  try {
    cv.cvtColor(frame, gray, cv.COLOR_RGBA2GRAY);
    orb.detectAndCompute(gray, mask, kp, des);
    if (des.empty() || des.rows < 2) return [];
    const matcher = new cv.BFMatcher(cv.NORM_HAMMING, false);
    try {
      return targets.map(target => {
        let best = 0;
        for (const reference of target.descriptors) {
          const matches = new cv.DMatchVectorVector();
          let good = 0;
          try {
            matcher.knnMatch(reference, des, matches, 2);
            for (let i = 0; i < matches.size(); i++) {
              const pair = matches.get(i);
              try {
                if (pair.size() >= 2) {
                  const a = pair.get(0), b = pair.get(1);
                  if (a.distance < 0.72 * b.distance && a.distance < 72) good++;
                }
              } finally { pair.delete(); }
            }
            best = Math.max(best, good);
          } finally { matches.delete(); }
        }
        return { archive: target.archive, good: best };
      });
    } finally { matcher.delete(); }
  } finally { frame.delete(); gray.delete(); mask.delete(); kp.delete(); des.delete(); orb.delete(); }
}

const buttonStyle = { display: "inline-block", background: "#f3e8d4", color: "#15110e", border: 0, padding: "15px 22px", fontWeight: 800, fontSize: 14, textDecoration: "none", cursor: "pointer" } as const;

export default function AtlantaArchiveScanner() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const refs = useRef<Target[]>([]);
  const mounted = useRef(false);
  const cameraAttempt = useRef(0);
  const last = useRef({ id: "", count: 0 });
  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [engine, setEngine] = useState<any>(null);
  const [ready, setReady] = useState(0);
  const [status, setStatus] = useState("Preparing the archive scanner…");
  const [selection, setSelection] = useState<Archive | null>(null);
  const [recognized, setRecognized] = useState(false);

  function stopCamera() {
    cameraAttempt.current++;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    last.current = { id: "", count: 0 };
    setCameraOn(false);
    setStarting(false);
  }

  useEffect(() => {
    let cancelled = false;
    mounted.current = true;
    loadEngine().then(async cv => {
      const loaded = await Promise.all(ARCHIVES.map(a => loadArtwork(cv, a).catch(() => null)));
      const valid = loaded.filter((t): t is Target => t !== null);
      if (cancelled) { valid.forEach(t => t.descriptors.forEach(d => d.delete())); return; }
      refs.current = valid;
      setEngine(cv);
      setReady(valid.length);
      setStatus(valid.length === ARCHIVES.length ? "Point your camera at the artwork on your garment." : "Image recognition is not available yet. Explore the archives below.");
    }).catch(e => { if (!cancelled) setStatus(e.message); });
    return () => {
      cancelled = true;
      mounted.current = false;
      cameraAttempt.current++;
      stream.current?.getTracks().forEach(t => t.stop());
      stream.current = null;
      refs.current.forEach(t => t.descriptors.forEach(d => d.delete()));
      refs.current = [];
    };
  }, []);

  async function startCamera() {
    if (ready !== ARCHIVES.length || starting || cameraOn) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Camera unavailable. Try Safari or Chrome, or choose an archive below."); return;
    }
    const attempt = ++cameraAttempt.current;
    setStarting(true); setSelection(null); setRecognized(false);
    let next: MediaStream | undefined;
    try {
      try { next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false }); }
      catch (e: any) {
        if (e?.name === "NotAllowedError") throw e;
        next = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!mounted.current || attempt !== cameraAttempt.current || !video.current) { next.getTracks().forEach(t => t.stop()); return; }
      stream.current = next;
      video.current.srcObject = next;
      await video.current.play();
      if (!mounted.current || attempt !== cameraAttempt.current) { next.getTracks().forEach(t => t.stop()); return; }
      setCameraOn(true); setStatus("Move close enough for the printed photo to fill the guide. Hold steady.");
    } catch {
      next?.getTracks().forEach(t => t.stop());
      if (mounted.current && attempt === cameraAttempt.current) {
        stopCamera(); setStatus("Camera could not start. Allow camera access, or choose a story below.");
      }
    } finally { if (mounted.current && attempt === cameraAttempt.current) setStarting(false); }
  }

  useEffect(() => {
    if (!engine || !cameraOn) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const timer = window.setInterval(() => {
      const v = video.current;
      if (!v || v.readyState < 2 || !v.videoWidth) return;
      try {
        const results = new Map<string, { archive: Archive; good: number }>();
        // Check the whole frame and two centered regions at usable resolution.
        // A near match never bypasses the margin or consecutive-frame guards.
        for (const fraction of [1, .7, .5]) {
          const w = Math.round(v.videoWidth * fraction), h = Math.round(v.videoHeight * fraction);
          const x = Math.round((v.videoWidth - w) / 2), y = Math.round((v.videoHeight - h) / 2);
          canvas.width = 640;
          canvas.height = Math.max(1, Math.round(640 * h / w));
          ctx.drawImage(v, x, y, w, h, 0, 0, canvas.width, canvas.height);
          for (const candidate of rankFrame(engine, canvas, refs.current)) {
            if (candidate.good > (results.get(candidate.archive.id)?.good ?? -1)) results.set(candidate.archive.id, candidate);
          }
        }
        const ranked = [...results.values()].sort((a,b) => b.good - a.good);
        const best = ranked[0], second = ranked[1]?.good ?? 0;
        if (!best || best.good < 20 || best.good < second * 1.35 || best.good - second < 6) {
          last.current = { id: "", count: 0 };
          return;
        }
        last.current = { id: best.archive.id, count: last.current.id === best.archive.id ? last.current.count + 1 : 1 };
        if (last.current.count >= 2) {
          stopCamera(); setSelection(best.archive); setRecognized(true); setStatus("Archive unlocked.");
        }
      } catch { stopCamera(); setStatus("Scanner stopped. You can still choose an archive below."); }
    }, 1100);
    return () => window.clearInterval(timer);
  }, [engine, cameraOn]);

  function openStory(archive: Archive) { stopCamera(); setSelection(archive); setRecognized(false); }

  return (
    <main style={{ minHeight: "100vh", background: "#11100e", color: "#f3e8d4", fontFamily: "Arial, sans-serif", padding: "30px 18px 60px" }}>
      <div style={{ maxWidth: 680, margin: "auto" }}>
        <header style={{ textAlign: "center", padding: "22px 0 30px" }}>
          <img src="/money-bosses/official-wordmark.png" alt="Money Bosses" style={{ width: "min(82%, 300px)", height: "auto", display: "block", margin: "0 auto 24px" }} />
          <h1 style={{ fontSize: "clamp(38px, 8vw, 68px)", lineHeight: .95, margin: "16px 0", letterSpacing: -2 }}>WEAR THE<br/>STORY.</h1>
          <p style={{ letterSpacing: 2, fontSize: 12 }}>ATLANTA ARCHIVES · A TRIBUTE TO OUR OGs</p>
        </header>
        <section aria-label="Garment scanner" style={{ border: "1px solid #4a433a", padding: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 24 }}>Unlock the archive</h2>
          <p>Scan the photograph on your Money Bosses garment. No app download required.</p>
          <div style={{ position: "relative", background: "#211e19", display: cameraOn || starting ? "block" : "none" }}>
            <video ref={video} muted playsInline style={{ width: "100%", display: "block", maxHeight: 440, objectFit: "contain" }} />
            <div aria-hidden="true" style={{ position: "absolute", inset: "10%", border: "2px solid #f3e8d4", pointerEvents: "none" }} />
          </div>
          {cameraOn || starting ? <button style={buttonStyle} onClick={stopCamera}>STOP CAMERA</button> : <button style={{ ...buttonStyle, opacity: ready === ARCHIVES.length ? 1 : .5 }} onClick={startCamera} disabled={ready !== ARCHIVES.length}>SCAN GARMENT</button>}
          <p role="status" style={{ fontSize: 14, lineHeight: 1.5 }}>{status}</p>
          <p style={{ fontSize: 12, color: "#c7b9a8" }}>Recognition runs on your device. Camera images are not sent to an AI service.</p>
        </section>

        {selection && <section aria-live="polite" style={{ marginTop: 24, borderTop: "4px solid " + selection.color, padding: 20, background: "#25211c" }}>
          <div style={{ letterSpacing: 2, fontSize: 12, color: "#e0c69c" }}>{recognized ? "ARCHIVE UNLOCKED" : "ATLANTA ARCHIVES"}</div>
          <h2 style={{ fontSize: 36, margin: "12px 0 5px" }}>{selection.name}</h2>
          <p style={{ fontSize: 14 }}>{selection.subtitle}</p>
          <img src={selection.image} alt={selection.name + " archival photograph"} style={{ display: "block", width: "100%", maxHeight: 540, objectFit: "contain", background: "#11100e", margin: "18px 0" }} />
          <p style={{ lineHeight: 1.6 }}>{selection.copy}</p>
          <a style={buttonStyle} href={STORY}>EXPLORE THE STORY OF ATLANTA</a>
          <button style={{ ...buttonStyle, background: "transparent", color: "#f3e8d4", marginTop: 12 }} onClick={() => { setSelection(null); setRecognized(false); }}>BACK TO ARCHIVES</button>
        </section>}

        <section aria-label="Browse the collection" style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 22 }}>The collection</h2>
          <p style={{ fontSize: 14 }}>No garment yet? Discover the stories.</p>
          <div style={{ display: "grid", gap: 10 }}>
            {ARCHIVES.map(archive => <button key={archive.id} onClick={() => openStory(archive)} style={{ background: "#201d18", color: "#f3e8d4", border: "1px solid #4a433a", borderLeft: "5px solid " + archive.color, padding: "18px 16px", textAlign: "left", cursor: "pointer" }}>
              <span style={{ display: "block", fontSize: 20, fontWeight: 800 }}>{archive.name} ↗</span>
              <span style={{ display: "block", fontSize: 13, marginTop: 6 }}>{archive.subtitle}</span>
            </button>)}
          </div>
        </section>
        <section aria-label="Culture Club" style={{ marginTop: 32, border: "1px solid #4a433a", padding: 20 }}>
          <div style={{ letterSpacing: 2, fontSize: 12, color: "#e0c69c" }}>MONEY BOSSES / CULTURE CLUB</div>
          <h2 style={{ fontSize: 26 }}>THE BRAND YOU WEAR.<br/>THE WORLD YOU BELONG TO.</h2>
          <p>Discover stories, private updates and early collection previews. Email signup is separate from verified premium membership.</p>
          <a style={buttonStyle} href="https://moneybossesatl.com/#culture-club">EXPLORE CULTURE CLUB ↗</a>
        </section>
        <footer style={{ marginTop: 32, textAlign: "center", fontSize: 13 }}>
          <a href="https://moneybossesatl.com" style={{ color: "#f3e8d4" }}>Visit Money Bosses</a>
        </footer>
      </div>
    </main>
  );
}
