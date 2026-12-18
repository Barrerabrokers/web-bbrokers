// Only embed a canonical Drive file URL. Folder links are not brochures.
export function driveBrochure(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.origin !== "https://drive.google.com" || url.username || url.password) return null;
    const file = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/(?:view|preview|edit))?\/?$/);
    const id = file?.[1] ?? (/^\/(open|uc)$/.test(url.pathname) ? url.searchParams.get("id") : null);
    if (!id || !/^[\w-]+$/.test(id)) return null;
    const key = url.searchParams.get("resourcekey");
    const suffix = key ? "?resourcekey=" + encodeURIComponent(key) : "";
    const base = "https://drive.google.com/file/d/" + id;
    return { view: base + "/view" + suffix, preview: base + "/preview" + suffix };
  } catch {
    return null;
  }
}
