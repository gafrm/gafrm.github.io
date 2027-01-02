// Build polished Quarto publication and CV fragments from Gabriel Frazer-McKee's public ORCID record.
//
// Source hierarchy:
// 1. ORCID determines which public works belong on the page.
// 2. Crossref, DataCite, and DOI content negotiation supply bibliographic metadata.
// 3. An optional ORCID Public API token can supply full ORCID contributor records.
// 4. _data/publication-overrides.json corrects incomplete or malformed records.

const ORCID_ID = "0000-0002-0860-6192";
const ORCID_URL = `https://orcid.org/${ORCID_ID}`;
const ORCID_API_BASE = `https://pub.orcid.org/v3.0/${ORCID_ID}`;
const PUBLICATIONS_OUTPUT_FILE = "_generated/publications.md";
const CV_OUTPUT_FILE = "_generated/cv-orcid.md";
const OVERRIDES_FILE = "_data/publication-overrides.json";
const CV_MANUAL_FILE = "_data/cv-manual.json";

const MAX_AUTHORS_BEFORE_TRUNCATION = 12;
const LEADING_AUTHORS_IN_TRUNCATED_LIST = 5;

const EXCLUDED_TYPES = new Set([
  "conference-abstract",
  "conference-poster",
  "conference-presentation",
  "lecture-speech",
]);

const TYPE_LABELS = new Map([
  ["journal-article", "Journal article"],
  ["book-chapter", "Book chapter"],
  ["book", "Book"],
  ["edited-book", "Edited book"],
  ["conference-paper", "Conference paper"],
  ["dissertation-thesis", "Thesis"],
  ["report", "Report"],
  ["preprint", "Preprint"],
  ["working-paper", "Working paper"],
  ["dictionary-entry", "Dictionary entry"],
  ["encyclopedia-entry", "Encyclopedia entry"],
  ["review", "Review"],
  ["other", "Scholarly output"],
  ["journal-issue", "Edited journal issue"],
]);

async function fileExists(path) {
  try {
    await Deno.stat(path);
    return true;
  } catch {
    return false;
  }
}

// During incremental preview, reuse the existing generated fragment.
// A full `quarto render` or `quarto run scripts/fetch-orcid.ts` refreshes it.
const isPreRender = Deno.env.get("QUARTO_PROJECT_INPUT_FILES") !== undefined;
const isFullRender = Deno.env.get("QUARTO_PROJECT_RENDER_ALL") === "1";

if (
  isPreRender &&
  !isFullRender &&
  await fileExists(PUBLICATIONS_OUTPUT_FILE) &&
  await fileExists(CV_OUTPUT_FILE)
) {
  console.log("Using cached ORCID publication and CV fragments.");
  Deno.exit(0);
}

function value(node) {
  return typeof node?.value === "string" ? node.value.trim() : "";
}

function textValue(node) {
  if (typeof node === "string") return node.trim();
  return value(node);
}

