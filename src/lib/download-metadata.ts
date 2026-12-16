const mimeExtensions: Record<string, string> = {
  'application/pdf': '.pdf', 'application/zip': '.zip', 'application/json': '.json',
  'text/plain': '.txt', 'text/html': '.html', 'text/csv': '.csv',
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'application/octet-stream': '.bin',
};

function safeName(value: string) {
  return value.trim().replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '').slice(0, 120);
}

function urlName(url: string) {
  try {
    const parsed = new URL(url);
    const raw = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || 'download');
    return safeName(raw) || 'download';
  } catch { return 'download'; }
}

function dispositionName(disposition: string) {
  const encoded = disposition.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i)?.[1]?.trim().replace(/^"|"$/g, '');
  if (encoded) { try { return decodeURIComponent(encoded); } catch { return encoded; } }
  return disposition.match(/filename\s*=\s*"([^"]+)"/i)?.[1] ?? disposition.match(/filename\s*=\s*([^;]+)/i)?.[1]?.trim() ?? '';
}

export function inferDownloadMetadata(url: string, contentType = '', contentDisposition = '', hint = '', now = Date.now()) {
  const mime = contentType.split(';')[0].trim().toLowerCase();
  let name = safeName(dispositionName(contentDisposition));
  if (!name) name = safeName(hint);
  if (!name || /^(download|file)$/i.test(name)) {
    try {
      const parsed = new URL(url);
      const queryName = ['filename', 'file', 'name', 'title', 'download'].map((key) => parsed.searchParams.get(key)).find(Boolean) ?? '';
      name = safeName(queryName) || urlName(url);
    } catch { name = urlName(url); }
  }
  const dot = name.lastIndexOf('.');
  let extension = dot > 0 ? name.slice(dot) : '';
  if (!extension) extension = mimeExtensions[mime] ?? '.bin';
  if (!name.toLowerCase().endsWith(extension.toLowerCase())) name += extension;
  if (/^download(?:\.[a-z0-9]+)?$/i.test(name)) name = `download-${now}${extension}`;
  return { name, extension, mime };
}
