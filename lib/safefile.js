// Files from schools (and uploads) are shown from this site's own address, so a file that a browser would run as a
// page (HTML, SVG with scripts, XML…) must never be shown inline: it could act as the signed-in person.
// Images, video, audio and PDF are shown inline; everything else is downloaded. Every file response also tells the
// browser not to guess the type and runs it in a sandbox with no scripts.
const INLINE = /^(image\/(jpeg|png|gif|webp|heic|heif|avif|bmp)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/i;
export function safeType(type) { const t = String(type || "").split(";")[0].trim().toLowerCase(); return INLINE.test(t) ? t : t === "image/svg+xml" ? t : null; }
export function fileHeaders(type, name, extra = {}) {
  const t = safeType(type);
  const h = { "x-content-type-options": "nosniff", ...extra };
  if (!t) { h["content-type"] = "application/octet-stream"; h["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(name || "file")}`; }
  else h["content-type"] = t;
  // PDFs open in the browser's own viewer, which a sandbox would block; anything else gets no scripts at all
  if (t !== "application/pdf") h["content-security-policy"] = "default-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'unsafe-inline'; sandbox";
  return h;
}
