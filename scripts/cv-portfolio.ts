// Render both CVs from the Quarto/ORCID-generated HTML. Keep all content in the
// document for accessibility, print, search indexing and the no-JavaScript case.
const cvProfiles = JSON.parse(Deno.readTextFileSync(new URL("../_data/cv-profiles.json", import.meta.url))).profiles;

function profileLinks(french: boolean) {
  return '<div class="cv-profiles" role="group" aria-label="'+(french?"Profils universitaires":"Academic profiles")+'">'+cvProfiles.map(({name,url,path})=>'<a href="'+url+'" aria-label="'+name+'" title="'+name+'"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+path+'"/></svg></a>').join("")+'</div>';
}

const cvStyle = `
body.cv-page main.cv-portfolio {
  --cv-ink: var(--navy); --cv-accent: var(--rust);
  --cv-muted: var(--muted); --cv-line: var(--border);
  --cv-surface: var(--card); --cv-tint: color-mix(in srgb,var(--rust) 9%,var(--cream));
  --cv-button-text: #fffaf2;
  box-sizing: border-box; width: 100%; max-width: 1120px;
  margin-inline: auto; padding: clamp(2.5rem,5vw,4rem) clamp(1.35rem,4.5vw,3rem) 4.5rem;
  color: var(--cv-ink); overflow-wrap: anywhere;
}
body.quarto-dark main.cv-portfolio { --cv-button-text: #111; }
.cv-page .cv-portfolio *, .cv-page .cv-portfolio *::before, .cv-page .cv-portfolio *::after { box-sizing: border-box; }
.cv-page .cv-portfolio a { color: var(--cv-accent); text-decoration: none; }
.cv-page .cv-portfolio a:hover { text-decoration: underline; text-underline-offset: .2em; }
.cv-page .cv-portfolio .cv-masthead { display:flex; align-items:flex-end; justify-content:space-between; gap:1.5rem; padding-bottom:1.8rem; border-bottom:1px solid var(--cv-line); }
.cv-page .cv-portfolio .page-heading { margin:0; min-width:0; }
.cv-page .cv-portfolio .page-heading h1 { font-family:"Libre Baskerville",Georgia,serif; font-size:clamp(2.1rem,4.7vw,3.4rem); line-height:1.18; letter-spacing:-.04em; color:var(--cv-ink); margin:0 0 .8rem; }
.cv-page .cv-portfolio .cv-identity { font-size:1.12rem; line-height:1.45; font-weight:650; margin:0; color:var(--cv-ink); }
.cv-page .cv-portfolio .cv-affiliation { color:var(--cv-muted); font-size:1rem; margin:.1rem 0 0; }
.cv-page .cv-portfolio .cv-profiles { display:flex; flex-wrap:wrap; gap:.45rem; margin:.9rem 0 0; }
.cv-page .cv-portfolio .cv-profiles a { display:inline-flex; width:2.5rem; height:2.5rem; align-items:center; justify-content:center; color:var(--cv-ink); background:var(--cv-surface); border:1px solid var(--cv-line); border-radius:.5rem; transition:color .15s, border-color .15s; }
.cv-page .cv-portfolio .cv-profiles a:hover, .cv-page .cv-portfolio .cv-profiles a:focus-visible { color:var(--cv-accent); border-color:var(--cv-accent); }
.cv-page .cv-portfolio .cv-profiles svg { width:1.2rem; height:1.2rem; fill:currentColor; }
.cv-page .cv-portfolio #major-grants-and-awards ul.cv-award-list { grid-template-columns:1fr; }
.cv-page .cv-portfolio .cv-pdf { flex:none; margin-bottom:.1rem; }
.cv-page .cv-portfolio .cv-pdf p { margin:0; }
.cv-page .cv-portfolio .cv-pdf a.btn { display:inline-flex; gap:.55rem; align-items:center; padding:.8rem 1.15rem; min-height:46px; border-radius:.55rem !important; border:1px solid var(--cv-accent); background:var(--cv-accent); color:var(--cv-button-text); font-weight:700; line-height:1.35; white-space:normal; text-decoration:none; }
.cv-page .cv-portfolio .cv-pdf a.btn:hover { opacity:.88; text-decoration:none; }
.cv-page .cv-portfolio .cv-sync-note { color:var(--cv-muted); font-size:.94rem; line-height:1.65; max-width:52rem; margin:1.15rem 0 2.25rem; }
.cv-page .cv-portfolio .cv-sync-note p { margin:0; }
.cv-page .cv-portfolio .cv-layout { display:grid; grid-template-columns:minmax(185px,.78fr) minmax(0,2.65fr); align-items:start; gap:clamp(1.75rem,4.5vw,3.25rem); }
.cv-page .cv-portfolio .cv-contents { position:sticky; top:6.5rem; border-top:2px solid var(--cv-accent); padding-top:1rem; display:flex; flex-direction:column; gap:.25rem; }
.cv-page .cv-portfolio .cv-contents-label { color:var(--cv-muted); text-transform:uppercase; font-size:.78rem; font-weight:700; letter-spacing:.13em; padding:0 .85rem .5rem; }
.cv-page .cv-portfolio .cv-contents a { color:var(--cv-ink); min-height:44px; display:flex; align-items:center; padding:.8rem .85rem; font-weight:500; font-size:1rem; line-height:1.35; border-left:2px solid transparent; border-radius:0 .4rem .4rem 0; }
.cv-page .cv-portfolio .cv-contents a:hover { background:var(--cv-tint); text-decoration:none; }
.cv-page .cv-portfolio .cv-contents a[aria-current=true] { font-weight:700; border-left-color:var(--cv-accent); background:var(--cv-tint); color:var(--cv-accent); }
.cv-page .cv-portfolio .cv-panels { min-width:0; }
.cv-page .cv-portfolio .cv-panel[hidden] { display:none !important; }
.cv-page .cv-portfolio .cv-panel + .cv-panel { margin-top:3rem; }
.cv-page .cv-portfolio .cv-panel[hidden] + .cv-panel { margin-top:0; }
.cv-page .cv-portfolio .cv-panel > section.level2 + section.level2 { margin-top:2.9rem; }
.cv-page .cv-portfolio .cv-panel > section.level2 { scroll-margin-top:7rem; min-width:0; }
.cv-page .cv-portfolio .cv-panel h2 { font-family:"Libre Baskerville",Georgia,serif; font-size:clamp(1.45rem,2.8vw,1.85rem); line-height:1.35; letter-spacing:-.026em; color:var(--cv-ink); margin:0 0 1.4rem; padding:.3rem 0 1rem; border-bottom:1px solid var(--cv-line); }
.cv-page .cv-portfolio .cv-panel h3 { font:700 1rem/1.45 "Source Sans 3",system-ui,sans-serif; letter-spacing:.025em; text-transform:none; color:var(--cv-accent); margin:1.9rem 0 .8rem; padding:.25rem 0; border:0; }
.cv-page .cv-portfolio .cv-panel h3:first-child { margin-top:1.6rem; }
.cv-page .cv-portfolio .cv-panel p { margin:0; }
.cv-page .cv-portfolio .cv-entry { display:grid; grid-template-columns:minmax(110px,8.6rem) minmax(0,1fr); gap:1.1rem; padding:0 0 1.75rem; margin:0 0 0 .3rem; border:0; }
.cv-page .cv-portfolio .cv-entry:last-child { padding-bottom:0; }
.cv-page .cv-portfolio .cv-entry-date { color:var(--cv-accent); font-size:.94rem; font-weight:700; position:relative; padding:.05rem 0 .4rem .95rem; border-left:1px solid var(--cv-line); font-variant-numeric:tabular-nums; }
.cv-page .cv-portfolio .cv-entry-date::before { content:""; position:absolute; left:-4px; top:.43rem; width:7px; height:7px; border-radius:50%; background:var(--cv-accent); }
.cv-page .cv-portfolio .cv-entry-body { min-width:0; font-size:1rem; color:var(--cv-muted); line-height:1.65; }
.cv-page .cv-portfolio .cv-entry-body > p:first-child { font:700 1.2rem/1.4 "Source Sans 3",system-ui,sans-serif; color:var(--cv-ink); margin:0 0 .25rem; }
.cv-page .cv-portfolio .cv-entry-body a { font-weight:600; }
.cv-page .cv-portfolio .cv-leave { display:inline-block; margin:.45rem 0 0; border-radius:.3rem; padding:.32rem .55rem; background:var(--cv-tint); color:var(--cv-ink); font-size:.85rem; font-weight:500; }
.cv-page .cv-portfolio ul.cv-award-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; list-style:none; padding:0; margin:0; }
.cv-page .cv-portfolio .cv-award-list li { min-width:0; padding:1.2rem 1.1rem; margin:0; background:var(--cv-surface); border:1px solid var(--cv-line); border-top:3px solid var(--cv-accent); border-radius:.45rem; }
.cv-page .cv-portfolio .cv-award-amount { font:700 clamp(1.35rem,2.6vw,1.85rem)/1.2 "Libre Baskerville",Georgia,serif; color:var(--cv-accent); letter-spacing:-.04em; margin:0 0 .85rem; }
.cv-page .cv-portfolio .cv-award-title { font-weight:700; font-size:1.05rem; line-height:1.4; margin:0 0 .5rem; color:var(--cv-ink); }
.cv-page .cv-portfolio .cv-award-detail { color:var(--cv-muted); font-size:.93rem; line-height:1.55; }
.cv-page .cv-portfolio .cv-grant-number { display:block; color:var(--cv-muted); font-size:.85rem; margin-top:.6rem; font-variant-numeric:tabular-nums; }
.cv-page .cv-portfolio .cv-travel ul.cv-award-list { grid-template-columns:1fr; }
.cv-page .cv-portfolio .cv-travel .cv-award-list li.cv-award-structured { display:grid; grid-template-columns:minmax(0,1fr) auto; column-gap:1.2rem; align-items:start; border-top-width:1px; border-left:3px solid var(--cv-accent); }
.cv-page .cv-portfolio .cv-travel .cv-award-amount { grid-column:2; grid-row:1/4; align-self:center; font-size:1.4rem; margin:0; }
.cv-page .cv-portfolio .cv-travel .cv-award-title,.cv-page .cv-portfolio .cv-travel .cv-award-detail,.cv-page .cv-portfolio .cv-travel .cv-grant-number { grid-column:1; }
.cv-page .cv-portfolio .cv-publication { min-width:0; margin:0; padding:.95rem 0 1.05rem; border-bottom:1px solid var(--cv-line); text-indent:0; line-height:1.55; }
.cv-page .cv-portfolio .cv-publication.cv-pub-structured { display:grid; grid-template-columns:3.3rem minmax(0,1fr); gap:.75rem; }
.cv-page .cv-portfolio .cv-pub-year { color:var(--cv-accent); font-size:.94rem; font-weight:700; font-variant-numeric:tabular-nums; padding-top:.1rem; }
.cv-page .cv-portfolio .cv-pub-title { font-size:1.12rem; font-weight:700; color:var(--cv-ink); line-height:1.45; margin-bottom:.35rem; }
.cv-page .cv-portfolio .cv-pub-title a { color:var(--cv-ink); }
.cv-page .cv-portfolio .cv-pub-title a:hover { color:var(--cv-accent); }
.cv-page .cv-portfolio .cv-pub-author { color:var(--cv-muted); font-size:.94rem; line-height:1.5; margin-bottom:.25rem; }
.cv-page .cv-portfolio .cv-pub-author strong { color:var(--cv-ink); }
.cv-page .cv-portfolio .cv-pub-journal { color:var(--cv-muted); font-size:.94rem; line-height:1.55; }
.cv-page .cv-portfolio .cv-pub-doi { font-size:.85rem; margin-top:.4rem; overflow-wrap:anywhere; }
.cv-page .cv-portfolio ul.cv-teaching-list { list-style:none; padding:0; margin:1rem 0 0; border-top:1px solid var(--cv-line); }
.cv-page .cv-portfolio .cv-teaching-list li { margin:0; padding:.95rem 0; border-bottom:1px solid var(--cv-line); }
.cv-page .cv-portfolio .cv-teaching-list li.cv-course-structured { display:grid; grid-template-columns:6.4rem minmax(0,1fr); gap:.8rem; }
.cv-page .cv-portfolio .cv-course-code { color:var(--cv-accent); font-weight:700; font-size:.94rem; line-height:1.5; }
.cv-page .cv-portfolio .cv-course-title { font-size:1.05rem; font-weight:700; color:var(--cv-ink); line-height:1.45; }
.cv-page .cv-portfolio .cv-course-meta { font-size:.94rem; color:var(--cv-muted); margin-top:.2rem; }
.cv-page .cv-portfolio ul.cv-service-list { list-style:none; padding:0; margin:0; color:var(--cv-muted); }
.cv-page .cv-portfolio .cv-service-list li { padding:1rem 0; margin:0; border-bottom:1px solid var(--cv-line); font-size:1rem; }
.cv-page .cv-portfolio .cv-service-list strong,.cv-page .cv-portfolio .cv-service-list em { display:block; color:var(--cv-ink); font-size:1.1rem; font-weight:700; font-style:normal; margin:0 0 .3rem; }
@media (max-width: 740px) {
  body.cv-page main.cv-portfolio { padding:2.65rem max(1.4rem,env(safe-area-inset-right)) 3.5rem max(1.4rem,env(safe-area-inset-left)); }
  .cv-page .cv-portfolio .cv-masthead { align-items:flex-start; flex-direction:column; gap:1.2rem; }
  .cv-page .cv-portfolio .cv-sync-note { margin-bottom:1.65rem; }
  .cv-page .cv-portfolio .cv-layout { grid-template-columns:minmax(0,1fr); gap:1.9rem; }
  .cv-page .cv-portfolio .cv-contents { position:static; flex-direction:row; flex-wrap:wrap; border-top:1px solid var(--cv-line); padding-top:1rem; gap:.45rem; }
  .cv-page .cv-portfolio .cv-contents-label { width:100%; padding:0 0 .4rem; }
  .cv-page .cv-portfolio .cv-contents a { min-height:44px; padding:.75rem .85rem; border:1px solid var(--cv-line); border-radius:.4rem; flex-grow:1; justify-content:center; text-align:center; }
  .cv-page .cv-portfolio .cv-contents a[aria-current=true] { border-color:var(--cv-accent); }
}
@media (max-width: 470px) {
  .cv-page .cv-portfolio ul.cv-award-list { grid-template-columns:1fr; }
  .cv-page .cv-portfolio .cv-entry { grid-template-columns:1fr; gap:.55rem; margin:0; padding-bottom:1.5rem; }
  .cv-page .cv-portfolio .cv-entry-date { margin-left:.3rem; }
  .cv-page .cv-portfolio .cv-entry-body { padding-left:1.3rem; }
  .cv-page .cv-portfolio .cv-publication.cv-pub-structured { grid-template-columns:2.6rem minmax(0,1fr); gap:.45rem; }
  .cv-page .cv-portfolio .cv-travel .cv-award-list li.cv-award-structured { display:block; }
  .cv-page .cv-portfolio .cv-travel .cv-award-amount { margin:0 0 .75rem; }
  .cv-page .cv-portfolio .cv-teaching-list li.cv-course-structured { grid-template-columns:5.1rem minmax(0,1fr); gap:.6rem; }
}
@media print {
  body.cv-page main.cv-portfolio { width:100%; padding:0; max-width:none; }
  .cv-page .cv-portfolio .cv-layout { display:block; }
  .cv-page .cv-portfolio .cv-contents,.cv-page .cv-portfolio .cv-pdf { display:none !important; }
  .cv-page .cv-portfolio .cv-panel[hidden] { display:block !important; }
  .cv-page .cv-portfolio .cv-panel + .cv-panel { margin-top:2rem; }
  .cv-page .cv-portfolio .cv-entry,.cv-page .cv-portfolio .cv-publication,.cv-page .cv-portfolio .cv-award-list li { break-inside:avoid; }
}
`;

// Deep links, back/forward and no-JS navigation all work. Do not use hidden
// attributes in the generated document itself; only enhance after JS loads.
const cvScript = `(() => {
  const main = document.querySelector('main.cv-portfolio');
  if (!main) return;
  const links = Array.from(main.querySelectorAll('.cv-contents a[data-cv-target]'));
  const panels = Array.from(main.querySelectorAll('.cv-panel'));
  if (!links.length || !panels.length) return;
  const targetId = () => {
    try { return decodeURIComponent(location.hash.slice(1)); }
    catch { return ''; }
  };
  function select(id) {
    const target = id && document.getElementById(id);
    const selected = (target && target.closest('.cv-panel')) || panels[0];
    panels.forEach(panel => panel.hidden = panel !== selected);
    links.forEach(link => {
      if (link.dataset.cvTarget === selected.dataset.cvTarget) link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    });
  }
  links.forEach(link => link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const id = link.dataset.cvTarget;
    if (targetId() !== id) history.pushState(null,'','#'+encodeURIComponent(id));
    select(id);
    // The mobile section menu sits above the content; keep the selected
    // rubric and the heading in view without jumping past the menu.
    const title = document.getElementById(id);
    if (title && title.getBoundingClientRect().top < 100) title.scrollIntoView({block:'start'});
  }));
  const navigate = () => {
    const id = targetId();
    select(id);
    const target = id && document.getElementById(id);
    if (target && target.closest('.cv-panel')) requestAnimationFrame(() => target.scrollIntoView({block:'start'}));
  };
  window.addEventListener('hashchange', navigate);
  window.addEventListener('popstate', navigate);
  select(targetId());
  if (targetId()) navigate();
})();`;

const groups = [
  { ids:["education","major-grants-and-awards"], en:"Education &amp; doctoral funding", fr:"Formation et financement doctoral" },
  { ids:["publications"], en:"Publications", fr:"Publications" },
  { ids:["competitive-travel-awards","academic-awards-and-honours"], en:"Awards &amp; honours", fr:"Bourses et distinctions" },
  { ids:["teaching-experience"], en:"Teaching experience", fr:"Expérience d’enseignement" },
  { ids:["academic-service","peer-review"], en:"Academic service &amp; peer review", fr:"Services et évaluation par les pairs" },
];

function publicationCards(section: string) {
  return section.replace(/<div class="cv-publication">\s*<p>([\s\S]*?)<\/p>\s*<\/div>/g, (original, citation) => {
    const parts = citation.match(/^([\s\S]+?)\. \((\d{4}[a-z]?)\)\. ([\s\S]+)$/);
    if (!parts) return original; // Unrecognized future citation: retain verbatim.
    const [,authors,year,remaining] = parts;
    const titleAndDetails = remaining.match(/^([\s\S]+?)\. (<em>[\s\S]+)$/);
    if (!titleAndDetails) return original;
    const [,title,details] = titleAndDetails;
    const doi = details.match(/^([\s\S]+?), (<a\b[^>]*href="https:\/\/doi\.org\/[^"]+"[^>]*>doi:[\s\S]+?<\/a>)\.?$/i);
    return '<div class="cv-publication cv-pub-structured"><div class="cv-pub-year">'+year+'</div><div>'+
      '<div class="cv-pub-title">'+title+'</div><div class="cv-pub-author">'+authors+'</div>'+
      '<div class="cv-pub-journal">'+(doi ? doi[1] : details)+'</div>'+
      (doi ? '<div class="cv-pub-doi">'+doi[2]+'</div>' : '')+'</div></div>';
  });
}

function awardCards(section: string, travel: boolean) {
  let rendered = section.replace(/<ul>/, '<ul class="cv-award-list">');
  rendered = rendered.replace(/<li><strong>([\s\S]*?)<\/strong>\. ([\s\S]*?)<\/li>/g, (original,title,details) => {
    const match = details.match(/^(.*?) · ((?:[A-Z]{3} [\d,.]+)|(?:[\d,.   ]+ \$ [A-Z]{2,3}))(?: · (.*?))?\.$/);
    if (!match) return original;
    const [,funder,amount,grant] = match;
    return '<li class="cv-award-structured"><div class="cv-award-amount">'+amount+'</div>'+
      '<div class="cv-award-title">'+title+'</div><div class="cv-award-detail">'+funder+'</div>'+
      (grant ? '<span class="cv-grant-number">'+grant+'</span>' : '')+'</li>';
  });
  return travel ? rendered.replace('class="level2"', 'class="level2 cv-travel"') : rendered;
}

function teachingRows(section: string) {
  return section.replace(/<ul>/g,'<ul class="cv-teaching-list">')
    .replace(/<li><strong>(.*?)<\/strong> — (.*?) \((.*?)\)(.*?)<\/li>/g, (original,code,title,terms,more) => {
      if (!/^[A-Z]+-\d+$/.test(code)) return original;
      return '<li class="cv-course-structured"><span class="cv-course-code">'+code+'</span><div>'+
        '<div class="cv-course-title">'+title+'</div><div class="cv-course-meta">'+terms+more+'</div></div></li>';
    });
}

function transformSection(id: string, section: string) {
  if (id === "education") return section.replace(/(<br>\s*)((?:Parental leave|Congé parental) ·[^<]+)/g,'$1<span class="cv-leave">$2</span>');
  if (id === "publications") return publicationCards(section);
  if (id === "major-grants-and-awards" || id === "competitive-travel-awards") return awardCards(section,id==="competitive-travel-awards");
  if (id === "teaching-experience") return teachingRows(section);
  if (id === "academic-awards-and-honours" || id === "peer-review" || id === "academic-service") return section.replace(/<ul>/g,'<ul class="cv-service-list">')
    .replace(/<\/strong>\. /g,'</strong>').replace(/<\/em> — /g,'</em>');
  return section;
}

export function renderCvPortfolio(html: string, path: string) {
  if (path !== "cv.html" && path !== "fr/cv.html") return html;
  if (html.includes('id="cv-portfolio-style"')) return html; // Re-running post-render is safe.
  const french = path.startsWith("fr/");
  const main = html.match(/<main\b[^>]*id="quarto-document-content"[^>]*>([\s\S]*?)<\/main>/);
  if (!main) return html;
  const body = main[1];
  const heading = body.match(/<section\b[^>]*class="level1 page-heading"[^>]*>[\s\S]*?<\/section>/);
  const intro = body.match(/<div class="cv-intro">([\s\S]*?)<\/div>/);
  if (!heading || !intro) return html;
  const download = intro[1].match(/<p>\s*<a\b[^>]*href="[^"]*files\/cv(?:-fr)?\.pdf"[^>]*>[\s\S]*?<\/a>\s*<\/p>/);
  if (!download) return html;
  const sync = intro[1].replace(download[0],"").trim().replace(/\bORCID\b/,'<strong>ORCID</strong>');
  const start = body.indexOf(intro[0])+intro[0].length;
  const rawSections = body.slice(start).trim();
  const sections = rawSections.split(/(?=<section id="[^"]+" class="level2">)/).filter(Boolean);
  if (!sections.length || !sections.every(section => /^<section id="[^"]+" class="level2">/.test(section))) return html;
  const sectionMap = new Map<string,string>();
  for (const section of sections) {
    const id = section.match(/^<section id="([^"]+)"/)?.[1];
    if (!id || sectionMap.has(id)) return html;
    sectionMap.set(id, transformSection(id, section));
  }
  const panels: string[] = [];
  const nav: string[] = [];
  const consumed = new Set<string>();
  function addGroup(ids: string[], label: string) {
    const present = ids.filter(id => sectionMap.has(id));
    if (!present.length) return;
    const anchor = present[0];
    nav.push('<a href="#'+anchor+'" data-cv-target="'+anchor+'">'+label+'</a>');
    panels.push('<div class="cv-panel" data-cv-target="'+anchor+'">\n'+present.map(id=>sectionMap.get(id)).join("\n")+'\n</div>');
    present.forEach(id=>consumed.add(id));
  }
  for (const group of groups) {
    const present = group.ids.filter(id=>sectionMap.has(id));
    // If a section is absent in future ORCID records, use its actual heading.
    const onlyHeading = group.ids.length>1 && present.length===1 ? sectionMap.get(present[0])?.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] : null;
    addGroup(group.ids, onlyHeading || (french ? group.fr : group.en));
  }
  for (const [id,section] of sectionMap) {
    if (!consumed.has(id)) addGroup([id],section.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] || id);
  }
  const title = heading[0].replace('</section>', '<p class="cv-identity">'+(french?'Candidat au doctorat en linguistique':'Doctoral candidate in Linguistics')+'</p><p class="cv-affiliation">Université Laval</p>'+profileLinks(french)+'</section>');
  const pdf = download[0].replace(/(<a\b[^>]*>)/,'$1<i class="bi bi-download" aria-hidden="true"></i>');
  const lead = body.slice(0,body.indexOf(heading[0]));
  const content = lead+'\n<div class="cv-masthead">'+title+'<div class="cv-pdf">'+pdf+'</div></div>\n'+
    '<div class="cv-sync-note">'+sync+'</div>\n<div class="cv-layout"><nav class="cv-contents" aria-label="'+(french?'Rubriques du CV':'CV sections')+'"><div class="cv-contents-label">'+(french?'Sommaire':'Contents')+'</div>'+nav.join("\n")+'</nav>\n'+
    '<div class="cv-panels">'+panels.join("\n")+'</div></div>\n';
  const opening = main[0].match(/^<main\b[^>]*>/)?.[0] || "";
  if (!opening.includes('class="')) return html;
  const replaced = opening.replace(/class="([^"]*)"/,'class="$1 cv-portfolio"')+content+'</main>';
  const style = '<style id="cv-portfolio-style">\n'+cvStyle+'\n</style>\n';
  // Insert before the localization-owned metadata, after Quarto CSS. This
  // preserves CSS precedence and keeps repeated localization byte-stable.
  const boundary = /(?=<link rel="canonical" href=|<meta property="og:url" content=|<\/head>)/;
  return html.replace(main[0],()=>replaced)
    .replace(boundary,()=>style)
    .replace('</body>',()=>'<script id="cv-portfolio-script">\n'+cvScript+'\n</script>\n</body>');
}
