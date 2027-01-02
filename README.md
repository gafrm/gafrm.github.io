# Gabriel Frazer-McKee — academic website

The source code for [Gabriel Frazer-McKee's bilingual academic website](https://www.gabriel-frazer-mckee.com/). The site presents research on neology and lexical diffusion, research projects, publications, teaching, an academic CV, and an English-language blog.

- [English homepage](https://www.gabriel-frazer-mckee.com/)
- [Accueil en français](https://www.gabriel-frazer-mckee.com/fr/)
- [Blog](https://www.gabriel-frazer-mckee.com/posts.html)
- [ORCID](https://orcid.org/0000-0002-0860-6192)

## Repository structure

| Path | Purpose |
| --- | --- |
| Root `.qmd` files | English academic pages |
| `fr/` | French counterparts of the academic pages |
| `posts/` | English-language blog posts and their source illustrations |
| `_quarto.yml`, stylesheets and `files/includes/` | Site configuration, visual theme and shared components |
| `_data/` | Publication metadata overrides and manually maintained CV information |
| `_generated/` | Generated publication and CV fragments |
| `scripts/` | ORCID synchronization, localization, image optimization and PDF generation |
| `files/image-variants/` | Responsive WebP derivatives and their manifest |
| `docs/` | Rendered website served by GitHub Pages |

## Local development and publication

Install [Quarto](https://quarto.org/docs/get-started/) and Python, then install the PDF-generation dependencies:

```sh
python -m pip install -r scripts/cv-pdf-requirements.txt
quarto preview
```

ImageMagick 7 (`magick`) is optional but recommended for generating responsive WebP copies. The original PNGs remain available as fallbacks.

Before publishing, render the full site from the repository root:

```sh
quarto render
```

Commit the source changes and the corresponding rendered files in `docs/`. GitHub Pages serves the `docs/` directory from the `main` branch using the configured custom domain.

## Content and bilingual pages

Edit the English and French source files together when updating an academic page. The blog remains in English, and both homepages link to the same recent posts. Each illustrated post has a `featured.png` and a descriptive `image-alt` field in its YAML front matter.

The post-render hook supplies localized navigation, reciprocal language links, canonical URLs, structured data and the sitemap.

## Publications and curriculum vitae

The publication list and web CV are generated from the public ORCID record, supplemented by DOI metadata and manual information. For corrections or missing metadata, use `_data/publication-overrides.json`; for manually maintained CV entries, use `_data/cv-manual.json`. Do not hand-edit generated fragments.

- `scripts/fetch-orcid.ts` refreshes the English fragments. An optional `ORCID_ACCESS_TOKEN` environment variable can provide fuller contributor records; never commit access tokens.
- `scripts/localize-fragments.ts` produces French fragments from the same source data.
- `scripts/optimize-images.ts` generates responsive image derivatives and their manifest.
- `scripts/localize-site.ts` finalizes the rendered site and its bilingual metadata.

The English and French PDF CVs share the same font-bundled template in `scripts/generate-cv-pdfs.py`. The post-render hook generates `files/cv.pdf` and `files/cv-fr.pdf`, copies them into `docs/files/`, and keeps publication and course titles in their original language. Student-journal editorials appear last among publications in the PDFs. To rebuild only the PDFs from existing rendered CV pages, run:

```sh
python scripts/generate-cv-pdfs.py
```

Do not edit the generated PDFs by hand. The bundled Lora and IBM Plex Sans fonts are distributed under the included SIL Open Font License.

## Credits

This site uses [Quarto](https://quarto.org/) and was originally adapted from the [Quarto Academic Website Template](https://github.com/drganghe/quarto-academic-website-template).
