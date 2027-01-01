import { optimizePageImages, loadImageVariants } from "../scripts/image-variants.ts";
function assert(condition, message) { if (!condition) throw new Error(message); }
const hero = {
  width: 1650, height: 2475, sha256: "unused",
  variants: [{ path: "files/image-variants/hero/480-abcdef.webp", width: 480, height: 720, bytes: 100 }],
};
const featured = {
  width: 1440, height: 810, sha256: "unused",
  variants: [{ path: "files/image-variants/example/960-abcdef.webp", width: 960, height: 540, bytes: 100 }],
};
const images = { "files/images/Hero.png": hero, "posts/example/featured.png": featured };
const page = body => '<html><header id="quarto-header"></header>' + body + '</html>';

Deno.test("homepage images keep their original PNG, localized alt, and responsive candidates", () => {
  const original = page('<img src="../files/images/Hero.png" class="hero-image img-fluid">');
  const output = optimizePageImages(original, "fr/index.html", images);
  assert(output.includes('src="../files/images/Hero.png"'), "PNG fallback missing");
  assert(output.includes('srcset="../files/image-variants/hero/480-abcdef.webp 480w"'), "Missing relative source candidate");
  assert(output.includes('alt="Portrait de Gabriel Frazer-McKee"'), "Missing French alt");
  assert(output.includes('width="1650" height="2475"'), "Incorrect source aspect ratio");
  assert(output.includes('fetchpriority="high"'), "Hero should have high priority");
  assert(optimizePageImages(output, "fr/index.html", images) === output, "Not idempotent");
  const fallback = optimizePageImages(output, "fr/index.html", {});
  assert(!fallback.includes('srcset=') && !fallback.includes('fetchpriority='), "Stale candidates retained");
  assert(fallback.includes('src="../files/images/Hero.png"'), "Fallback removed");
});

Deno.test("listing images retain crop, alt, lazy loading, and cache-busting query", () => {
  const original = page('<img loading="lazy" src="./posts/example/featured.png?v=1" alt="Artwork" class="thumbnail-image card-img" style="height: 150px; object-position: right center;">');
  const output = optimizePageImages(original, "posts.html", images);
  assert(output.includes('src="./posts/example/featured.png?v=1"') && output.includes('loading="lazy"'), "Original URL or lazy-load behavior changed");
  assert(output.includes('alt="Artwork"') && output.includes('style="height: 150px; object-position: right center;"'), "Existing presentation changed");
  assert(output.includes('srcset="files/image-variants/example/960-abcdef.webp 960w"'), "Missing listing candidate");
  assert(!output.includes('fetchpriority='), "A lazy thumbnail must not compete with the hero");
  assert(optimizePageImages(output, "posts.html", {}) === original, "Original thumbnail was not restored");
});

Deno.test("masthead candidates are injected before the original src and do not accumulate", () => {
  const original = page('<script>\n  banner.src = "featured.png?v=1";\n</script>');
  const output = optimizePageImages(original, "posts/example/index.html", images);
  assert(output.includes('banner.srcset = "../../files/image-variants/example/960-abcdef.webp 960w";'), "Missing masthead srcset");
  assert(output.indexOf("banner.srcset") < output.indexOf('banner.src = "featured.png?v=1"'), "Original loads too early");
  assert(optimizePageImages(output, "posts/example/index.html", images) === output, "Masthead duplicate");
  assert(optimizePageImages(output, "posts/example/index.html", {}) === original, "Stale masthead candidates retained");
});

Deno.test("existing unrelated image markup and redirects are unchanged", () => {
  const original = page('<img src="other.png" alt="Other"><img class="thumbnail-image" src="posts/example/featured.png" srcset="custom.webp 500w">');
  assert(optimizePageImages(original, "index.html", images) === original, "Unrelated or already-responsive image changed");
  const redirect = '<html><head><meta http-equiv="refresh" content="0; url=/"></head></html>';
  assert(optimizePageImages(redirect, "old/index.html", images) === redirect, "Redirect changed");
});

Deno.test("missing or stale images never serve an old derivative", async () => {
  const root = await Deno.makeTempDir();
  try {
    await Deno.mkdir(root + "/files/images", { recursive: true });
    await Deno.mkdir(root + "/files/image-variants/hero", { recursive: true });
    const original = root + "/files/images/Hero.png";
    const derivative = root + "/files/image-variants/hero/480-abcdef.webp";
    await Deno.writeTextFile(original, "original");
    await Deno.writeTextFile(derivative, "abc");
    const bytes = new TextEncoder().encode("original");
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    const manifest = { version: 1, images: { "files/images/Hero.png": { ...hero, sha256: hash,
      variants: [{ ...hero.variants[0], bytes: 3 }] } } };
    await Deno.writeTextFile(root + "/files/image-variants/manifest.json", JSON.stringify(manifest));
    assert(Object.keys(await loadImageVariants(root)).length === 1, "Current image was rejected");
    await Deno.writeTextFile(original, "replacement");
    assert(Object.keys(await loadImageVariants(root)).length === 0, "Outdated asset accepted");
    await Deno.writeTextFile(original, "original");
    await Deno.remove(derivative);
    assert(Object.keys(await loadImageVariants(root)).length === 0, "Missing derivative accepted");
  } finally { await Deno.remove(root, { recursive: true }); }
});
