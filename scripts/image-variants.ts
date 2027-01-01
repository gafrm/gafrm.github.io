// Responsive image candidates are optional. Preserve the original PNG src,
// social metadata and image layout, and fall back when derivatives are stale.
const host = "https://www.gabriel-frazer-mckee.com";
const root = "files/image-variants/";
const ownedAttrs = ["srcset", "sizes", "width", "height", "decoding", "fetchpriority", "alt"];
const marker = "data-site-image-attrs";
const bannerStart = "site-responsive-image-start";
const bannerEnd = "site-responsive-image-end";

function attr(tag, name) {
  return tag.match(new RegExp("(?:^|\\s)" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i"))?.[2];
}
function escapeAttr(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}
function removeAttr(tag, name) {
  return tag.replace(new RegExp("\\s+" + name + "\\s*=\\s*([\"'])(.*?)\\1", "gi"), "");
}
function cleanImage(tag) {
  const managed = attr(tag, marker);
  if (!managed) return tag;
  for (const name of managed.split(" ")) {
    if (ownedAttrs.includes(name)) tag = removeAttr(tag, name);
  }
  return removeAttr(tag, marker);
}
function relativeUrl(page, target) {
  return "../".repeat(page.split("/").length - 1) + target;
}
function candidates(page, asset) {
  return asset.variants.map(v => relativeUrl(page, v.path) + " " + v.width + "w").join(", ");
}
function localSource(page, source) {
  try {
    const url = new URL(source, host + "/" + page);
    if (url.origin === host) return decodeURIComponent(url.pathname).replace(/^\//, "");
  } catch (_) { /* Nonlocal/malformed source; leave it alone. */ }
  return "";
}

export function optimizePageImages(html, page, images = {}) {
  if (!html.includes('id="quarto-header"')) return html;
  html = html.replace(/<img\b[^>]*>/gi, original => {
    const tag = cleanImage(original);
    const klass = (attr(tag, "class") || "").split(/\s+/);
    const hero = klass.includes("hero-image");
    const thumb = klass.includes("thumbnail-image");
    if ((!hero && !thumb) || attr(tag, "srcset") !== undefined) return tag;
    const src = attr(tag, "src");
    const asset = src && images[localSource(page, src)];
    const additions = {};
    // An accurate, localized portrait alternative is useful even if WebP is not available.
    if (hero && attr(tag, "alt") === undefined) additions.alt = page.startsWith("fr/") ?
      "Portrait de Gabriel Frazer-McKee" : "Portrait of Gabriel Frazer-McKee";
    if (asset?.variants?.length) {
      additions.srcset = candidates(page, asset);
      if (attr(tag, "sizes") === undefined) additions.sizes = hero
        ? "(max-width: 380px) 90vw, (max-width: 850px) 350px, 440px"
        : "(max-width: 575px) calc(100vw - 48px), (max-width: 991px) 42vw, 350px";
      if (attr(tag, "width") === undefined) additions.width = asset.width;
      if (attr(tag, "height") === undefined) additions.height = asset.height;
      if (attr(tag, "decoding") === undefined) additions.decoding = "async";
      if (hero && attr(tag, "fetchpriority") === undefined) additions.fetchpriority = "high";
    }
    const names = Object.keys(additions);
    if (!names.length) return tag;
    const attrs = Object.entries({ ...additions, [marker]: names.join(" ") })
      .map(([name, val]) => ' ' + name + '="' + escapeAttr(val) + '"').join("");
    return tag.replace(/\s*(\/?>)$/, (_, end) => attrs + end);
  });

  // Blog mastheads are created by the existing _academic.qmd script. Inject
  // candidates before assigning its original src, preserving its exact CSS crop.
  html = html.replace(/^[ \t]*\/\/ site-responsive-image-start\r?\n[\s\S]*?^[ \t]*\/\/ site-responsive-image-end\r?\n/gm, "");
  if (/^posts\/[^/]+\/index\.html$/.test(page)) {
    const asset = images[page.replace(/index\.html$/, "featured.png")];
    if (asset?.variants?.length) {
      html = html.replace(/^([ \t]*)(banner\.src = "featured\.png(?:\?[^"\r\n]*)?";)/m, (_, space, assign) => {
        const lines = [
          "// " + bannerStart,
          "banner.sizes = " + JSON.stringify("(max-width: 700px) calc(100vw - 40px), 900px") + ";",
          "banner.srcset = " + JSON.stringify(candidates(page, asset)) + ";",
          "banner.width = " + asset.width + ";",
          "banner.height = " + asset.height + ";",
          'banner.fetchPriority = "high";',
          "// " + bannerEnd, assign,
        ];
        return lines.map(line => space + line).join("\n");
      });
    }
  }
  return html;
}

async function hashFile(file) {
  const bytes = await Deno.readFile(file);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function loadImageVariants(outputDir) {
  let manifest;
  try {
    manifest = JSON.parse(await Deno.readTextFile(outputDir + "/" + root + "manifest.json"));
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) console.warn("Image variants ignored:", String(error));
    return {};
  }
  if (manifest.version !== 1) return {};
  const images = {};
  // The rendered original must match the content hash. Never serve an outdated
  // derivative when a new post image is uploaded or ImageMagick is unavailable.
  for (const [file, asset] of Object.entries(manifest.images || {})) {
    if (!/^(?:files\/images\/Hero\.png|posts\/[^/]+\/featured\.png)$/.test(file) ||
        !(asset.width > 0 && asset.height > 0) || !asset.variants?.length) continue;
    try {
      if (await hashFile(outputDir + "/" + file) !== asset.sha256) continue;
      const variants = [];
      for (const v of asset.variants) {
        if (!v.path.startsWith(root) || v.path.includes("..") || !/^[\w/-]+\.webp$/.test(v.path) ||
            !(v.width > 0 && v.height > 0 && v.width <= asset.width)) continue;
        const info = await Deno.stat(outputDir + "/" + v.path);
        if (info.isFile && info.size === v.bytes) variants.push(v);
      }
      if (variants.length === asset.variants.length) images[file] = { ...asset, variants };
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) console.warn("Image variants ignored for " + file + ":", String(error));
    }
  }
  return images;
}
