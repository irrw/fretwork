// Share Fretwork with a QR code, plus a one-time install hint for people who
// arrive by scanning one. See DECISIONS.md, "Share Fretwork with a QR code".
import React, { useEffect, useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { X, Share2, Copy, Check } from "lucide-react";

// The QR carries this marker so the app can tell a scanned arrival apart from
// a normal visit, and offer the install hint only to those people.
const ARRIVAL_PARAM = "from";
const ARRIVAL_VALUE = "qr";

// The link for this deployment: production shares the production URL, a
// Vercel preview shares itself (handy for testing on a phone).
export function shareUrl() {
  return `${window.location.origin}/?${ARRIVAL_PARAM}=${ARRIVAL_VALUE}`;
}
export function displayUrl() {
  return window.location.host;
}

// Read once at load, then strip the marker from the address bar, so a later
// Share → Add to Home Screen on iPhone saves the plain URL.
export const arrivedFromQr = (() => {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get(ARRIVAL_PARAM) !== ARRIVAL_VALUE) return false;
    url.searchParams.delete(ARRIVAL_PARAM);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    return true;
  } catch {
    return false;
  }
})();

export function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true // iOS Safari
  );
}

function isIOS() {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support tells them apart.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// Chrome/Android fires this early, often before React mounts, so catch it at
// module load and hand it to whoever asks later.
let deferredInstall = null;
const installListeners = new Set();
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); // keep Chrome's mini-infobar from competing with our hint
  deferredInstall = e;
  installListeners.forEach((fn) => fn(e));
});
window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  installListeners.forEach((fn) => fn(null));
});

function useInstallPrompt() {
  const [prompt, setPrompt] = useState(deferredInstall);
  useEffect(() => {
    installListeners.add(setPrompt);
    return () => installListeners.delete(setPrompt);
  }, []);
  return prompt;
}

// One SVG path for all dark modules, with a 4-module quiet zone (the QR spec's
// minimum) so it scans reliably on any background.
function QrSvg({ text, size }) {
  const { path, dim } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const q = 4;
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (qr.isDark(r, col)) d += `M${col + q} ${r + q}h1v1h-1z`;
      }
    }
    return { path: d, dim: n + 2 * q };
  }, [text]);
  return (
    <svg
      viewBox={`0 0 ${dim} ${dim}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${text}`}
      style={{ display: "block", background: "#FFFFFF", borderRadius: 12 }}
    >
      <path d={path} fill="#000000" />
    </svg>
  );
}

// Full-screen share view. Always black on white, whatever the theme, because
// some scanners struggle with inverted or low-contrast codes.
export function ShareSheet({ colors: c, onClose }) {
  const url = shareUrl();
  const canShare = typeof navigator.share === "function";
  const [copied, setCopied] = useState(false);
  const [vw, setVw] = useState(() => Math.min(window.innerWidth, window.innerHeight));

  useEffect(() => {
    const onResize = () => setVw(Math.min(window.innerWidth, window.innerHeight));
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const share = async () => {
    try {
      await navigator.share({ title: "Fretwork", text: "Fretwork, a scale and fingering visualizer for fretted instruments", url });
    } catch {
      // the user closed the share sheet; nothing to do
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked; the URL is printed on screen anyway
    }
  };

  const qrSize = Math.max(200, Math.min(vw - 64, 360));
  const btn = {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 18px",
    borderRadius: 22,
    border: `1px solid ${c.root}`,
    background: c.root,
    color: c.rootText,
    fontSize: 14,
    fontWeight: 600,
    fontFamily: "'IBM Plex Sans', sans-serif",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share Fretwork"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: c.bg,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        padding: "calc(env(safe-area-inset-top) + 24px) 24px calc(env(safe-area-inset-bottom) + 24px)",
      }}
    >
      <button
        onClick={onClose}
        aria-label="Close"
        style={{
          position: "absolute",
          top: "calc(env(safe-area-inset-top) + 14px)",
          right: 14,
          width: 36,
          height: 36,
          borderRadius: "50%",
          border: `1px solid ${c.panelEdge}`,
          background: "transparent",
          color: c.text,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <X size={18} />
      </button>
      <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, color: c.muted, textAlign: "center" }}>
          Scan to open Fretwork
        </div>
        <QrSvg text={url} size={qrSize} />
        <div
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 17,
            color: c.text,
            letterSpacing: "0.02em",
            textAlign: "center",
            wordBreak: "break-all",
            userSelect: "all",
          }}
        >
          {displayUrl()}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {canShare ? (
            <button onClick={share} style={btn}>
              <Share2 size={16} />
              Share link
            </button>
          ) : (
            <button onClick={copy} style={btn}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : "Copy link"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// iOS's share icon (a box with an arrow), drawn inline so the hint matches
// what's on the person's screen; lucide's Share icon is close but not the same.
function IosShareIcon({ color }) {
  return (
    <svg width="14" height="16" viewBox="0 0 14 18" style={{ verticalAlign: "-2px", margin: "0 2px" }} aria-label="Share">
      <path d="M7 1v11M3.5 4.5 7 1l3.5 3.5M4.5 7.5H2v9h10v-9H9.5" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// One-time card for people who scanned a QR and aren't in the installed app.
// Anchored above the bottom bar, like the option panels.
export function InstallHint({ colors: c, onDone }) {
  const prompt = useInstallPrompt();
  const ios = isIOS();

  const install = async () => {
    if (!prompt) return;
    prompt.prompt();
    try {
      await prompt.userChoice;
    } finally {
      onDone();
    }
  };

  let body;
  if (prompt) body = "Add it to your home screen to use it like an app, even offline.";
  else if (ios)
    body = (
      <>
        Tap <IosShareIcon color={c.text} /> <b>Share</b>, then <b>Add to Home Screen</b>, to use it like an app, even offline.
      </>
    );
  else body = <>Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</>;

  return (
    <div
      role="dialog"
      aria-label="Install Fretwork"
      style={{
        position: "absolute",
        bottom: "calc(100% + 10px)",
        left: 12,
        right: 12,
        maxWidth: 456,
        margin: "0 auto",
        zIndex: 7,
        background: c.panel,
        border: `1px solid ${c.panelEdge}`,
        borderRadius: 14,
        boxShadow: `0 0 20px 3px ${c.glow}`,
        padding: "14px 14px 12px",
        fontFamily: "'IBM Plex Sans', sans-serif",
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 600, color: c.text, marginBottom: 6 }}>Install Fretwork</div>
      <div style={{ fontSize: 13, color: c.text, lineHeight: 1.45, marginBottom: 12 }}>{body}</div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button
          onClick={onDone}
          style={{
            padding: "8px 14px",
            borderRadius: 20,
            border: `1px solid ${c.panelEdge}`,
            background: "transparent",
            color: c.text,
            fontSize: 13,
          }}
        >
          {prompt ? "Not now" : "Got it"}
        </button>
        {prompt && (
          <button
            onClick={install}
            style={{
              padding: "8px 16px",
              borderRadius: 20,
              border: `1px solid ${c.root}`,
              background: c.root,
              color: c.rootText,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Install
          </button>
        )}
      </div>
    </div>
  );
}
