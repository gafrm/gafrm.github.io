import { renderCvPortfolio } from "./cv-portfolio.ts";
import { loadImageVariants, optimizePageImages } from "./image-variants.ts";

// Localize Quarto's site-wide navbar after rendering, without maintaining two themes.
// Existing English URLs remain unchanged; only translated pages receive hreflang.
const translated = new Set(["index","about","research-programme","research-projects","research-publications","teaching-statement","teaching-experience","contact","cv","404"]);
const navLabels = {"About":"À propos","Research":"Recherche","Research programme":"Programme de recherche","Projects":"Projets","Publications":"Publications","Teaching":"Enseignement","Teaching philosophy":"Philosophie d’enseignement","Teaching experience":"Expérience d’enseignement","Blog":"Blogue (EN)","CV":"CV"};
const searchLabels = {"No results":"Aucun résultat","matching documents":"documents correspondants","Copy link to search":"Copier le lien de recherche","Hide additional matches":"Masquer les résultats supplémentaires","more match in this document":"autre résultat dans ce document","more matches in this document":"autres résultats dans ce document","Clear":"Effacer","Cancel":"Annuler","Submit":"Rechercher","Search":"Rechercher"};
const host = "https://www.gabriel-frazer-mckee.com";
function publicPath(name, french) {
  return (french ? "/fr/" : "/") + (name === "index" ? "" : name + ".html");
}
export function localizePage(html, path) {
  const french = path.startsWith("fr/");
  const name = path.replace(/^fr\//,"").replace(/\.html$/,"");
  const paired = translated.has(name);
  const target = french ? publicPath(paired ? name : "index", false) : publicPath(paired ? name : "index", true);
  if (!html.includes('id="quarto-header"')) return html; // redirect stubs
  // Only alter URLs in the actual navigation and footer, never in the article body.
  if (french) {
    html = html.replace(/<header id="quarto-header"[\s\S]*?<\/header>/, nav => {
      nav = nav.replace(/href="(?:\.\.\/|\.\/|\/)*(index|about|research-programme|research-projects|research-publications|teaching-statement|teaching-experience|contact|cv|posts)\.html"/g,
        (_, page) => 'href="' + (page === "posts" ? "/posts.html" : publicPath(page, true)) + '"');
      nav = nav.replace(/(<span class="(?:menu-text|dropdown-text)">)([^<]+)(<\/span>)/g,
        (_, a,b,c) => a + (navLabels[b] || b) + c);
      nav = nav.replace('title="Search"','title="Rechercher"')
        .replace('aria-label="Toggle navigation"','aria-label="Afficher ou masquer la navigation"')
        .replace('title="Toggle dark mode"','title="Changer de thème"');
      return nav;
    });
    html = html.replace(/<footer class="footer">[\s\S]*?<\/footer>/, footer =>
      footer.replace(/href="(?:\.\.\/|\.\/|\/)*contact\.html"/g,'href="/fr/contact.html"')
        .replace(/href="(?:\.\.\/|\.\/|\/)*posts\.xml"/g,'href="/posts.xml"')
        .replace("Made with", "Réalisé avec"));
    html = html.replace(/(<script id="quarto-search-options" type="application\/json">)([\s\S]*?)(<\/script>)/, (m,a,b,c) => {
      const data = JSON.parse(b);
      for (const k of Object.keys(data.language || {})) data.language[k] = searchLabels[data.language[k]] || data.language[k];
      return a + JSON.stringify(data,null,2) + c;
    });
    // The active item is absent when Quarto's root navbar is rendered for a translated source.
    html = html.replace(/<header id="quarto-header"[\s\S]*?<\/header>/, nav =>
      nav.replace(/<a class="(nav-link|dropdown-item)([^"]*)" href="([^"]+)"/g,(m,cls,extra,url)=>{
        if (url !== publicPath(name,true) || name === "index" || /\bactive\b/.test(extra)) return m;
        return '<a class="'+cls+extra+' active" href="'+url+'" aria-current="page"';
      }));
  }
  // Add the switch alongside Quarto's theme control (also visible on mobile).
  const label = french ? "EN" : "FR";
  const title = french ? "English" : "Français";
  html = html.replace(/\s*<a\b[^>]*\bdata-language-switch="true"[^>]*>[\s\S]*?<\/a>/g,"");
  html = html.replace(/(<div class="quarto-navbar-tools">)/, '$1\n  <a class="quarto-navigation-tool px-1 site-language-switch" data-language-switch="true" href="'+target+'" hreflang="'+(french?"en":"fr")+'" lang="'+(french?"en":"fr")+'" aria-label="'+title+'" title="'+title+'" style="font-size:0.85rem;font-weight:700;text-decoration:none;white-space:nowrap">'+label+'</a>');
  // Update the head only: body markup, navigation and page styling stay intact.
  html = html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => {
    const canonical = canonicalUrl(path);
    const indexable = isIndexable(html, path);
    head = head.replace(/^[ \t]*<link\b[^>]*>\r?\n?/gmi, tag => {
      const rel = attribute(tag, "rel");
      return rel === "canonical" || (rel === "alternate" && attribute(tag, "hreflang")) ? "" : tag;
    });
    head = head.replace(/^[ \t]*<meta\b[^>]*>\r?\n?/gmi, tag =>
      ["og:url", "og:type", "og:locale", "og:locale:alternate"].includes(attribute(tag, "property")) ? "" : tag);
    // Replace only data owned by this build step; preserve unrelated JSON-LD.
    head = head.replace(/^[ \t]*<script\b[^>]*\bid="site-structured-data"[^>]*>[\s\S]*?<\/script>\r?\n?/gmi, "");
    const tags = [];
    if (indexable) tags.push('<link rel="canonical" href="'+canonical+'">');
    tags.push('<meta property="og:url" content="'+canonical+'">');
    tags.push('<meta property="og:type" content="'+(path.startsWith("posts/") ? "article" : "website")+'">');
    tags.push('<meta property="og:locale" content="'+(french ? "fr_CA" : "en_CA")+'">');
    if (indexable && paired) {
      const en = host + publicPath(name,false), fr = host + publicPath(name,true);
      tags.push('<link rel="alternate" hreflang="en" href="'+en+'">');
      tags.push('<link rel="alternate" hreflang="fr" href="'+fr+'">');
      tags.push('<link rel="alternate" hreflang="x-default" href="'+en+'">');
      tags.push('<meta property="og:locale:alternate" content="'+(french ? "en_CA" : "fr_CA")+'">');
    }
    if (indexable) tags.push(structuredDataScript(head, path));
    return head.replace("</head>", tags.join("\n")+"\n</head>");
  });
  return renderCvPortfolio(html, path);
}

