export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Hands a generated file to the user. On phones the share sheet is used ("In Dateien sichern",
 * Drive, Mail …) because downloads from an installed PWA are unreliable on iOS; elsewhere,
 * or if sharing fails, the file is downloaded.
 */
export async function saveFile(name: string, content: string, type: string): Promise<SaveResult> {
  const blob = new Blob([content], { type });
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (coarse && typeof navigator.share === 'function' && typeof File === 'function') {
    const file = new File([blob], name, { type });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
        // NotAllowedError etc.: fall back to a download
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}
