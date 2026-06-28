export function toAbsolute(url: string, base: string): string {
  const u = url.trim();
  if (!u) return url;
  if (u.startsWith("#") || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("about:")) return u;
  try {
    return new URL(u, base).href;
  } catch {
    return url;
  }
}

export function absolutizeSrcset(srcset: string, base: string): string {
  return srcset
    .split(",")
    .map((part) => {
      const seg = part.trim();
      if (!seg) return "";
      const [url, ...descriptors] = seg.split(/\s+/);
      return [toAbsolute(url ?? "", base), ...descriptors].join(" ");
    })
    .filter(Boolean)
    .join(", ");
}

export function absolutizeCssUrls(cssText: string, base: string): string {
  return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (_m, quote, url) => {
    return `url(${quote}${toAbsolute(url, base)}${quote})`;
  });
}
