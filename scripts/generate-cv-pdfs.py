"""Generate both CV PDFs from the rendered, ORCID-backed Quarto CV pages.

One shared print design; bibliographic and course titles are never translated.
Run after the bilingual website post-render step. Fonts are bundled under OFL.
"""
from datetime import date
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape
import os
import json
import re
import tempfile

try:
    from lxml import html
    from reportlab.pdfgen import canvas
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.colors import HexColor
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.platypus import Paragraph
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.graphics.shapes import Drawing
    from reportlab.graphics.svgpath import SvgPath
    from reportlab.graphics import renderPDF
except ImportError as exc:
    raise SystemExit("CV PDF dependencies missing. Run: python -m pip install -r scripts/cv-pdf-requirements.txt") from exc

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "scripts" / "cv-fonts"
PROFILES = json.loads((ROOT / "_data" / "cv-profiles.json").read_text(encoding="utf-8"))["profiles"]
for family, folder, stem in [("Lora", "lora", "Lora"), ("Plex", "ibm-plex-sans", "IBMPlexSans")]:
    for suffix, filename in [("", "400Regular"), ("-Bold", "700Bold"),
                             ("-Italic", "400Regular_Italic"), ("-BoldItalic", "700Bold_Italic")]:
        pdfmetrics.registerFont(TTFont(family + suffix, str(FONT_DIR / folder / (stem + "_" + filename + ".ttf"))))
    pdfmetrics.registerFontFamily(family, normal=family, bold=family + "-Bold",
                                 italic=family + "-Italic", boldItalic=family + "-BoldItalic")

NAVY = HexColor("#07304A")
RUST = HexColor("#A64613")
INK = HexColor("#182D39")
MUTED = HexColor("#53636C")
TINT = HexColor("#F5F0E7")
LINE = HexColor("#DED7CC")
NAME = "Gabriel Frazer-McKee"
MONTHS = {
    "en": "January February March April May June July August September October November December".split(),
    "fr": "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(),
}
LABELS = {
    "en": {
        "role": "Doctoral candidate in linguistics",
        "focus": "Research focus",
        "interests": ["Neology & lexical innovation", "Lexical diffusion", "Corpus linguistics",
                      "Lexicology & terminology", "Computational methods", "Evidence synthesis"],
        "affiliation": "Affiliation", "contact": "Contact & profiles",
        "website": "Academic website", "email": "Email",
        "education": "Education", "major": "Major doctoral research funding", "honours": "Academic awards and honours",
        "articles": "Peer-reviewed journal articles", "teaching": "Teaching experience",
        "other": "Other publications & editorial work", "travel": "Competitive travel awards",
        "service": "Academic service & peer review", "continued": " (continued)",
    },
    "fr": {
        "role": "Candidat au doctorat en linguistique",
        "focus": "Axes de recherche",
        "interests": ["Néologie et innovation lexicale", "Diffusion lexicale", "Linguistique de corpus",
                      "Lexicologie et terminologie", "Méthodes computationnelles", "Synthèse des connaissances"],
        "affiliation": "Affiliation", "contact": "Coordonnées et profils",
        "website": "Site Web universitaire", "email": "Courriel",
        "education": "Formation", "major": "Financement doctoral principal", "honours": "Bourses et distinctions universitaires",
        "articles": "Articles dans des revues avec comité de lecture", "teaching": "Expérience d’enseignement",
        "other": "Autres publications et direction éditoriale", "travel": "Bourses de mobilité obtenues sur concours",
        "service": "Services à la communauté et évaluation par les pairs", "continued": " (suite)",
    },
}

def cls(e, name):
    return e.xpath('.//*[contains(concat(" ",normalize-space(@class)," "),$c)]', c=" " + name + " ")

def txt(e):
    return re.sub(r"\s+", " ", e.text_content()).strip()

def one(e, name):
    return cls(e, name)[0]