// Only inspect generated tags; no dependency on a browser DOM or remote package.
function attribute(tag, name) {
  return tag.match(new RegExp('\\b'+name+'\\s*=\\s*["\']([^"\']*)["\']', "i"))?.[1] || "";
}

export function canonicalUrl(path) {
  // Use the same directory form for every index page, including both homepages.
  return host + "/" + path.replace(/(^|\/)index\.html$/, "$1");
}

export function isIndexable(html, path) {
  if (!html.includes('id="quarto-header"') || /(^|\/)404\.html$/.test(path)) return false;
  const meta = html.match(/<meta\b[^>]*>/gi) || [];
  return !meta.some(tag =>
    (attribute(tag, "name").toLowerCase() === "robots" && /\b(noindex|none)\b/i.test(attribute(tag, "content"))) ||
    attribute(tag, "http-equiv").toLowerCase() === "refresh");
}

export function sitemapXml(urls) {
  const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  // lastmod is optional. Do not carry forward stale dates or use render time as
  // a proxy for when the page's content actually changed.
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [...new Set(urls)].sort().map(url => '  <url><loc>'+escape(url)+'</loc></url>').join("\n") +
    '\n</urlset>\n';
}

// One canonical identity across translations and articles. Keep these public
// identifiers aligned with the academic profile links displayed on the site.
const researcherId = host + "/#person";
const websiteId = host + "/#website";
const researcherName = "Gabriel Frazer-McKee";
const profileLinks = [
  "https://orcid.org/0000-0002-0860-6192",
  "https://scholar.google.com/citations?hl=en&user=MWAQth4AAAAJ",
  "https://www.linkedin.com/in/gabriel-frazer-mckee-401586220/",
];

// Quarto serializes some punctuation as HTML character references. Decode them
// once before creating JSON-LD, and escape '<' when embedding JSON in HTML.
function decodeMetadata(value) {
  const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ",
    ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…" };
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, token) => {
    if (token[0] !== "#") return entities[token.toLowerCase()] ?? match;
    const code = token[1].toLowerCase() === "x" ? parseInt(token.slice(2), 16) : Number(token.slice(1));
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
  });
}

function metadata(head, key) {
  return (head.match(/<meta\b[^>]*>/gi) || [])
    .filter(tag => attribute(tag, "name") === key || attribute(tag, "property") === key)
    .map(tag => decodeMetadata(attribute(tag, "content")).trim())
    .filter(Boolean);
}

