/**
 * Calls `onChange` when `devicePixelRatio` changes: another screen, or the zoom of the page.
 * Returns how to stop. The size in CSS pixels stays the same, so `ResizeObserver` misses it.
 */
export function watchPixelRatio(onChange: () => void): () => void {
  let media: MediaQueryList | undefined;
  const stop = (): void => media?.removeEventListener?.("change", change);
  // The query only tells when the ratio stops being this one, so each change needs a new one
  const watch = (): void => {
    media = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    media?.addEventListener?.("change", change);
  };
  const change = (): void => {
    stop();
    watch();
    onChange();
  };
  watch();
  return stop;
}

export interface MediaWatcher {
  readonly matches: boolean;
  stop(): void;
}

/** Follows a media query. Never matches where `matchMedia` is missing. */
export function watchMedia(query: string, onChange: () => void): MediaWatcher {
  const media = window.matchMedia?.(query);
  media?.addEventListener?.("change", onChange);
  return {
    get matches() {
      return media?.matches ?? false;
    },
    stop: () => media?.removeEventListener?.("change", onChange)
  };
}
