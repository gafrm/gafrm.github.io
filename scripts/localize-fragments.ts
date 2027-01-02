// Run after fetch-orcid.ts, including when it uses its cached results.
// Bibliographic titles, course titles, authors and links stay in their original language.
const headings = {
  "Education": "Formation",
  "Peer-Reviewed Journal Articles": "Articles dans des revues avec comité de lecture",
  "Editorials in Student Journals": "Éditoriaux dans des revues étudiantes",
  "Book Chapters": "Chapitres d’ouvrage",
  "Conference Proceedings": "Actes de colloque",
  "Working Papers": "Documents de travail",
  "Theses": "Mémoires et thèses",
  "Editorial Work": "Direction éditoriale",
  "Funding": "Financement",
  "Major Doctoral Research Funding": "Financement doctoral principal",
  "Academic Awards and Honours": "Bourses et distinctions universitaires",
  "Competitive Travel Awards": "Bourses de mobilité obtenues sur concours",
  "Peer Review": "Évaluation par les pairs",
  "Academic Service": "Services à la communauté universitaire",
  "Teaching Experience": "Expérience d’enseignement"
};
const labels = [
  [
    "2022–present",
    "2022–aujourd’hui"
  ],
  [
    "PhD in Linguistics",
    "Doctorat en linguistique"
  ],
  [
    "MA in Linguistics",
    "Maîtrise en linguistique"
  ],
  [
    "Québec City, Canada",
    "Québec, Canada"
  ],
  [
    "Co-supervisor:",
    "Codirecteur :"
  ],
  [
    "Supervisor:",
    "Directeur :"
  ],
  [
    "Parental leave",
    "Congé parental"
  ],
  [
    "March 2026 – February 2027",
    "mars 2026 – février 2027"
  ],
  [
    "Unpublished",
    "Non publié"
  ],
  [
    "SSHRC Doctoral Fellowship",
    "Bourse de doctorat du CRSH"
  ],
  [
    "Social Sciences and Humanities Research Council of Canada",
    "Conseil de recherches en sciences humaines du Canada"
  ],
  [
    "Social Sciences and Humanities Research Council",
    "Conseil de recherches en sciences humaines"
  ],
  [
    "Certificate of Merit — Computer Science Internship",
    "Certificat de mérite — stage en informatique"
  ],
  [
    "Honour Roll — Master's Thesis",
    "Tableau d’honneur — mémoire de maîtrise"
  ],
  [
    "Pierre J. Durand Doctoral Admission Award",
    "Bourse d’admission au doctorat Pierre-J.-Durand"
  ],
  [
    "Canada Research Training Awards – Research Stay Supplements (CRTA-RSS)",
    "Bourses de formation en recherche au Canada – Suppléments pour séjour de recherche"
  ],
  [
    "SSHRC General Fund for Graduate Studies Scholarship",
    "Bourse du Fonds général d’études supérieures du CRSH"
  ],
  [
    "Research or Training Abroad Scholarship",
    "Bourse de recherche ou de formation à l’étranger"
  ],
  [
    "Funder:",
    "Organisme subventionnaire :"
  ],
  [
    "Grant no.",
    "No de subvention"
  ],
  [
    "Editor-in-chief of JDL 2024-2025 Proceedings",
    "Rédacteur en chef des Actes des JDL 2024-2025"
  ],
  [
    "Conference organizer",
    "Organisateur de colloque"
  ],
  [
    "Department of Languages, Linguistics, and Translation",
    "Département de langues, linguistique et traduction"
  ],
  [
    "Lecturer",
    "Chargé de cours"
  ],
  [
    "Co-taught in",
    "En coenseignement en"
  ],
  [
    "–present",
    "–aujourd’hui"
  ]
];
const publicationLabels = {
  "Journal article": "Article de revue",
  "Book chapter": "Chapitre d’ouvrage",
  "Edited journal issue": "Numéro de revue dirigé",
  "Thesis": "Mémoire ou thèse",
  "Conference paper": "Communication publiée",
  "Unpublished": "Non publié",
  "Open DOI": "Ouvrir le DOI",
  "Publication selection is synchronized with": "La liste de publications est synchronisée avec",
  "Forthcoming": "À paraître",
  "Preprint": "Prépublication",
  "Report": "Rapport",
  "Dataset": "Jeu de données",
  "Working paper": "Document de travail",
  "Book": "Ouvrage",
  "Other": "Autre",
  "Conference abstract": "Résumé de communication",
  "Conference poster": "Affiche scientifique"
};
const escRe = x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
function replacePairs(v,pairs){let p=pairs.filter(([a,b])=>a!==b).sort((a,b)=>b[0].length-a[0].length);const lookup=Object.fromEntries(p);return v.replace(new RegExp(p.map(([a])=>escRe(a)).join("|"),"g"),m=>lookup[m])}
function cvMoney(v){return v.replace(/CAD (\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?/g,(_,n,c)=>n.replaceAll(","," ")+(c?","+c:"")+" $ CA")}
function localizeCv(value) {
  let inCitation = false;
  return value.split("\n").map(line => {
    if (line === "::: {.cv-publication}") { inCitation = true; return line; }
    if (inCitation) {
      if (line === ":::") inCitation = false;
      return line.replace("*Unpublished*", "*Non publié*");
    }
    const heading = line.match(/^(#{2,3} )(.+)$/);
    if (heading) {
      const [, label, anchor = ""] = heading[2].match(/^(.*?)( \{#[^}]+\})?$/);
      // Keep CV section IDs aligned between languages for portfolio navigation and PDF generation.
      const stableAnchor = anchor || (headings[label] ? " {#" + label.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") + "}" : "");
      return heading[1] + (headings[label] || label) + stableAnchor;
    }
    // Preserve URLs even if a future record has an English label in its link path.
    const urls = [];
    line = line.replace(/https?:\/\/[^\s)]+/g, url => "@@URL" + (urls.push(url)-1) + "@@");
    return cvMoney(replacePairs(line, labels))
      .replace(/( — )(Reviewer|Editor|Review chair|Review-panel member|Review organizer);/g, (_, prefix, role) => prefix + ({
        "Reviewer": "Évaluateur", "Editor": "Rédacteur", "Review chair": "Président du comité d’évaluation",
        "Review-panel member": "Membre du comité d’évaluation", "Review organizer": "Organisateur de l’évaluation"
      })[role] + " ;")
      .replace(/(\d+) reviews?\b/g, (_, n) => n + " évaluation" + (n === "1" ? "" : "s"))
      .replace(/\bW(\d{4})\b/g, "H$1")
      .replace(/([AH]\d{4}) and (?=[AH]\d{4})/g, "$1 et ")
      .replace(/@@URL(\d+)@@/g, (_, i) => urls[i]);
  }).join("\n");
}
function localizePublications(value) {
  return value
    .replace(/(<span class="publication-type">)([^<]+)(<\/span>)/g, (_, a,b,c) => a + (publicationLabels[b] || b) + c)
    .replace("<cite>Unpublished</cite>", "<cite>Non publié</cite>")
    .replaceAll('aria-label="Open DOI"', 'aria-label="Ouvrir le DOI"')
    .replace("Publication selection is synchronized with", "La liste de publications est synchronisée avec")
    .replace("<h2>Forthcoming</h2>", "<h2>À paraître</h2>");
}
for (const [name, translate] of [["cv-orcid",localizeCv],["publications",localizePublications]]) {
  const content = translate(await Deno.readTextFile("_generated/" + name + ".md"));
  await Deno.writeTextFile("_generated/" + name + "-fr.md", content);
}
