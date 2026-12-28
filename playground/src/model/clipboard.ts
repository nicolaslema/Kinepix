/** Fails, instead of throwing, where there is no clipboard: pages without HTTPS, like a local address. */
export const copyText = (text: string): Promise<void> =>
  navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("There is no clipboard."));
