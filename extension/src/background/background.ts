// Background service worker.
// Receives each page's report, stores it per tab, and shows the issue count
// on the toolbar icon. In later stages this is also where screenshots are taken
// and the backend is called.
import type { ReportMessage } from "../shared/types";

const key = (tabId: number) => `report:${tabId}`;

chrome.runtime.onMessage.addListener((message: ReportMessage, sender) => {
  if (message?.type !== "chashma/report" || sender.tab?.id === undefined) return;
  const tabId = sender.tab.id;
  const count = message.report.issues.length;

  chrome.storage.session.set({ [key(tabId)]: message.report });
  chrome.action.setBadgeText({ tabId, text: count > 99 ? "99+" : String(count) });
  chrome.action.setBadgeBackgroundColor({ tabId, color: count > 0 ? "#B3261E" : "#1E7B34" });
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
