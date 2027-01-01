import { renderCvPortfolio } from "../scripts/cv-portfolio.ts";
import { localizePage } from "../scripts/localize-site.ts";

function assert(condition: unknown, message: string) {
  if (!condition) throw Error(message);
}
function fixture(fr = false) {
  return `<!doctype html><html lang="${fr?"fr-CA":"en"}"><head><title>CV</title><meta name="description" content="Academic CV"></head><body class="cv-page"><header id="quarto-header"><div class="quarto-navbar-tools"></div></header>
<main class="content column-page" id="quarto-document-content"><header id="title-block-header"></header>
<section id="curriculum-vitae" class="level1 page-heading"><h1>Curriculum vitae</h1></section>
<div class="cv-intro"><p>ORCID synchronization</p><p><a href="${fr?"../":""}files/cv${fr?"-fr":""}.pdf" class="btn btn-primary rounded">PDF</a></p></div>
<section id="education" class="level2"><h2>Education</h2><div class="cv-entry"><div class="cv-entry-date"><p>2022–present</p></div><div class="cv-entry-body"><p><strong>PhD</strong></p><p>Université Laval<br>${fr?"Congé parental":"Parental leave"} · 2026–2027</p></div></div></section>
<section id="publications" class="level2"><h2>Publications</h2><section id="articles" class="level3"><h3>Articles</h3>
<div class="cv-publication"><p><strong>Gabriel Frazer-McKee</strong>. (2026). <a href="https://example.org/article">Title</a>. <em>Journal</em>, 1, <a href="https://doi.org/10.1234/abc">doi:10.1234/abc</a>.</p></div>
<div class="cv-publication"><p>Unexpected future citation</p></div></section></section>
<section id="major-grants-and-awards" class="level2"><h2>Funding</h2><ul><li><strong>Grant</strong>. Funder · 2023–2028 · ${fr?"120 000 $ CA":"CAD 120,000"} · Grant no. 123.</li></ul></section>
<section id="teaching-experience" class="level2"><h2>Teaching</h2><p>Lecturer</p><ul><li><strong>ANG-1002</strong> — Course (2025) · Co-taught in 2022</li></ul></section>
<section id="future-section" class="level2"><h2>Future section</h2><p>Future entry</p></section>
</main></body></html>`;
}
Deno.test("CV portfolios preserve bilingual links, all section IDs and ORCID entries", () => {
  for (const path of ["cv.html","fr/cv.html"]) {
    const french = path.startsWith("fr/");
    const original = fixture(french);
    const converted = localizePage(original,path);
    assert(converted.includes('class="content column-page cv-portfolio"'),"New layout absent");
    assert(converted.includes(french?"Candidat au doctorat en linguistique":"Doctoral candidate in Linguistics"),"Wrong masthead locale");
    for (const value of ['href="https://example.org/article"','href="https://doi.org/10.1234/abc"','href="'+(french?"../":"")+'files/cv'+(french?'-fr':'')+'.pdf"','Grant no. 123','Co-taught in 2022','Unexpected future citation','Future entry','href="#future-section"','id="articles"','id="site-structured-data"','class="cv-leave"']) assert(converted.includes(value),"Lost "+value);
    assert(converted.includes('class="cv-pub-structured"') || converted.includes('class="cv-publication cv-pub-structured"'),"Publication no longer structured");
    assert(converted.includes('class="cv-award-amount">'+(french?"120 000 $ CA":"CAD 120,000")),"Currency missing");
    assert(!/<div class="cv-panel"[^>]*\bhidden\b/.test(converted),"Content hidden before JS");
    assert(localizePage(converted,path)===converted,"Repeated processing changed CV");
  }
});
Deno.test("CV rendering is scoped, and unfamiliar markup falls back without losing content", () => {
  const original = fixture();
  assert(renderCvPortfolio(original,"about.html")===original,"Non CV edited");
  const unknown = original.replace('class="level1 page-heading"','class="page-heading"');
  assert(renderCvPortfolio(unknown,"cv.html")===unknown,"Unrecognized markup should be preserved");
});