function profilePerson(french, description) {
  const person = {
    "@type": "Person",
    "@id": researcherId,
    name: researcherName,
    url: host + "/about.html",
    image: host + "/files/images/Hero.png",
    jobTitle: french ? "Candidat au doctorat en linguistique" : "PhD candidate in linguistics",
    affiliation: { "@type": "CollegeOrUniversity", name: "Université Laval" },
    knowsAbout: french
      ? ["Néologie", "Diffusion lexicale", "Lexicologie", "Linguistique de corpus", "Méthodes computationnelles"]
      : ["Neology", "Lexical diffusion", "Lexicology", "Corpus linguistics", "Computational methods"],
    sameAs: profileLinks,
  };
  if (description) person.description = description;
  return person;
}

export function structuredData(head, path) {
  const french = path.startsWith("fr/");
  const lang = french ? "fr-CA" : "en";
  const canonical = canonicalUrl(path);
  const name = path.replace(/^fr\//, "");
  const home = name === "index.html";
  const about = name === "about.html";
  const title = metadata(head, "og:title")[0] ||
    decodeMetadata(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
  const description = metadata(head, "description")[0];
  const personRef = { "@id": researcherId };
  const siteRef = { "@id": websiteId };
  const graph = [];
  if (home) {
    graph.push({
      "@type": "WebSite", "@id": websiteId, url: host + "/",
      name: researcherName, inLanguage: ["en", "fr-CA"], publisher: personRef,
    });
  }
  if (home || about) graph.push(profilePerson(french, description));

  if (path.startsWith("posts/")) {
    const headline = title.replace(/ – Gabriel Frazer-McKee$/, "");
    const post = {
      "@type": "BlogPosting", "@id": canonical + "#blogposting",
      url: canonical, mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      isPartOf: siteRef, inLanguage: lang,
    };
    if (headline) post.headline = headline;
    if (description) post.description = description;
    const authors = metadata(head, "author").map(author =>
      author === researcherName
        ? { "@type": "Person", "@id": researcherId, name: author, url: host + "/about.html" }
        : { "@type": "Person", name: author });
    if (authors.length) post.author = authors.length === 1 ? authors[0] : authors;
    const published = metadata(head, "dcterms.date")[0];
    const modified = metadata(head, "dcterms.modified")[0];
    if (published && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(published)) post.datePublished = published;
    if (modified && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(modified) &&
        (!published || modified >= published)) post.dateModified = modified;
    const image = metadata(head, "og:image")[0];
    // Only mark up an actual post image, never the site's generic portrait.
    if (image && image.startsWith(host + "/posts/")) post.image = image;
    graph.push(post);
  } else {
    const page = {
      "@type": about ? "ProfilePage" : name === "posts.html" ? "CollectionPage" : "WebPage",
      "@id": canonical, url: canonical, inLanguage: lang, isPartOf: siteRef,
    };
    if (title) page.name = title;
    if (description) page.description = description;
    if (home || about) page.mainEntity = personRef;
    graph.push(page);
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

function structuredDataScript(head, path) {
  const json = JSON.stringify(structuredData(head, path), null, 2).replaceAll("<", "\\u003c");
  return '<script type="application/ld+json" id="site-structured-data">\n' + json + '\n</script>';
}

// Quarto runs project scripts from the project root. Walk generated pages only.
export async function localizeSite(outputDir) {
  const urls = [];
  const images = await loadImageVariants(outputDir);
  async function walk(directory, prefix = "") {
    for await (const entry of Deno.readDir(directory)) {
      const path = prefix + entry.name;
      const file = directory + "/" + entry.name;
      if (entry.isDirectory) {
        if (!["site_libs", "files"].includes(entry.name)) await walk(file, path + "/");
      } else if (entry.name.endsWith(".html")) {
        const before = await Deno.readTextFile(file);
        const after = optimizePageImages(localizePage(before, path), path, images);
        if (after !== before) await Deno.writeTextFile(file, after);
        if (isIndexable(after, path)) urls.push(canonicalUrl(path));
      }
    }
  }
  await walk(outputDir);
  const sitemap = sitemapXml(urls);
  const file = outputDir + "/sitemap.xml";
  let previous = "";
  try { previous = await Deno.readTextFile(file); }
  catch (error) { if (!(error instanceof Deno.errors.NotFound)) throw error; }
  if (sitemap !== previous) await Deno.writeTextFile(file, sitemap);
}

if (import.meta.main) {
  await localizeSite(Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") || "docs");
}

