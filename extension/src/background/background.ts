// Background service worker.
// - Receives each page's report, stores it per tab, and shows the number of
//   problems left on the toolbar icon.
// - Listens for the keyboard shortcut (Alt+Shift+U) and tells the page to switch
//   its fixes off or on.
import type { ReportMessage, ToggleMessage } from "../shared/types";

const key = (tabId: number) => `report:${tabId}`;

chrome.runtime.onMessage.addListener((message: ReportMessage, sender) => {
  if (message?.type !== "chashma/report" || sender.tab?.id === undefined) return;
  const tabId = sender.tab.id;
  const { report } = message;
  // Badge = problems still left for the user right now.
  const left = report.fixesEnabled ? report.issuesAfter.length : report.issues.length;

  chrome.storage.session.set({ [key(tabId)]: report });
  chrome.action.setBadgeText({ tabId, text: left > 99 ? "99+" : String(left) });
  chrome.action.setBadgeBackgroundColor({ tabId, color: left > 0 ? "#B3261E" : "#1E7B34" });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-fixes") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  const message: ToggleMessage = { type: "chashma/toggle" };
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
