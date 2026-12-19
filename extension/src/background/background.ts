// Background service worker.
// - Receives each page's report, stores it per tab, and shows the problems left on the icon.
// - Talks to the shared fix library (the backend). Network calls happen here, not in the
//   page, because pages are often https and the library runs on http://localhost:
//   the page would block that, the extension's own worker is allowed (host_permissions).
// - Keyboard shortcuts: Alt+Shift+U (fixes off/on), Alt+Shift+R (report the fix on the
//   focused element).
import type { LibraryRequest, ReportMessage, ToggleMessage } from "../shared/types";

const key = (tabId: number) => `report:${tabId}`;
const DEFAULT_LIBRARY_URL = "http://localhost:8000";
const TIMEOUT_MS = 1500;

async function libraryUrl(): Promise<string> {
  const { libraryUrl } = await chrome.storage.local.get("libraryUrl");
  return (typeof libraryUrl === "string" && libraryUrl) || DEFAULT_LIBRARY_URL;
}

async function callLibrary(path: string, init?: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${await libraryUrl()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`library answered ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function handleLibrary(req: LibraryRequest): Promise<unknown> {
  switch (req.type) {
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
  if (typeof message?.type === "string" && message.type.startsWith("chashma/lib-")) {
    handleLibrary(message as LibraryRequest)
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

// When a tab starts loading a new page, forget the old report.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading") {
    chrome.storage.session.remove(key(tabId));
    chrome.action.setBadgeText({ tabId, text: "" });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(key(tabId));
});
