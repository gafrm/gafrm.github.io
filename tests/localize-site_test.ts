import { canonicalUrl, isIndexable, localizePage, localizeSite } from "../scripts/localize-site.ts";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
const host = "https://www.gabriel-frazer-mckee.com";
const fixture = (meta = "") => `<!doctype html>
<html lang="fr-CA"><head>
${meta}
<link rel="alternate" type="application/rss+xml" href="/posts.xml">
</head><body><header id="quarto-header">
<div class="quarto-navbar-tools">
  <a class="quarto-color-scheme-toggle">Theme</a>
</div>
<a class="nav-link" href="../about.html"><span class="menu-text">About</span></a>
<a href="../posts.html"><span class="menu-text">Blog</span></a>
</header><main><a href="../about.html">Article link</a></main>
<footer class="footer"><a href="../contact.html">Contact</a> Made with Quarto</footer></body></html>`;

Deno.test("paired pages: reciprocal metadata, French navigation, untouched body and RSS", () => {
  const original = fixture('<meta content="en_US" property="og:locale">\n<link href="https://old.example/" rel="canonical">');
  const fr = localizePage(original, "fr/about.html");
  const en = localizePage(fixture(), "about.html");
  for (const html of [fr, en]) {
    for (const [lang, url] of [["en", "/about.html"], ["fr", "/fr/about.html"], ["x-default", "/about.html"]]) {
      assert(html.includes(`hreflang="${lang}" href="${host}${url}"`), "Missing reciprocal language URL");
    }
    assert((html.match(/rel="canonical"/g) || []).length === 1, "Duplicate canonical");
    assert(html.includes('type="application/rss+xml"'), "RSS link removed");
  }
  assert(fr.includes('property="og:url" content="'+host+'/fr/about.html"'), "Wrong French sharing URL");
  assert(fr.includes('property="og:locale" content="fr_CA"'), "Wrong French locale");
  assert(!fr.includes('en_US'), "Stale locale");
  assert(fr.includes('href="/fr/about.html"'), "French navigation broken");
  assert(fr.includes('href="/posts.html"'), "English blog navigation broken");
  assert(fr.includes('<main><a href="../about.html">Article link</a></main>'), "Body changed");
  assert(localizePage(fr, "fr/about.html") === fr, "Repeated processing changes output");
});

Deno.test("English-only posts get no invented translation, and keep their image", () => {
  const html = localizePage(fixture('<meta property="og:image" content="'+host+'/posts/example/featured.png">'), "posts/example/index.html");
  assert(!html.includes('<link rel="alternate" hreflang'), "Invented translated post");
  assert(html.includes('href="/fr/"'), "Blog language switch should go to French home");
  assert(html.includes('property="og:type" content="article"'), "Missing article type");
  assert(html.includes('/posts/example/featured.png'), "Featured image changed");
  assert(canonicalUrl("index.html") === host+"/", "English homepage URL");
  assert(canonicalUrl("fr/index.html") === host+"/fr/", "French homepage URL");
  assert(canonicalUrl("posts/example/index.html") === host+"/posts/example/", "Post directory URL");
});

Deno.test("redirects and non-indexable pages stay out of discovery", () => {
  const redirect = '<html><head><meta http-equiv="refresh" content="0;url=/new/"></head></html>';
  assert(localizePage(redirect, "old/index.html") === redirect, "Redirect altered");
  assert(!isIndexable(redirect, "old/index.html"), "Redirect indexable");
  assert(!isIndexable(fixture(), "404.html"), "404 indexable");
  for (const robots of ["noindex, follow", "NOINDEX", "none"]) {
    const html = localizePage(fixture(`<meta content='${robots}' name='robots'>`), "people.html");
    assert(!isIndexable(html, "people.html"), "Robots ignored");
    assert(!html.includes('rel="canonical"'), "Excluded page has canonical");
  }
});

Deno.test("output directory and sitemap stay consistent across repeated and incremental builds", async () => {
  const root = await Deno.makeTempDir();
  try {
    await Deno.mkdir(root+"/fr");
    await Deno.mkdir(root+"/posts/example", { recursive: true });
    await Deno.writeTextFile(root+"/index.html", fixture());
    await Deno.writeTextFile(root+"/fr/index.html", fixture());
    await Deno.writeTextFile(root+"/posts/example/index.html", fixture());
    await Deno.writeTextFile(root+"/people.html", fixture('<meta name="robots" content="noindex">'));
    await Deno.writeTextFile(root+"/404.html", fixture());
    await Deno.writeTextFile(root+"/sitemap.xml", '<urlset><url><loc>https://old.example/</loc><lastmod>2001-01-01</lastmod></url></urlset>');
    await localizeSite(root);
    const first = await Deno.readTextFile(root+"/sitemap.xml");
    assert((first.match(/<loc>/g) || []).length === 3, "Wrong sitemap page count");
    assert(first.includes(`<loc>${host}/fr/</loc>`), "Missing French home");
    assert(!/index.html|people|404|lastmod|old.example/.test(first), "Stale/noncanonical sitemap content");
    await localizeSite(root);
    assert(await Deno.readTextFile(root+"/sitemap.xml") === first, "Sitemap not idempotent");
    await Deno.writeTextFile(root+"/about.html", fixture());
    await Deno.writeTextFile(root+"/fr/about.html", fixture());
    await localizeSite(root);
    const updated = await Deno.readTextFile(root+"/sitemap.xml");
    assert((updated.match(/<loc>/g) || []).length === 5, "Incremental sitemap lost existing/new pages");
  } finally {
    await Deno.remove(root, { recursive: true });
  }
});
