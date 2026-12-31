// Localize Quarto's site-wide navbar after rendering, without maintaining two themes.
// Existing English URLs remain unchanged; only translated pages receive hreflang.
const translated = new Set(["index","about","research-programme","research-projects","research-publications","teaching-statement","teaching-experience","contact","cv","404"]);
const navLabels = {"About":"À propos","Research":"Recherche","Research programme":"Programme de recherche","Projects":"Projets","Publications":"Publications","Teaching":"Enseignement","Teaching philosophy":"Philosophie d’enseignement","Teaching experience":"Expérience d’enseignement","Blog":"Blogue (EN)","CV":"CV"};
const searchLabels = {"No results":"Aucun résultat","matching documents":"documents correspondants","Copy link to search":"Copier le lien de recherche","Hide additional matches":"Masquer les résultats supplémentaires","more match in this document":"autre résultat dans ce document","more matches in this document":"autres résultats dans ce document","Clear":"Effacer","Cancel":"Annuler","Submit":"Rechercher","Search":"Rechercher"};
const host = "https://www.gabriel-frazer-mckee.com";
function publicPath(name, french) {
  return (french ? "/fr/" : "/") + (name === "index" ? "" : name + ".html");
}
function localizePage(html, path) {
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
  html = html.replace(/<a\b[^>]*\bdata-language-switch="true"[^>]*>[\s\S]*?<\/a>\s*/g,"");
  html = html.replace(/(<div class="quarto-navbar-tools">)/, '$1\n  <a class="quarto-navigation-tool px-1 site-language-switch" data-language-switch="true" href="'+target+'" hreflang="'+(french?"en":"fr")+'" lang="'+(french?"en":"fr")+'" aria-label="'+title+'" title="'+title+'" style="font-size:0.85rem;font-weight:700;text-decoration:none;white-space:nowrap">'+label+'</a>');
  if (paired && name !== "404") {
    const en = host + publicPath(name,false), fr = host + publicPath(name,true);
    html = html.replace(/^[ \t]*<link rel="(?:canonical"|alternate" hreflang="(?:en|fr|x-default)")[^>]*>\r?\n/gm,"");
    html = html.replace("</head>", '<link rel="canonical" href="'+(french?fr:en)+'">\n<link rel="alternate" hreflang="en" href="'+en+'">\n<link rel="alternate" hreflang="fr" href="'+fr+'">\n<link rel="alternate" hreflang="x-default" href="'+en+'">\n</head>');
  }
  return html;
}

// Quarto runs project scripts from the project root. Walk generated pages only.
async function walk(directory) {
  for await (const entry of Deno.readDir(directory)) {
    if (entry.isDirectory) {
      if (!["site_libs","files"].includes(entry.name)) await walk(directory+"/"+entry.name);
    } else if (entry.name.endsWith(".html")) {
      const file=directory+"/"+entry.name;
      const before=await Deno.readTextFile(file);
      const after=localizePage(before,file.replace(/^docs\//,""));
      if (after!==before) await Deno.writeTextFile(file,after);
    }
  }
}
await walk("docs");