function htmlEscape(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeName(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeTitle(text) {
  return normalizeName(text);
}

function isGabriel(name) {
  const normalized = normalizeName(name);
  return (
    normalized.includes("gabriel") &&
    (
      normalized.includes("frazer mckee") ||
      normalized === "gabriel mckee"
    )
  );
}

function authorFullName(author) {
  const literal = String(author?.literal ?? author?.name ?? "").trim();
  return literal || [author?.given, author?.family].filter(Boolean).join(" ").trim();
}

function deduplicateAuthors(authors) {
  const seen = new Set();
  const output = [];

  for (const author of authors ?? []) {
    const fullName = authorFullName(author);
    const key = normalizeName(fullName);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push(author);
  }

  return output;
}

function formatAuthorHtml(author) {
  const fullName = authorFullName(author);
  if (!fullName) return "";

  const escaped = htmlEscape(fullName);
  return isGabriel(fullName)
    ? `<strong class="publication-me">${escaped}</strong>`
    : escaped;
}

function joinAuthorsHtml(rawAuthors) {
  const authors = deduplicateAuthors(rawAuthors);
  const names = authors.map(formatAuthorHtml).filter(Boolean);

  if (names.length === 0) {
    return '<strong class="publication-me">Gabriel Frazer-McKee</strong>';
  }
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} <span class="author-amp">&amp;</span> ${names[1]}`;

  if (names.length <= MAX_AUTHORS_BEFORE_TRUNCATION) {
    return `${names.slice(0, -1).join(", ")}, <span class="author-amp">&amp;</span> ${names.at(-1)}`;
  }

  const gabrielIndex = authors.findIndex((author) => isGabriel(authorFullName(author)));
  const firstAuthors = names.slice(0, LEADING_AUTHORS_IN_TRUNCATED_LIST);
  const finalAuthor = names.at(-1);

  if (
    gabrielIndex >= 0 &&
    (
      gabrielIndex < LEADING_AUTHORS_IN_TRUNCATED_LIST ||
      gabrielIndex === names.length - 1
    )
  ) {
    return `${firstAuthors.join(", ")}, <span class="author-ellipsis">…</span>, <span class="author-amp">&amp;</span> ${finalAuthor}`;
  }

  if (gabrielIndex >= 0) {
    return `${firstAuthors.join(", ")}, <span class="author-ellipsis">…</span>, ${names[gabrielIndex]}, <span class="author-ellipsis">…</span>, <span class="author-amp">&amp;</span> ${finalAuthor}`;
  }

  return `${firstAuthors.join(", ")}, <span class="author-ellipsis">…</span>, <span class="author-amp">&amp;</span> ${finalAuthor}`;
}

function normalizeDoi(rawDoi) {
  return String(rawDoi ?? "")
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .toLowerCase();
}

function doiUrl(doi) {
  const [prefix, ...suffix] = doi.split("/");
  return `https://doi.org/${prefix}/${suffix.map(encodeURIComponent).join("/")}`;
}

function externalIds(work) {
  return work?.["external-ids"]?.["external-id"] ?? [];
}

function findDoi(work) {
  const doiRecord = externalIds(work).find((item) => {
    const type = String(item?.["external-id-type"] ?? "").toLowerCase();
    const relationship = String(item?.["external-id-relationship"] ?? "").toLowerCase();
    return type === "doi" && relationship !== "part-of";
  });

  return normalizeDoi(doiRecord?.["external-id-value"]);
}

function fallbackUrl(work) {
  const directUrl = value(work?.url);
  if (directUrl) return directUrl;

  for (const item of externalIds(work)) {
    const url = value(item?.["external-id-url"]);
    if (url) return url;
  }

  return "";
}

function preferredSummary(group) {
  const summaries = group?.["work-summary"] ?? [];

  return summaries.reduce((preferred, candidate) => {
    if (!preferred) return candidate;
    const preferredIndex = Number(preferred?.["display-index"] ?? 0);
    const candidateIndex = Number(candidate?.["display-index"] ?? 0);
    return candidateIndex > preferredIndex ? candidate : preferred;
  }, null);
}

function firstString(input) {
  if (Array.isArray(input)) return String(input[0] ?? "").trim();
  return String(input ?? "").trim();
}

function orcidSummaryMetadata(summary) {
  const title = value(summary?.title?.title) || "Untitled work";
  const subtitle = value(summary?.title?.subtitle);
  const fullTitle = subtitle ? `${title}: ${subtitle}` : title;
  const year = Number(value(summary?.["publication-date"]?.year)) || 0;
  const venue = value(summary?.["journal-title"]);
  const type = String(summary?.type ?? "other");
  const doi = findDoi(summary);

  return {
    title: fullTitle,
    originalTitle: fullTitle,
    year,
    venue,
    type,
    doi,
    url: doi ? doiUrl(doi) : fallbackUrl(summary),
    authors: [],
    volume: "",
    issue: "",
    pages: "",
    publisher: "",
    metadataSource: "ORCID summary",
  };
}

function orcidContributorName(contributor) {
  const creditName = value(contributor?.["credit-name"]);
  if (creditName) return { literal: creditName };

  const given = value(contributor?.["contributor-orcid"]?.["given-names"]);
  const family = value(contributor?.["contributor-orcid"]?.["family-name"]);
  if (given || family) return { given, family };

  return null;
}

function authorsFromFullOrcidWork(work) {
  const contributors = work?.contributors?.contributor ?? [];
  if (!Array.isArray(contributors) || contributors.length === 0) return [];

  const explicitAuthors = contributors.filter((contributor) => {
    const role = String(
      contributor?.["contributor-attributes"]?.["contributor-role"] ?? ""
    ).toLowerCase();

    return role === "author";
  });

  const selected = explicitAuthors.length > 0 ? explicitAuthors : contributors;
  return deduplicateAuthors(selected.map(orcidContributorName).filter(Boolean));
}

function orcidApiHeaders() {
  const token = Deno.env.get("ORCID_ACCESS_TOKEN");
  if (!token) return null;

  return {
    Accept: "application/vnd.orcid+json",
    Authorization: `Bearer ${token}`,
  };
}

async function fetchOrcidApiJson(endpoint) {
  const headers = orcidApiHeaders();
  if (!headers) return null;

  const cleanEndpoint = String(endpoint ?? "").replace(/^\/+/, "");
  const url = `${ORCID_API_BASE}/${cleanEndpoint}`;
  const response = await fetch(url, {
    redirect: "follow",
    headers,
  });

  if (!response.ok) {
    throw new Error(`ORCID API ${cleanEndpoint} request failed (${response.status})`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    throw new Error(
      `ORCID API ${cleanEndpoint} request returned ${contentType || "non-JSON content"}`
    );
  }

  return await response.json();
}

async function fullOrcidItem(endpoint, summary) {
  const putCode = summary?.["put-code"];
  if (!putCode) return null;
  return await fetchOrcidApiJson(`${endpoint}/${putCode}`);
}

async function fullOrcidWork(summary) {
  return await fullOrcidItem("work", summary);
}

function cslMetadata(csl, source) {
  const authors = deduplicateAuthors(Array.isArray(csl?.author) ? csl.author : []);
  return {
    title: firstString(csl?.title),
    year: Number(csl?.issued?.["date-parts"]?.[0]?.[0]) || 0,
    venue: firstString(csl?.["container-title"]),
    authors,
    volume: String(csl?.volume ?? "").trim(),
    issue: String(csl?.issue ?? "").trim(),
    pages: String(csl?.page ?? csl?.["article-number"] ?? "").trim(),
    publisher: String(csl?.publisher ?? "").trim(),
    metadataSource: source,
  };
}

async function crossrefMetadata(doi) {
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "gafrm-publications/1.0 (https://gafrm.github.io/)",
    },
  });

  if (!response.ok) throw new Error(`Crossref request failed (${response.status})`);

  const data = await response.json();
  const item = data?.message;
  if (!item) throw new Error("Crossref response contained no work");

  const authors = deduplicateAuthors(
    (item.author ?? []).map((author) => ({
      given: String(author?.given ?? "").trim(),
      family: String(author?.family ?? "").trim(),
    }))
  );

  return {
    title: firstString(item.title),
    year: Number(
      item?.published?.["date-parts"]?.[0]?.[0] ??
      item?.issued?.["date-parts"]?.[0]?.[0]
    ) || 0,
    venue: firstString(item["container-title"]),
    authors,
    volume: String(item.volume ?? "").trim(),
    issue: String(item.issue ?? "").trim(),
    pages: String(item.page ?? item["article-number"] ?? "").trim(),
    publisher: String(item.publisher ?? "").trim(),
    metadataSource: "Crossref",
  };
}

async function dataciteMetadata(doi) {
  const url = `https://api.datacite.org/dois/${encodeURIComponent(doi)}`;
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.api+json" },
  });

  if (!response.ok) throw new Error(`DataCite request failed (${response.status})`);

  const data = await response.json();
  const attributes = data?.data?.attributes;
  if (!attributes) throw new Error("DataCite response contained no attributes");

  const authors = deduplicateAuthors(
    (attributes.creators ?? []).map((creator) => {
      const given = String(creator?.givenName ?? "").trim();
      const family = String(creator?.familyName ?? "").trim();
      const name = String(creator?.name ?? "").trim();
      return given || family ? { given, family } : { literal: name };
    })
  );

  const titleRecord = Array.isArray(attributes.titles)
    ? attributes.titles.find((item) => !item?.titleType) ?? attributes.titles[0]
    : null;

  return {
    title: String(titleRecord?.title ?? "").trim(),
    year: Number(attributes.publicationYear) || 0,
    venue: String(attributes.container?.title ?? attributes.publisher ?? "").trim(),
    authors,
    volume: String(attributes.container?.volume ?? "").trim(),
    issue: String(attributes.container?.issue ?? "").trim(),
    pages: String(
      attributes.container?.firstPage && attributes.container?.lastPage
        ? `${attributes.container.firstPage}–${attributes.container.lastPage}`
        : attributes.container?.firstPage ?? ""
    ).trim(),
    publisher: String(attributes.publisher ?? "").trim(),
    metadataSource: "DataCite",
  };
}

