export const canNativeSharePdfFile = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    const probe = new File(['%PDF-1.4'], 'invoice.pdf', { type: 'application/pdf' });
    return Boolean(nav.canShare({ files: [probe] }));
  } catch {
    return false;
  }
};

/**
 * Shares ONLY the PDF File via the OS native share sheet (no caption/text),
 * preserving user activation when invoked directly inside a click handler.
 */
export const sharePdfFileDirectly = async (
  file: File,
): Promise<'shared' | 'cancelled' | 'unsupported'> => {
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };
  if (typeof nav.share !== 'function') return 'unsupported';
  try {
    if (typeof nav.canShare === 'function' && !nav.canShare({ files: [file] })) {
      return 'unsupported';
    }
    await nav.share({ files: [file] });
    return 'shared';
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
};

export const triggerPdfDownload = (blob: Blob, fileName: string) => {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
};
