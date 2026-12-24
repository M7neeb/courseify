const KEY = 'courseify.reloadedAt';

/** Parts of the app load when they are opened. After an update the old ones are gone, so a page that was open since before starts again. */
export function reloadWhenUpdated(): void {
  window.addEventListener('vite:preloadError', (event) => {
    // Without a connection nothing newer can be fetched; whoever asked for the part says so.
    if (!navigator.onLine) return;
    try {
      // Once is enough: without a connection it would go on for ever.
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return;
    }
    event.preventDefault();
    location.reload();
  });
}