async function negotiatedDoiMetadata(doi) {
  const response = await fetch(doiUrl(doi), {
    redirect: "follow",
    headers: {
      Accept: "application/vnd.citationstyles.csl+json",
    },
  });

  if (!response.ok) {
    throw new Error(`DOI content negotiation failed (${response.status})`);
  }

  return cslMetadata(await response.json(), "DOI CSL");
}

function metadataScore(candidate) {
  if (!candidate) return -1;

  let score = 0;
  score += (candidate.authors?.length ?? 0) * 100;
  if (candidate.title) score += 20;
  if (candidate.venue) score += 10;
  if (candidate.year) score += 5;
  if (candidate.volume) score += 2;
  if (candidate.issue) score += 2;
  if (candidate.pages) score += 3;
  return score;
}

async function bestDoiMetadata(doi) {
  const loaders = [
    () => crossrefMetadata(doi),
    () => dataciteMetadata(doi),
    () => negotiatedDoiMetadata(doi),
  ];

  const candidates = [];

  for (const load of loaders) {
    try {
      candidates.push(await load());
    } catch {
      // Registries do not all contain every DOI. Silence individual misses.
    }
  }

  if (candidates.length === 0) {
    throw new Error("no DOI metadata source returned a record");
  }

  return candidates.sort((a, b) => metadataScore(b) - metadataScore(a))[0];
}

async function loadOverrides() {
  if (!await fileExists(OVERRIDES_FILE)) return {};

  const raw = await Deno.readTextFile(OVERRIDES_FILE);
  const parsed = JSON.parse(raw);
  return parsed && typeof parsed === "object" ? parsed : {};
}

async function loadCvManualData() {
  if (!await fileExists(CV_MANUAL_FILE)) {
    return { education: [], courses: [], courseTerms: {}, publicationVersions: [], honours: [] };
  }

  const raw = await Deno.readTextFile(CV_MANUAL_FILE);
  const parsed = JSON.parse(raw);

  return {
    education: Array.isArray(parsed?.education) ? parsed.education : [],
    courses: Array.isArray(parsed?.courses) ? parsed.courses : [],
    courseTerms: parsed?.courseTerms ?? {},
    publicationVersions: Array.isArray(parsed?.publicationVersions) ? parsed.publicationVersions : [],
    honours: Array.isArray(parsed?.honours) ? parsed.honours : [],
  };
}

function applyOverride(work, override) {
  if (!override || typeof override !== "object") return work;

  return {
    ...work,
    ...override,
    authors: Array.isArray(override.authors)
      ? deduplicateAuthors(override.authors)
      : work.authors,
    metadataSource: "local correction",
  };
}

function applyAllOverrides(work, summary, overrides) {
  const keys = [
    `title:${normalizeTitle(work.originalTitle)}`,
    `title:${normalizeTitle(work.title)}`,
    `orcid-put-code:${summary?.["put-code"]}`,
    work.doi,
  ].filter(Boolean);

  let corrected = work;
  for (const key of keys) {
    corrected = applyOverride(corrected, overrides[key]);
  }
  return corrected;
}

async function enrichWork(summary, overrides) {
  let work = orcidSummaryMetadata(summary);

  try {
    const fullWork = await fullOrcidWork(summary);

    if (fullWork) {
      const orcidAuthors = authorsFromFullOrcidWork(fullWork);
      if (orcidAuthors.length > 0) work.authors = orcidAuthors;
      work.url = work.url || fallbackUrl(fullWork);
      work.doi = work.doi || findDoi(fullWork);
      work.metadataSource = "full ORCID work";
    }
  } catch (error) {
    console.warn(`Could not retrieve full ORCID item ${summary?.["put-code"]}: ${error.message}`);
  }

  if (work.doi) {
    try {
      const doiRecord = await bestDoiMetadata(work.doi);

      work = {
        ...work,
        title: doiRecord.title || work.title,
        year: doiRecord.year || work.year,
        venue: doiRecord.venue || work.venue,
        authors: doiRecord.authors?.length ? doiRecord.authors : work.authors,
        volume: doiRecord.volume || work.volume,
        issue: doiRecord.issue || work.issue,
        pages: doiRecord.pages || work.pages,
        publisher: doiRecord.publisher || work.publisher,
        url: work.url || doiUrl(work.doi),
        metadataSource: doiRecord.metadataSource,
      };
    } catch (error) {
      if (!overrides[work.doi]) {
        console.warn(`Could not enrich DOI ${work.doi}: ${error.message}`);
      }
    }
  }

  work = applyAllOverrides(work, summary, overrides);

  if (!Array.isArray(work.authors) || work.authors.length === 0) {
    console.warn(`Author metadata needs review: ${work.title}`);
    work.authors = [{ given: "Gabriel", family: "Frazer-McKee" }];
  }

  return work;
}

function venueText(work) {
  const pieces = [];
  const venue = work.venue || work.publisher;

  if (venue) pieces.push(`<cite>${htmlEscape(venue)}</cite>`);

  let volumeIssue = "";
  if (work.volume) volumeIssue += htmlEscape(work.volume);
  if (work.issue) volumeIssue += `(${htmlEscape(work.issue)})`;
  if (volumeIssue) pieces.push(volumeIssue);

  if (work.pages) pieces.push(htmlEscape(work.pages));

  return pieces.join(", ");
}

function renderWork(work) {
  const title = htmlEscape(work.title);
  const titleHtml = work.url
    ? `<a class="publication-title" href="${htmlEscape(work.url)}">${title}</a>`
    : `<span class="publication-title">${title}</span>`;

  const typeLabel = TYPE_LABELS.get(work.type) ?? work.type.replaceAll("-", " ");
  const metaPieces = [];

  const venue = venueText(work);
  if (venue) metaPieces.push(`<span class="publication-venue">${venue}</span>`);

  metaPieces.push(`<span class="publication-type">${htmlEscape(typeLabel)}</span>`);

  if (work.doi) {
    metaPieces.push(
      `<a class="publication-doi" href="${htmlEscape(doiUrl(work.doi))}" aria-label="Open DOI">DOI</a>`
    );
  }

  return [
    '<article class="publication-entry">',
    `  <div class="publication-title-row">${titleHtml}</div>`,
    `  <div class="publication-authors">${joinAuthorsHtml(work.authors)}</div>`,
    `  <div class="publication-meta">${metaPieces.join('<span class="publication-dot">·</span>')}</div>`,
    "</article>",
  ].join("\n");
}

