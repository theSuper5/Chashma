// Welcome page: opens once, right after Chashma is installed (see background.ts),
// and from the "How Chashma works" link in the popup.

// AI setting: the same one the popup uses.
const box = document.getElementById("ai-enabled") as HTMLInputElement;
const saved = document.getElementById("ai-saved")!;
chrome.storage.local.get("aiEnabled").then(({ aiEnabled }) => {
  box.checked = aiEnabled !== false;
});
box.addEventListener("change", () => {
  void chrome.storage.local.set({ aiEnabled: box.checked });
  saved.textContent = box.checked ? "AI suggestions are on." : "AI suggestions are off.";
});

// Fix library check, through the background worker (which is allowed to reach it).
const libraryStatus = document.getElementById("library-status")!;
chrome.runtime
  .sendMessage({ type: "chashma/lib-health" })
  .then((reply: { ok: boolean; data?: { ai?: { enabled: boolean } } }) => {
    if (!reply?.ok) {
      libraryStatus.textContent = "The fix library is not reachable right now. Chashma is working on its own.";
      return;
    }
    const ai = reply.data?.ai?.enabled ? "AI suggestions are available." : "AI suggestions are not set up on the library.";
    libraryStatus.textContent = `Connected to the fix library. ${ai}`;
  })
  .catch(() => {
    libraryStatus.textContent = "The fix library is not reachable right now. Chashma is working on its own.";
  });

// Link to the public website, when this build knows its address.
if (__SITE_URL__) {
  (document.getElementById("site-href") as HTMLAnchorElement).href = __SITE_URL__;
  document.getElementById("site-link")!.hidden = false;
}