def link(text, url, color="#07304A"):
    return '<link href="' + escape(url, {'"': '&quot;'}) + '" color="' + color + '">' + escape(text) + '</link>'

def markup(e):
    """Map the web CV's supported inline markup onto PDF text and clickable links."""
    result = escape(e.text or "")
    for child in e:
        inner = markup(child)
        if child.tag == "strong":
            result += "<b>" + inner + "</b>"
        elif child.tag == "em":
            result += "<i>" + inner + "</i>"
        elif child.tag == "a":
            result += '<link href="' + escape(child.get("href"), {'"': '&quot;'}) + '" color="#254D63">' + inner + '</link>'
        elif child.tag == "br":
            result += "<br/>"
        else:
            result += inner
        result += escape(child.tail or "")
    return result

class CV:
    def __init__(self, page_path, lang, target, total_pages, updated):
        self.doc = html.parse(str(page_path))
        self.lang = lang
        self.labels = LABELS[lang]
        self.c = canvas.Canvas(target, pagesize=letter, pageCompression=1)
        self.c.setTitle(NAME + " — Curriculum vitae (" + lang.upper() + ")")
        self.c.setAuthor(NAME)
        self.c.setSubject("Curriculum vitae")
        self.total = total_pages
        self.updated = updated
        self.page = 0
        self.section = None
        self.subsection = None

    def sec(self, id):
        result = self.doc.xpath('//main//section[@id=$id]', id=id)
        return result[0] if result else None

    def paragraph(self, text, x, y, width, font="Plex", size=9.8, leading=None, color=INK, draw=True):
        style = ParagraphStyle("p", fontName=font, fontSize=size, leading=leading or size*1.24,
                               textColor=color, allowWidows=0, allowOrphans=0, splitLongWords=1)
        p = Paragraph(text, style)
        _, h = p.wrap(width, 1000)
        if draw:
            p.drawOn(self.c, x, y-h)
        return y-h

    def line(self, x, y, w, color=LINE, thick=.65):
        self.c.setStrokeColor(color)
        self.c.setLineWidth(thick)
        self.c.line(x, y, x+w, y)

    def footer(self):
        c = self.c
        self.line(39, 32, 534)
        c.setFillColor(MUTED)
        c.setFont("Plex", 8.5)
        c.drawString(39, 19, "GABRIEL FRAZER-MCKEE  /  CURRICULUM VITAE")
        month = MONTHS[self.lang][self.updated.month-1].upper()
        c.drawRightString(573, 19, f"{month} {self.updated.year}    ·    {self.page} / {self.total}")

    def sidebar(self):
        c = self.c
        l = self.labels
        x, w = 39, 133
        xx, ww = x+12, w-24
        items = []
        def sh(label):
            items.append((escape(label.upper()), "Plex-Bold", 9, 11, RUST, 8))
        def side(text, size=9, color=INK, gap=6):
            items.append((text, "Plex", size, size*1.31, color, gap))
        def gap(n):
            items.append((None, None, None, None, None, n))
        sh(l["focus"])
        for item in l["interests"]:
            side(escape(item), 9.2, gap=5)
        gap(12)
        sh(l["affiliation"])
        side("<b>Université Laval</b><br/>Département de langues,<br/>linguistique et traduction<br/>Québec, Canada", 9.1)
        gap(12)
        sh(l["contact"])
        site = "https://www.gabriel-frazer-mckee.com/" + ("fr/" if self.lang=="fr" else "")
        side("<b>" + link(l["website"], site) + "</b>", 9.1, gap=2)
        side(link("gabriel-frazer-mckee.com", site), 8.0, gap=7)
        mail = "mailto:gabriel.frazer.mckee@gmail.com"
        side("<b>" + link(l["email"], mail) + "</b>", 9.1, gap=2)
        side('<link href="' + mail + '" color="#07304A">gabriel.frazer.mckee<br/>@gmail.com</link>', 8.1, gap=7)
        def layout(draw):
            y = 646
            for t,font,size,lead,color,space in items:
                if t is not None:
                    y = self.paragraph(t, xx, y, ww, font, size, lead, color, draw)
                y -= space
            # Five compact, clickable profile marks in one row.
            width, spacing, icon = 19.2, 3, 13.2
            if draw:
                for i, profile in enumerate(PROFILES):
                    bx = xx + i * (width + spacing)
                    by = y - width
                    c.setFillColor(HexColor("#FFFFFF"))
                    c.setStrokeColor(LINE)
                    c.setLineWidth(.65)
                    c.roundRect(bx, by, width, width, 3.5, stroke=1, fill=1)
                    drawing = Drawing(24, 24)
                    drawing.add(SvgPath(profile["path"], fillColor=NAVY, strokeColor=None))
                    c.saveState()
                    c.translate(bx+(width-icon)/2, by+(width+icon)/2)
                    c.scale(icon/24, -icon/24)
                    renderPDF.draw(drawing, c, 0, 0)
                    c.restoreState()
                    c.linkURL(profile["url"], (bx, by, bx+width, by+width), relative=0, thickness=0)
            return y - width - 5
        bottom = min(200, layout(False)-20)
        if bottom < 55:
            raise ValueError("CV sidebar exceeds page")
        c.setFillColor(TINT)
        c.roundRect(x, bottom, w, 665-bottom, 6, stroke=0, fill=1)
        c.setFillColor(RUST)
        c.rect(x, 663, w, 2, stroke=0, fill=1)
        layout(True)

    def new_page(self, *, continuation=False):
        if self.page:
            self.footer()
            self.c.showPage()
        self.page += 1
        c = self.c
        c.setFillColor(NAVY)
        if self.page == 1:
            c.rect(39, 748, 4, 21, stroke=0, fill=1)
            c.setFillColor(RUST)
            c.setFont("Plex-Bold", 9.5)
            c.drawString(51,755,"CURRICULUM VITAE")
            c.setFillColor(NAVY)
            c.setFont("Lora-Bold",28.7)
            c.drawString(39,714,NAME)
            c.setFillColor(MUTED)
            c.setFont("Plex",12)
            c.drawString(40,690,self.labels["role"] + "  ·  Université Laval")
            self.line(39,675,534,NAVY,.9)
            self.sidebar()
            self.x,self.w,self.y = 188,385,654
        else:
            c.setFont("Lora-Bold",15)
            c.drawString(39,751,NAME)
            c.setFillColor(MUTED)
            c.setFont("Plex",9)
            c.drawRightString(573,752,"CURRICULUM VITAE")
            self.line(39,738,534,NAVY,.85)
            self.x,self.w,self.y = 39,534,725
            if continuation and self.section:
                self.draw_heading(self.section + self.labels["continued"])
                if self.subsection:
                    self.draw_subheading(self.subsection)

    def draw_heading(self, label):
        start = self.y
        end = self.paragraph(escape(label.upper()), self.x, start, self.w,
                             "Plex-Bold",10.3,12.4,RUST)
        self.line(self.x,end-5.1,self.w)
        self.y = end-12.6

    def draw_subheading(self, label):
        self.y = self.paragraph(escape(label),self.x,self.y,self.w,"Plex-Bold",9.4,11.6,NAVY)-(2 if self.page>1 else 4)

    def heading(self, label):
        self.section, self.subsection = label, None
        if self.y < 130:
            self.new_page()
        self.draw_heading(label)

    def subheading(self, label):
        if self.y < 120:
            self.subsection = None
            self.new_page(continuation=True)
        self.subsection = label
        self.draw_subheading(label)

    def fit(self, draw_row):
        """Keep entries intact and repeat the relevant section header on overflow."""
        if draw_row(False) < 55:
            self.new_page(continuation=True)
        if draw_row(False) < 55:
            raise ValueError(f"Single CV entry too tall: {self.section}")
        self.y = draw_row(True)

    def row(self, left, right, *, size=9.6, lead=12, gap=6):
        def layout(draw):
            x,y,w = self.x,self.y,self.w
            label = escape(left).replace("–aujourd’hui", "–<br/>aujourd’hui")
            a = self.paragraph(label,x,y,57,"Plex-Bold",8.3,10.8,RUST,draw)
            b = self.paragraph(right,x+61,y,w-61,"Plex",size,lead,INK,draw)
            return min(a,b)-gap
        self.fit(layout)

    def award(self, e):
        detail = txt(one(e,"cv-award-detail"))
        amount = txt(one(e,"cv-award-amount"))
        funder,year = detail.rsplit(" · ",1)
        funder = re.sub(r"^(?:Funder:|Organisme subventionnaire :)\s*", "", funder)
        grant = cls(e,"cv-grant-number")
        right = "<b>" + escape(txt(one(e,"cv-award-title"))) + "</b><br/>" + escape(funder)
        if grant:
            right += " · " + escape(txt(grant[0]))
        def layout(draw):
            x,y,w = self.x,self.y,self.w
            amt_w = max(74, pdfmetrics.stringWidth(amount,"Plex-Bold",9.15)+10)
            a = self.paragraph(escape(year),x,y,57,"Plex-Bold",8.3,10.8,RUST,draw)
            b = self.paragraph(right,x+61,y,w-61-amt_w,"Plex",9.25,11.5,INK,draw)
            if draw:
                self.c.setFont("Plex-Bold",9.15)
                self.c.setFillColor(RUST)
                self.c.drawRightString(x+w,y-9.0,amount)
            return min(a,b)-(4 if self.page>1 else 6)
        self.fit(layout)

    def publication(self, e):
        year = txt(one(e,"cv-pub-year"))
        title = markup(one(e,"cv-pub-title"))
        authors = markup(one(e,"cv-pub-author"))
        journal = markup(one(e,"cv-pub-journal"))
        doi = cls(e,"cv-pub-doi")
        suffix = ("  ·  " + link("DOI",doi[0].xpath(".//a")[0].get("href"))) if doi else ""
        right = authors + ". " + title + ". " + journal.rstrip(".") + "." + suffix
        def layout(draw):
            x,y,w = self.x,self.y,self.w
            a = self.paragraph(escape(year),x,y,57,"Plex-Bold",8.3,10.8,RUST,draw)
            b = self.paragraph(right,x+61,y,w-61,"Lora",8.85 if w==385 else 9.0,11.45,INK,draw)
            return min(a,b)-(4 if self.page>1 else 6)
        self.fit(layout)

    def generate(self):
        l = self.labels
        self.new_page()
        education = self.sec("education")
        if education is not None:
            self.heading(l["education"])
            for entry in cls(education,"cv-entry"):
                year = txt(one(entry,"cv-entry-date"))
                ps = one(entry,"cv-entry-body").xpath("./p")
                self.row(year,"<br/>".join(markup(p).replace("\n","") for p in ps),size=9.35,lead=11.8,gap=7)
            self.y -= 2
        major = self.sec("major-grants-and-awards")
        if major is not None:
            self.heading(l["major"])
            for e in cls(major,"cv-award-structured"):
                self.award(e)
            self.y -= 3
        articles = self.sec("peer-reviewed-journal-articles")
        if articles is not None:
            self.heading(l["articles"])
            for e in cls(articles,"cv-pub-structured"):
                self.publication(e)
            self.y -= 1
        teaching = self.sec("teaching-experience")
        if teaching is not None:
            self.heading(l["teaching"])
            for p in teaching.xpath("./p"):
                self.y = self.paragraph(markup(p),self.x,self.y,self.w,"Plex",9.2,11.3,MUTED)-5
            for e in cls(teaching,"cv-course-structured"):
                self.row(txt(one(e,"cv-course-code")),"<b>"+escape(txt(one(e,"cv-course-title")))+"</b> · "+escape(txt(one(e,"cv-course-meta"))),size=9.3,lead=11.4,gap=4)
        print(self.lang, "first-page sections end:", self.page, round(self.y,1))
        groups = []
        publications = self.sec("publications")
        if publications is not None:
            groups = [g for g in publications.xpath("./section") if g.get("id")!="peer-reviewed-journal-articles"]
            # Least important publications always come last, including when new types are added.
            groups.sort(key=lambda g:g.get("id")=="editorials-in-student-journals")
        travel = self.sec("competitive-travel-awards")
        honours = self.sec("academic-awards-and-honours")
        service = self.sec("academic-service")
        review = self.sec("peer-review")
        if groups or travel is not None or honours is not None or service is not None or review is not None:
            self.section = self.subsection = None
            self.new_page()
        if groups:
            self.heading(l["other"])
            for g in groups:
                self.subheading(txt(g.xpath("./h3")[0]))
                for e in cls(g,"cv-pub-structured"):
                    self.publication(e)
                self.y -= 2
        if travel is not None:
            self.heading(l["travel"])
            for e in cls(travel,"cv-award-structured"):
                self.award(e)
            self.y -= 3
        if honours is not None:
            self.heading(l["honours"])
            for e in honours.xpath(".//li"):
                strong = e.xpath("./strong")[0]
                details = (strong.tail or "").strip().rstrip(".").split(" · ")
                institution, year, *amount = details
                right = "<b>" + escape(txt(strong)) + "</b> · " + escape(institution)
                if amount:
                    right += " · " + escape(" · ".join(amount))
                self.row(year, right, size=9.3, lead=11.2, gap=4)
            self.y -= 4
        if service is not None or review is not None:
            self.heading(l["service"])
        if service is not None:
            for e in service.xpath(".//li"):
                strong = e.xpath("./strong")[0]
                detail = re.sub(r"\s+"," ",strong.tail or "").strip()
                detail,year = detail.rstrip(".").rsplit(" · ",1)
                self.row(year,"<b>"+escape(txt(strong))+"</b> · "+escape(detail),size=9.3,lead=11.2,gap=4)
        if review is not None:
            for e in review.xpath(".//li"):
                em = e.xpath("./em")[0]
                tail = (em.tail or "").strip()
                m = re.search(r"\((\d{4})\)\.?$",tail)
                year = m.group(1) if m else ""
                if m:
                    tail = tail[:m.start()].strip()
                self.row(year,"<b>"+escape(txt(em))+"</b> — "+escape(tail),size=9.3,lead=11.2,gap=3)
        print(self.lang,"final page ends:",self.page,round(self.y,1))
        self.footer()
        self.c.save()
        return self.page

def write_atomic(path, data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as tmp:
        tmp.write(data)
        name = tmp.name
    os.replace(name,path)

def main():
    # Quarto sets this variable during post-render; manual regeneration defaults to docs/.
    output = ROOT / os.environ.get("QUARTO_PROJECT_OUTPUT_DIR","docs")
    updated = date.today()
    rendered = []
    for lang, page, filename in [("en","cv.html","cv.pdf"),("fr","fr/cv.html","cv-fr.pdf")]:
        page = output / page
        if not page.exists():
            raise SystemExit(f"CV page missing: {page}. Run a full quarto render first.")
        # Two passes make page counts accurate even when ORCID adds new entries.
        count = CV(page,lang,BytesIO(),0,updated).generate()
        pdf = BytesIO()
        assert CV(page,lang,pdf,count,updated).generate() == count
        rendered.append((filename,pdf.getvalue()))
    # Only replace the downloadable files after both languages render successfully.
    for filename,data in rendered:
        for path in [ROOT / "files" / filename,output / "files" / filename]:
            write_atomic(path,data)
        print(f"Generated {filename}")

if __name__ == "__main__":
    main()