function renderPublicationList(works) {
  const byYear = new Map();

  for (const work of works) {
    const yearLabel = work.year || "Forthcoming";
    if (!byYear.has(yearLabel)) byYear.set(yearLabel, []);
    byYear.get(yearLabel).push(work);
  }

  const years = [...byYear.keys()].sort((a, b) => {
    if (typeof a === "number" && typeof b === "number") return b - a;
    if (typeof a === "number") return -1;
    if (typeof b === "number") return 1;
    return String(a).localeCompare(String(b));
  });

  const output = ['<div class="publications-list">'];

  for (const year of years) {
    output.push(
      '<section class="publication-year">',
      `  <h2>${htmlEscape(year)}</h2>`,
      '  <div class="publication-year-entries">'
    );

    const yearWorks = byYear.get(year).sort((a, b) =>
      a.title.localeCompare(b.title, "en", { sensitivity: "base" })
    );

    for (const work of yearWorks) {
      output.push(renderWork(work));
    }

    output.push("  </div>", "</section>");
  }

  output.push(
    "</div>",
    `<p class="publications-source">Publication selection is synchronized with <a href="${ORCID_URL}">ORCID</a>.</p>`,
    ""
  );

  return output.join("\n");
}


function markdownEscape(text) {
  return String(text ?? "")
    .replaceAll("\\", "\\\\")
    .replaceAll("*", "\\*")
    .replaceAll("_", "\\_")
    .replaceAll("[", "\\[")
    .replaceAll("]", "\\]");
}

function formatAuthorMarkdown(author) {
  const fullName = authorFullName(author);
  if (!fullName) return "";

  const escaped = markdownEscape(fullName);
  return isGabriel(fullName) ? `**${escaped}**` : escaped;
}

function joinAuthorsMarkdown(rawAuthors) {
  const authors = deduplicateAuthors(rawAuthors);
  const names = authors.map(formatAuthorMarkdown).filter(Boolean);

  if (names.length === 0) return "**Gabriel Frazer-McKee**";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;

  if (names.length <= MAX_AUTHORS_BEFORE_TRUNCATION) {
    return `${names.slice(0, -1).join(", ")}, & ${names.at(-1)}`;
  }

  const gabrielIndex = authors.findIndex((author) => isGabriel(authorFullName(author)));
  const firstAuthors = names.slice(0, LEADING_AUTHORS_IN_TRUNCATED_LIST);
  const finalAuthor = names.at(-1);

  if (
    gabrielIndex >= 0 &&
    (gabrielIndex < LEADING_AUTHORS_IN_TRUNCATED_LIST || gabrielIndex === names.length - 1)
  ) {
    return `${firstAuthors.join(", ")}, …, & ${finalAuthor}`;
  }

  if (gabrielIndex >= 0) {
    return `${firstAuthors.join(", ")}, …, ${names[gabrielIndex]}, …, & ${finalAuthor}`;
  }

  return `${firstAuthors.join(", ")}, …, & ${finalAuthor}`;
}

function asArray(input) {
  if (Array.isArray(input)) return input;
  return input == null ? [] : [input];
}

function preferredSummaryFromList(rawSummaries) {
  const summaries = asArray(rawSummaries).filter(Boolean);

  return summaries.reduce((preferred, candidate) => {
    if (!preferred) return candidate;
    const preferredIndex = Number(preferred?.["display-index"] ?? 0);
    const candidateIndex = Number(candidate?.["display-index"] ?? 0);
    return candidateIndex > preferredIndex ? candidate : preferred;
  }, null);
}

function nestedActivitySummaries(node, summaryKey) {
  if (node == null) return [];

  if (Array.isArray(node)) {
    return node.flatMap((item) => nestedActivitySummaries(item, summaryKey));
  }

  if (typeof node !== "object") return [];

  // Some ORCID sections are flat:
  //   group -> funding-summary
  //
  // Peer review is nested:
  //   group -> peer-review-group -> peer-review-summary
  //
  // Whenever a container directly owns the requested summary key, choose the
  // preferred source within that container. Otherwise continue descending.
  if (Object.prototype.hasOwnProperty.call(node, summaryKey)) {
    const preferred = preferredSummaryFromList(node[summaryKey]);
    return preferred ? [preferred] : [];
  }

  return Object.values(node).flatMap((child) =>
    nestedActivitySummaries(child, summaryKey)
  );
}

