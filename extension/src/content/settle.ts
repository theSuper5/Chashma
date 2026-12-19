// Step 1 of the pipeline: wait until the page stops changing.
// Many portals keep building the page after "load" (menus, tabs, late scripts).
// We resolve once the DOM has been quiet for `quietMs`, or after `maxMs` at most.

export function waitForSettle(quietMs = 500, maxMs = 5000): Promise<void> {
  return new Promise((resolve) => {
    let quietTimer: ReturnType<typeof setTimeout>;
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearTimeout(quietTimer);
      clearTimeout(maxTimer);
      resolve();
    };

    const restartQuietTimer = () => {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(finish, quietMs);
    };

    const observer = new MutationObserver(restartQuietTimer);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    const maxTimer = setTimeout(finish, maxMs);
    restartQuietTimer();
  });
}
