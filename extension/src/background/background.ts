// Background service worker.
// - Receives each page's report, stores it per tab, and shows the problems left on the icon.
// - Talks to the shared fix library (the backend). Network calls happen here, not in the
//   page, because pages are often https and the library runs on http://localhost:
//   the page would block that, the extension's own worker is allowed (host_permissions).
// - AI labelling (Stage 4): takes one screenshot of the visible tab, crops each unlabelled
//   element, blacks out form fields, and sends the small images to the library's /label.
// - Keyboard shortcuts: Alt+Shift+U (fixes off/on), Alt+Shift+R (report the fix on the
//   focused element).
import type { AiItem, AiResult, LibraryRequest, ReportMessage, ToggleMessage } from "../shared/types";

const key = (tabId: number) => `report:${tabId}`;
const DEFAULT_LIBRARY_URL = __LIBRARY_URL__; // set at build time: localhost for development, the live server in releases
/** Upper limit for one library call. The page itself stops waiting sooner (content/library.ts). */
const TIMEOUT_MS = 10000;

async function libraryUrl(): Promise<string> {
  const { libraryUrl } = await chrome.storage.local.get("libraryUrl");
  return (typeof libraryUrl === "string" && libraryUrl) || DEFAULT_LIBRARY_URL;
}

async function callLibrary(path: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${await libraryUrl()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw Object.assign(new Error(`library answered ${res.status}`), { status: res.status });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- AI labelling ----------

const AI_TIMEOUT_MS = 20000;
const MAX_CROP = 384; // px; larger crops are scaled down to keep requests small
let lastCapture = 0;

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Crop one element out of the screenshot and black out form fields near it. */
async function cropItem(shot: ImageBitmap, item: AiItem, dpr: number): Promise<string> {
  const sx = Math.max(0, Math.round(item.rect.x * dpr));
  const sy = Math.max(0, Math.round(item.rect.y * dpr));
  const sw = Math.min(shot.width - sx, Math.round(item.rect.width * dpr));
  const sh = Math.min(shot.height - sy, Math.round(item.rect.height * dpr));
  const scale = Math.min(1, MAX_CROP / Math.max(sw, sh));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(sw * scale)), Math.max(1, Math.round(sh * scale)));
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(shot, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (const m of item.masks) {
    ctx.fillRect(((m.x - item.rect.x) * dpr) * scale, ((m.y - item.rect.y) * dpr) * scale, m.width * dpr * scale, m.height * dpr * scale);
  }
  return blobToBase64(await canvas.convertToBlob({ type: "image/png" }));
}

async function labelWithAi(req: Extract<LibraryRequest, { type: "chashma/ai-label" }>, windowId: number): Promise<AiResult[]> {
  // Chrome allows about two screenshots per second.
  const wait = lastCapture + 600 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCapture = Date.now();
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  const shot = await createImageBitmap(await (await fetch(dataUrl)).blob());

  const results: AiResult[] = [];
  for (const item of req.items) {
    try {
      const image = await cropItem(shot, item, req.dpr);
      const body = { pattern: req.pattern, fingerprint: req.fingerprint, ...item.request, image };
      results.push((await callLibrary("/label", { method: "POST", body: JSON.stringify(body) }, AI_TIMEOUT_MS)) as AiResult);
    } catch (err) {
      const status = (err as { status?: number }).status;
      results.push({ fix: null, error: status === 503 ? "ai-off" : "failed" });
      if (status === 503) break; // AI is off on the server: don't try the rest
    }
  }
  while (results.length < req.items.length) results.push({ fix: null, error: "ai-off" });
  return results;
}

async function handleLibrary(req: LibraryRequest, windowId?: number): Promise<unknown> {
  switch (req.type) {
    case "chashma/lib-health":
      return { ai: await callLibrary("/ai") };
    case "chashma/ai-label":
      if (windowId === undefined) throw new Error("no window");
      return labelWithAi(req, windowId);
    case "chashma/lib-get": {
      const q = new URLSearchParams({ pattern: req.pattern, fingerprint: req.fingerprint });
      return callLibrary(`/fixes?${q}`);
    }
    case "chashma/lib-submit":
      return callLibrary("/fixes", {
        method: "POST",
        body: JSON.stringify({ pattern: req.pattern, fingerprint: req.fingerprint, fixes: req.fixes }),
      });
    case "chashma/lib-report":
      return callLibrary(`/fixes/${req.id}/report`, { method: "POST" });
  }
}

chrome.runtime.onMessage.addListener((message: ReportMessage | LibraryRequest, sender, sendResponse) => {
  if (message?.type === "chashma/report") {
    if (sender.tab?.id === undefined) return;
    const tabId = sender.tab.id;
    const { report } = message;
    // Badge = problems still left for the user right now.
    const left = report.fixesEnabled ? report.issuesAfter.length : report.issues.length;
    chrome.storage.session.set({ [key(tabId)]: report });
    chrome.action.setBadgeText({ tabId, text: left > 99 ? "99+" : String(left) });
    chrome.action.setBadgeBackgroundColor({ tabId, color: left > 0 ? "#B3261E" : "#1E7B34" });
    return;
  }
  if (typeof message?.type === "string" && (message.type.startsWith("chashma/lib-") || message.type === "chashma/ai-label")) {
    handleLibrary(message as LibraryRequest, sender.tab?.windowId)
      .then((data) => sendResponse({ ok: true, data }))
      .catch(() => sendResponse({ ok: false }));
    return true; // keep the channel open for the async answer
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  const message: ToggleMessage | { type: "chashma/report-focused" } | null =
    command === "toggle-fixes" ? { type: "chashma/toggle" } : command === "report-fix" ? { type: "chashma/report-focused" } : null;
  if (!message) return;
  try {
    await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    // Chashma is not running on this page (for example chrome:// pages).
  }
});

// First install: open the welcome page, which explains Chashma and its shortcuts.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
    void chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  }
});

// Wake the fix library while a page is still loading. The server is "serverless": after a quiet
// spell its first request is slow (a cold start). A cheap /health call now means the real lookup,
// a second or so later, finds it awake. At most once a minute.
let lastWake = 0;
function wakeLibrary(): void {
  if (Date.now() - lastWake < 60_000) return;
  lastWake = Date.now();
  void callLibrary("/health").catch(() => {});
}
chrome.runtime.onStartup.addListener(wakeLibrary);

// When a tab starts loading a new page, forget the old report.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading") {
    wakeLibrary();
    chrome.storage.session.remove(key(tabId));
    chrome.action.setBadgeText({ tabId, text: "" });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(key(tabId));
});