function deduplicateActivitySummaries(summaries) {
  const seen = new Set();

  return summaries.filter((summary) => {
    const putCode = String(summary?.["put-code"] ?? "").trim();
    const path = String(summary?.path ?? "").trim();
    const key = putCode || path || JSON.stringify(summary);

    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function activitySummaries(record, sectionKey, summaryKey) {
  const section = record?.["activities-summary"]?.[sectionKey];
  return deduplicateActivitySummaries(
    nestedActivitySummaries(section, summaryKey)
  );
}

function sectionSummaries(section, summaryKey) {
  const groups = asArray(section?.group);
  const summaries = deduplicateActivitySummaries(
    groups.flatMap((group) => nestedActivitySummaries(group, summaryKey))
  );

  if (groups.length > 0 && summaries.length === 0) {
    const keys = [...new Set(groups.flatMap((group) => Object.keys(group ?? {})))];
    console.warn(
      `ORCID returned ${groups.length} activity group(s), but no ${summaryKey} entries were parsed. Group keys: ${keys.join(", ")}`
    );
  }

  return summaries;
}

async function fetchActivitySummaries(record, sectionKey, summaryKey) {
  // Prefer the dedicated ORCID API section endpoint. The public record JSON
  // served by orcid.org can omit activity sections even when they are visible
  // on the ORCID profile page.
  try {
    const section = await fetchOrcidApiJson(sectionKey);
    const direct = sectionSummaries(section, summaryKey);
    if (direct.length > 0) return direct;
  } catch (error) {
    console.warn(`Could not retrieve ORCID ${sectionKey}: ${error.message}`);
  }

  return activitySummaries(record, sectionKey, summaryKey);
}

function datePart(date, part) {
  return value(date?.[part]);
}

function dateYear(date) {
  return Number(datePart(date, "year")) || 0;
}

function formatYearRange(startDate, endDate) {
  const startYear = dateYear(startDate);
  const endYear = dateYear(endDate);

  if (startYear && endYear && startYear !== endYear) return `${startYear}–${endYear}`;
  if (startYear) return String(startYear);
  if (endYear) return String(endYear);
  return "";
}

function titleFromNode(node, fallback = "Untitled") {
  const title = value(node?.title) || fallback;
  const subtitle = value(node?.subtitle);
  return subtitle ? `${title}: ${subtitle}` : title;
}

function amountText(amount) {
  const raw = value(amount);
  if (!raw) return "";

  const currency = String(
    amount?.["currency-code"] ?? amount?.currencyCode ?? amount?.currency ?? ""
  ).trim();

  const numeric = Number(raw.replaceAll(",", ""));
  const formatted = Number.isFinite(numeric)
    ? new Intl.NumberFormat("en-CA", { maximumFractionDigits: 2 }).format(numeric)
    : raw;

  return currency ? `${currency} ${formatted}` : formatted;
}

async function enrichFunding(summary) {
  let item = summary;

  try {
    item = (await fullOrcidItem("funding", summary)) ?? summary;
  } catch (error) {
    console.warn(`Could not retrieve full ORCID funding item ${summary?.["put-code"]}: ${error.message}`);
  }

  const titleNode = item?.title ?? summary?.title;
  const startDate = item?.["start-date"] ?? summary?.["start-date"];
  const endDate = item?.["end-date"] ?? summary?.["end-date"];
  // ORCID serializes organization.name as a plain string, whereas many
  // other text fields are objects with a `value` property.
  const funder =
    textValue(item?.organization?.name) ||
    textValue(summary?.organization?.name) ||
    textValue(item?.source?.["source-name"]) ||
    textValue(summary?.source?.["source-name"]);

  const grantNumbers = [...new Set(
    [...externalIds(item), ...externalIds(summary)]
      .filter((id) => ["grant number", "award number"].includes(normalizeName(id?.["external-id-type"])))
      .filter((id) => !id?.["external-id-relationship"] || id["external-id-relationship"].toLowerCase() === "self")
      .map((id) => textValue(id["external-id-value"]))
      .filter(Boolean)
  )];
  const amount = amountText(item?.amount ?? summary?.amount);
  const url = value(item?.url) || value(summary?.url);
  const subtype =
    textValue(item?.["organization-defined-type"]) ||
    textValue(summary?.["organization-defined-type"]);

  return {
    title: titleFromNode(titleNode, "Untitled funding award"),
    funder,
    // Retain the old property for compatibility with any local customizations.
    organization: funder,
    amount,
    grantNumbers,
    type: String(item?.type ?? summary?.type ?? "funding").trim(),
    subtype,
    startDate,
    endDate,
    year: dateYear(startDate) || dateYear(endDate),
    url,
  };
}

function peerReviewVenue(item, summary) {
  const candidates = [
    value(item?.["subject-container-name"]),
    value(item?.subject?.["subject-container-name"]),
    value(summary?.["subject-container-name"]),
    value(item?.["convening-organization"]?.name),
    value(summary?.["convening-organization"]?.name),
    value(item?.source?.["source-name"]),
    value(summary?.source?.["source-name"]),
    String(item?.["review-group-id"] ?? summary?.["review-group-id"] ?? "").trim(),
  ];

  return candidates.find(Boolean) || "Unspecified venue";
}

async function enrichPeerReview(summary) {
  let item = summary;

  try {
    item = (await fullOrcidItem("peer-review", summary)) ?? summary;
  } catch (error) {
    console.warn(
      `Could not retrieve full ORCID peer-review item ${summary?.["put-code"]}: ${error.message}`
    );
  }

  const completionDate =
    item?.["review-completion-date"] ??
    item?.["completion-date"] ??
    summary?.["review-completion-date"] ??
    summary?.["completion-date"];

  return {
    venue: peerReviewVenue(item, summary),
    year: dateYear(completionDate),
    role: String(item?.["reviewer-role"] ?? summary?.["reviewer-role"] ?? "reviewer").trim(),
    reviewType: String(item?.["review-type"] ?? summary?.["review-type"] ?? "review").trim(),
    url: value(item?.["review-url"]) || value(summary?.["review-url"]),
  };
}

function organizationName(item, summary) {
  return (
    textValue(item?.organization?.name) ||
    textValue(summary?.organization?.name) ||
    ""
  );
}

function countryName(countryCode) {
  const code = String(countryCode ?? "").trim().toUpperCase();
  if (!code) return "";

  try {
    return new Intl.DisplayNames(["en-CA"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

function organizationLocation(item, summary) {
  const address = item?.organization?.address ?? summary?.organization?.address ?? {};
  const city = textValue(address?.city);
  const region = textValue(address?.region);
  const country = countryName(textValue(address?.country));

  return [city, region, country].filter(Boolean).join(", ");
}

async function enrichAffiliation(summary, singularEndpoint) {
  let item = summary;

  try {
    item = (await fullOrcidItem(singularEndpoint, summary)) ?? summary;
  } catch (error) {
    console.warn(
      `Could not retrieve full ORCID ${singularEndpoint} item ${summary?.["put-code"]}: ${error.message}`
    );
  }

  const startDate = item?.["start-date"] ?? summary?.["start-date"];
  const endDate = item?.["end-date"] ?? summary?.["end-date"];

  return {
    roleTitle:
      textValue(item?.["role-title"]) ||
      textValue(summary?.["role-title"]) ||
      "Untitled affiliation",
    departmentName:
      textValue(item?.["department-name"]) ||
      textValue(summary?.["department-name"]),
    organization: organizationName(item, summary),
    location: organizationLocation(item, summary),
    startDate,
    endDate,
    year: dateYear(startDate) || dateYear(endDate),
    url: value(item?.url) || value(summary?.url),
  };
}

const CV_SECTION_ORDER = [
  "Peer-Reviewed Journal Articles",
  "Editorials in Student Journals",
  "Book Chapters",
  "Books and Edited Volumes",
  "Conference Proceedings",
  "Working Papers",
  "Preprints",
  "Reports",
  "Theses",
  "Editorial Work",
  "Other Scholarly Outputs",
];

function cvSectionForWork(work) {
  if (work.cvSection) return String(work.cvSection);

  // ORCID and DOI registries sometimes label editorials and working papers as
  // journal articles. Correct the known cases here using stable title matches.
  const titleKey = normalizeTitle(work.title);
  const specialSections = new Map([
    [
      normalizeTitle(
        "Préparer un résumé scientifique informatif et bien structuré : un facteur clé pour être accepté·e en colloque"
      ),
      "Editorials in Student Journals",
    ],
    [
      normalizeTitle(
        "Publier ses actes de colloque en ≈ 12 mois : guide à l’intention des éditeur·trice·s étudiant·e·s"
      ),
      "Editorials in Student Journals",
    ],
    [
      normalizeTitle(
        "Graduate students would benefit from guidelines for preparing conference abstracts"
      ),
      "Working Papers",
    ],
  ]);

  if (specialSections.has(titleKey)) return specialSections.get(titleKey);

  const sections = new Map([
    ["journal-article", "Peer-Reviewed Journal Articles"],
    ["book-chapter", "Book Chapters"],
    ["book", "Books and Edited Volumes"],
    ["edited-book", "Books and Edited Volumes"],
    ["conference-paper", "Conference Proceedings"],
    ["working-paper", "Working Papers"],
    ["preprint", "Preprints"],
    ["report", "Reports"],
    ["dissertation-thesis", "Theses"],
    ["journal-issue", "Editorial Work"],
    ["dictionary-entry", "Editorial Work"],
    ["encyclopedia-entry", "Editorial Work"],
    ["review", "Other Scholarly Outputs"],
    ["other", "Other Scholarly Outputs"],
  ]);

  return sections.get(work.type) ?? "Other Scholarly Outputs";
}

function renderCvWork(work) {
  const authors = joinAuthorsMarkdown(work.authors);
  const year = work.year || "forthcoming";
  const escapedTitle = markdownEscape(work.title);
  const title = work.url ? `[${escapedTitle}](${work.url})` : escapedTitle;
  const details = [];
  const venue = work.venue || work.publisher;

  if (venue) details.push(`*${markdownEscape(venue)}*`);

  let volumeIssue = "";
  if (work.volume) volumeIssue += markdownEscape(work.volume);
  if (work.issue) volumeIssue += `(${markdownEscape(work.issue)})`;
  if (volumeIssue) details.push(volumeIssue);
  if (work.pages) details.push(markdownEscape(work.pages));
  if (work.doi) details.push(`[doi:${work.doi}](${doiUrl(work.doi)})`);

  const tail = details.length > 0 ? ` ${details.join(", ")}.` : "";
  return [
  '::: {.cv-publication}',
  `${authors}. (${year}). ${title}.${tail}`,
  ':::',
].join("\n");
}

function selectPublicationVersions(works, preferredVersions = []) {
  // A pinned citation replaces both superseded and duplicate current ORCID
  // records consistently on the publications page and the CV.
  const versionDois = new Set(preferredVersions.flatMap((work) =>
    [work.doi, ...asArray(work.supersedes)].map(normalizeDoi).filter(Boolean)
  ));
  return [...works.filter((work) => !versionDois.has(normalizeDoi(work.doi))), ...preferredVersions];
}

function renderCvPublications(works, preferredVersions = []) {
  const cvWorks = selectPublicationVersions(works, preferredVersions);
  if (cvWorks.length === 0) return "";

  const grouped = new Map();
  for (const work of cvWorks) {
    const section = cvSectionForWork(work);
    if (!grouped.has(section)) grouped.set(section, []);
    grouped.get(section).push(work);
  }

  const extraSections = [...grouped.keys()]
    .filter((section) => !CV_SECTION_ORDER.includes(section))
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

  const sections = [...CV_SECTION_ORDER, ...extraSections].filter((section) => grouped.has(section));
  const output = ["## Publications", ""];

  for (const section of sections) {
    output.push(`### ${section}`, "");

    const entries = grouped.get(section).sort((a, b) => {
      if (a.year !== b.year) return (b.year || 0) - (a.year || 0);
      return a.title.localeCompare(b.title, "en", { sensitivity: "base" });
    });

    for (const work of entries) output.push(renderCvWork(work));
    output.push("");
  }

  return output.join("\n");
}

function isTravelAward(funding) {
  return normalizeName(funding?.subtype) === "travel award";
}

function renderFundingSection(
  titleText,
  fundings,
  { labelFunder = false, preserveYearOrder = false, headingLevel = 2 } = {}
) {
  if (fundings.length === 0) return "";

  const output = [`${"#".repeat(headingLevel)} ${titleText}`, ""];
  const sorted = [...fundings].sort((a, b) => {
    if (a.year !== b.year) return (b.year || 0) - (a.year || 0);
    return preserveYearOrder ? 0 : a.title.localeCompare(b.title, "en", { sensitivity: "base" });
  });

  for (const funding of sorted) {
    const escapedTitle = markdownEscape(funding.title);
    const title = funding.url ? `[${escapedTitle}](${funding.url})` : escapedTitle;
    const funder = funding.funder || funding.organization || "";
    const funderText = funder
      ? `${labelFunder ? "Funder: " : ""}${markdownEscape(funder)}`
      : "";

    const details = [
      funderText,
      formatYearRange(funding.startDate, funding.endDate) || String(funding.year || ""),
      funding.amount,
      ...(funding.grantNumbers ?? []).map((number) => `Grant no. ${markdownEscape(number)}`),
    ].filter(Boolean);

    output.push(`- **${title}**${details.length ? `. ${details.join(" · ")}.` : "."}`);
  }

  output.push("");
  return output.join("\n");
}

function isAdmissionAward(funding) {
  return normalizeName(funding?.title).includes("doctoral admission award");
}

function renderCvFunding(fundings, honours = []) {
  const travelAwards = fundings.filter(isTravelAward);
  const admissionAwards = fundings.filter(isAdmissionAward);
  const majorFunding = fundings.filter(funding => !isTravelAward(funding) && !isAdmissionAward(funding));

  const funding = [
    renderFundingSection("Major Doctoral Research Funding {#major-grants-and-awards}", majorFunding, { headingLevel: 3 }),
    renderFundingSection("Competitive Travel Awards {#competitive-travel-awards}", travelAwards, { labelFunder: true, headingLevel: 3 }),
  ].filter(Boolean).join("\n");
  return [
    funding ? "## Funding {#funding}\n\n" + funding : "",
    renderFundingSection("Academic Awards and Honours {#academic-awards-and-honours}", [
      ...admissionAwards,
      ...honours.map(({title, institution, year}) => ({title, funder: institution, year})),
    ], { preserveYearOrder: true }),
  ].filter(Boolean).join("\n");
}

function roleLabel(role) {
  const labels = new Map([
    ["reviewer", "Reviewer"],
    ["editor", "Editor"],
    ["chair", "Review chair"],
    ["member", "Review-panel member"],
    ["organizer", "Review organizer"],
  ]);
  return labels.get(String(role).toLowerCase()) ?? "Reviewer";
}

function sortAffiliations(affiliations) {
  return [...affiliations].sort((a, b) => {
    const aEnd = dateYear(a.endDate) || 9999;
    const bEnd = dateYear(b.endDate) || 9999;
    if (aEnd !== bEnd) return bEnd - aEnd;

    const aStart = dateYear(a.startDate);
    const bStart = dateYear(b.startDate);
    if (aStart !== bStart) return bStart - aStart;

    return a.roleTitle.localeCompare(b.roleTitle, "en", { sensitivity: "base" });
  });
}

function formatCvSupervisor(supervisor) {
  if (typeof supervisor === "string") return markdownEscape(supervisor);
  const name = markdownEscape(supervisor.name);
  const profile = supervisor.url ? `[${name}](${supervisor.url})` : name;
  return [profile, markdownEscape(supervisor.affiliation)].filter(Boolean).join(", ");
}

function renderCvEducation(educations) {
  if (!Array.isArray(educations) || educations.length === 0) return "";

  const output = ["## Education", ""];

  for (const education of educations) {
    const degree = markdownEscape(education.degree || "Degree");
    const dates = markdownEscape(education.dates || "");

    const affiliation = [
      education.institution ? markdownEscape(education.institution) : "",
      education.location ? markdownEscape(education.location) : "",
    ].filter(Boolean).join(" · ");

    output.push(
      ":::: {.cv-entry}",
      "::: {.cv-entry-date}",
      dates,
      ":::",
      "",
      "::: {.cv-entry-body}",
      `**${degree}**`,
      ""
    );

    if (affiliation) {
      output.push(`${affiliation}  `);
    }

    if (education.supervisor) {
      output.push(
        `Supervisor: ${formatCvSupervisor(education.supervisor)}  `
      );
    }

    if (education.coSupervisor) {
      output.push(
        `Co-supervisor: ${formatCvSupervisor(education.coSupervisor)}  `
      );
    }

    if (education.parentalLeave) {
      output.push(`Parental leave · ${markdownEscape(education.parentalLeave)}  `);
    }

    output.push(
      ":::",
      "::::",
      ""
    );
  }

  return output.join("\n");
}

function renderCvServices(services) {
  if (services.length === 0) return "";

  const output = ["## Academic Service", ""];
  for (const service of sortAffiliations(services)) {
    const roleText = markdownEscape(service.roleTitle);
    const role = service.url ? `[${roleText}](${service.url})` : roleText;
    const details = [
      service.organization ? markdownEscape(service.organization) : "",
      service.departmentName ? markdownEscape(service.departmentName) : "",
      formatYearRange(service.startDate, service.endDate),
    ].filter(Boolean);

    output.push(`- **${role}**${details.length ? `. ${details.join(" · ")}.` : "."}`);
  }

  output.push("");
  return output.join("\n");
}

function isTeachingEmployment(employment) {
  const role = normalizeName(employment?.roleTitle);
  return [
    "lecturer",
    "instructor",
    "teacher",
    "teaching",
    "charge de cours",
    "chargé de cours",
  ].some((label) => role.includes(normalizeName(label)));
}

function renderCvTeaching(employments, courses = [], courseTerms = {}) {
  const teaching = employments.filter(isTeachingEmployment);
  if (teaching.length === 0 && courses.length === 0) return "";

  const output = ["## Teaching Experience", ""];

  const lecturerCourses = new Map();
  const otherAppointments = [];
  function lecturerCourse(organization, department, code, title) {
    const affiliation = [organization, department].filter(Boolean).map(markdownEscape).join(" · ");
    if (!lecturerCourses.has(affiliation)) lecturerCourses.set(affiliation, new Map());
    const byCode = lecturerCourses.get(affiliation);
    if (!byCode.has(code)) byCode.set(code, { title, offerings: new Map() });
    return byCode.get(code);
  }

  for (const employment of sortAffiliations(teaching)) {
    const course = employment.roleTitle.match(
      /^([A-Z]{3}-\d{4})\s*(?:\((.+)\)|[-–—]\s*(.+?)\s*[-–—])\s*Lecturer$/i
    );
    if (!course) {
      otherAppointments.push(employment);
      continue;
    }

    const code = course[1].toUpperCase();
    const title = (course[2] || course[3]).trim().replace(/^Intro\.\s+/i, "Introduction ");
    const entry = lecturerCourse(employment.organization, employment.departmentName, code, title);
    const years = formatYearRange(employment.startDate, employment.endDate);
    const term = courseTerms[employment.organization]?.[code]?.[years] ?? years;
    if (!entry.offerings.get(term)?.url) entry.offerings.set(term, { url: employment.url });
  }

  const standaloneCourses = [];
  for (const course of courses) {
    if (!course.organization || !course.code || !Array.isArray(course.offerings)) {
      standaloneCourses.push(course);
      continue;
    }
    const entry = lecturerCourse(course.organization, course.departmentName, course.code, course.title);
    for (const term of course.offerings) {
      // A manually confirmed term refines a year-only ORCID appointment.
      const year = term.match(/^[A-Z](\d{4})$/)?.[1];
      const prior = entry.offerings.get(term) ?? entry.offerings.get(year);
      if (year) entry.offerings.delete(year);
      entry.offerings.set(term, { ...prior, coTaught: course.coTaught ?? prior?.coTaught });
    }
  }

  for (const [affiliation, byCode] of lecturerCourses) {
    output.push(["**Lecturer**", affiliation].filter(Boolean).join(" · "), "");
    for (const [code, { title, offerings }] of byCode) {
      const name = `**${markdownEscape(code)}** — ${markdownEscape(title)}`;
      const courseUrl = offerings.get("")?.url;
      const label = courseUrl ? `[${name}](${courseUrl})` : name;
      const dates = [];
      const coTaught = [];
      const sortKey = (term) => term.replace(/^([A-Z])(\d{4})$/, "$2$1");
      const ordered = [...offerings].sort(([a], [b]) => sortKey(a).localeCompare(sortKey(b)));
      for (const [term, offering] of ordered) {
        if (!term) continue;
        const text = markdownEscape(term);
        const list = offering.coTaught ? coTaught : dates;
        list.push(offering.url ? `[${text}](${offering.url})` : text);
      }
      const terms = dates.length ? ` (${dates.join(", ")})` : "";
      const shared = coTaught.length ? ` · Co-taught in ${new Intl.ListFormat("en").format(coTaught)}` : "";
      output.push(`- ${label}${terms}${shared}`);
    }
    output.push("");
  }

  for (const employment of otherAppointments) {
    const roleText = markdownEscape(employment.roleTitle);
    const role = employment.url ? `[${roleText}](${employment.url})` : roleText;
    const details = [
      employment.organization ? markdownEscape(employment.organization) : "",
      employment.departmentName ? markdownEscape(employment.departmentName) : "",
      formatYearRange(employment.startDate, employment.endDate),
    ].filter(Boolean);

    output.push(`**${role}**${details.length ? ` · ${details.join(" · ")}` : ""}  `);
    output.push("");
  }

  for (const course of standaloneCourses) {
    const code = markdownEscape(course.code || "");
    const title = markdownEscape(course.title || "");
    const offerings = Array.isArray(course.offerings)
      ? course.offerings.map(markdownEscape).join(", ")
      : markdownEscape(course.offerings || "");

    const courseName = [code, title].filter(Boolean).join(" — ");
    output.push(`- **${courseName}**${offerings ? `, ${offerings}` : ""}`);
  }

  output.push("");
  return output.join("\n");
}

function renderCvPeerReviews(peerReviews) {
  if (peerReviews.length === 0) return "";

  const grouped = new Map();
  for (const review of peerReviews) {
    const key = normalizeName(review.venue) || review.venue;
    if (!grouped.has(key)) {
      grouped.set(key, {
        venue: review.venue,
        role: review.role,
        years: new Set(),
        count: 0,
      });
    }

    const group = grouped.get(key);
    group.count += 1;
    if (review.year) group.years.add(review.year);
  }

  const entries = [...grouped.values()].sort((a, b) =>
    a.venue.localeCompare(b.venue, "en", { sensitivity: "base" })
  );

  const output = ["## Peer Review", ""];
  for (const entry of entries) {
    const years = [...entry.years].sort((a, b) => b - a).join(", ");
    const countText = entry.count === 1 ? "1 review" : `${entry.count} reviews`;
    const suffix = years ? ` (${years})` : "";
    output.push(
      `- *${markdownEscape(entry.venue)}* — ${roleLabel(entry.role)}; ${countText}${suffix}.`
    );
  }

  output.push("");
  return output.join("\n");
}

function renderCvFragment(manualCv, works, fundings, peerReviews, services, employments) {
  const sections = [
    renderCvEducation(manualCv.education),
    renderCvPublications(works, manualCv.publicationVersions),
    renderCvFunding(fundings, manualCv.honours),
    renderCvPeerReviews(peerReviews),
    renderCvServices(services),
    // Teaching is intentionally last because it is less central than
    // publications, funding, peer review, and service for this CV.
    renderCvTeaching(employments, manualCv.courses, manualCv.courseTerms),
  ].filter(Boolean);

  return `${sections.join("\n")}\n`;
}

async function writeOnlyIfChanged(path, content) {
  await Deno.mkdir(path.substring(0, path.lastIndexOf("/")), { recursive: true });

  let existing = "";
  try {
    existing = await Deno.readTextFile(path);
  } catch {
    // The file does not exist yet.
  }

  if (existing === content) {
    console.log(`Generated ORCID file is already current: ${path}.`);
    return;
  }

  await Deno.writeTextFile(path, content);
  console.log(`Updated ${path}.`);
}

try {
  const overrides = await loadOverrides();
  const manualCv = await loadCvManualData();

  const response = await fetch(ORCID_URL, {
    redirect: "follow",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`ORCID request failed (${response.status})`);
  }

  const record = await response.json();
  const groups = record?.["activities-summary"]?.works?.group ?? [];

  const summaries = groups
    .map(preferredSummary)
    .filter(Boolean)
    .filter((summary) => !EXCLUDED_TYPES.has(String(summary?.type ?? "")));

  if (summaries.length === 0) {
    throw new Error("No public works were found in the ORCID record.");
  }

  const works = [];
  for (const summary of summaries) {
    works.push(await enrichWork(summary, overrides));
  }

  const fundingSummaries = await fetchActivitySummaries(
    record,
    "fundings",
    "funding-summary"
  );
  const fundings = [];
  for (const summary of fundingSummaries) {
    fundings.push(await enrichFunding(summary));
  }

  const peerReviewSummaries = await fetchActivitySummaries(
    record,
    "peer-reviews",
    "peer-review-summary"
  );
  console.log(`Found ${peerReviewSummaries.length} public ORCID peer-review record(s).`);

  const peerReviews = [];
  for (const summary of peerReviewSummaries) {
    peerReviews.push(await enrichPeerReview(summary));
  }

  if (peerReviews.length === 0) {
    console.warn(
      "No public ORCID peer-review records were returned. Check that the review's visibility is set to Everyone in ORCID."
    );
  }

  const serviceSummaries = await fetchActivitySummaries(
    record,
    "services",
    "service-summary"
  );
  const services = [];
  for (const summary of serviceSummaries) {
    services.push(await enrichAffiliation(summary, "service"));
  }

  const employmentSummaries = await fetchActivitySummaries(
    record,
    "employments",
    "employment-summary"
  );
  const employments = [];
  for (const summary of employmentSummaries) {
    employments.push(await enrichAffiliation(summary, "employment"));
  }

  console.log(
    `Loaded ${manualCv.education.length} manual education record(s); found ${services.length} service record(s) and ${employments.length} employment record(s) in ORCID.`
  );

  await writeOnlyIfChanged(
    PUBLICATIONS_OUTPUT_FILE,
    renderPublicationList(selectPublicationVersions(works, manualCv.publicationVersions))
  );
  await writeOnlyIfChanged(
    CV_OUTPUT_FILE,
    renderCvFragment(manualCv, works, fundings, peerReviews, services, employments)
  );
} catch (error) {
  const hasPublicationCache = await fileExists(PUBLICATIONS_OUTPUT_FILE);
  const hasCvCache = await fileExists(CV_OUTPUT_FILE);

  if (hasPublicationCache && hasCvCache) {
    console.warn(`ORCID refresh failed; keeping the cached files. ${error.message}`);
    Deno.exit(0);
  }

  console.error(`Could not generate the ORCID publication and CV files. ${error.message}`);
  Deno.exit(1);
}
