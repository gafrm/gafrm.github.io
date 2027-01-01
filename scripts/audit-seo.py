#!/usr/bin/env python3
"""Validate rendered SEO metadata: python3 scripts/audit-seo.py [output-dir]."""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse
from xml.etree import ElementTree

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else 'docs')
HOST = 'https://www.gabriel-frazer-mckee.com'
PAIRS = {'index', 'about', 'contact', 'cv', 'research-programme', 'research-projects',
         'research-publications', 'teaching-statement', 'teaching-experience'}

class Page(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.meta, self.links, self.switches = {}, [], []
        self.lang, self.header, self.title, self.in_title = '', False, '', False
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'html':
            self.lang = a.get('lang', '')
        if tag == 'title':
            self.in_title = True
        if tag == 'header' and a.get('id') == 'quarto-header':
            self.header = True
        if tag == 'meta':
            key = a.get('name', a.get('property', a.get('http-equiv', '')))
            self.meta.setdefault(key, []).append(a.get('content', ''))
        if tag == 'link':
            self.links.append(a)
        if tag == 'a' and a.get('data-language-switch') == 'true':
            self.switches.append(a)

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False

    def handle_data(self, text):
        if self.in_title:
            self.title += text

    def one(self, key):
        values = self.meta.get(key, [])
        assert len(values) == 1 and values[0], f'{key}: expected one nonempty tag, got {values}'
        return values[0]


def file_for(url):
    path = unquote(urlparse(url).path).lstrip('/')
    return ROOT / (path + 'index.html' if not path or path.endswith('/') else path)


def audit():
    pages, indexed = {}, set()
    for path in sorted(ROOT.rglob('*.html')):
        if any(part in {'site_libs', 'files'} for part in path.relative_to(ROOT).parts):
            continue
        rel = path.relative_to(ROOT).as_posix()
        pages[rel] = Page(path.read_text())
    count = 0
    for rel, page in pages.items():
        excluded = (not page.header or rel.endswith('404.html') or
                    any(re.search(r'\b(noindex|none)\b', x, re.I) for x in page.meta.get('robots', [])))
        if excluded:
            continue
        try:
            count += 1
            canonical = HOST + '/' + re.sub(r'(^|/)index\.html$', r'\1', rel)
            indexed.add(canonical)
            assert [x['href'] for x in page.links if x.get('rel') == 'canonical'] == [canonical], 'Canonical mismatch'
            assert page.one('og:url') == canonical, 'Sharing URL differs from canonical'
            desc = page.one('description')
            assert 'Quarto Academic Website Template' not in desc, 'Template description'
            assert desc == page.one('og:description') == page.one('twitter:description'), 'Description mismatch'
            french = rel.startswith('fr/')
            assert page.lang.startswith('fr' if french else 'en'), 'Document language mismatch'
            assert page.one('og:locale') == ('fr_CA' if french else 'en_CA'), 'Locale mismatch'
            assert page.one('og:type') == ('article' if rel.startswith('posts/') else 'website'), 'Wrong OG type'
            name = rel.removeprefix('fr/').removesuffix('.html')
            alternates = {x['hreflang']: x['href'] for x in page.links if x.get('hreflang')}
            if name in PAIRS:
                suffix = '' if name == 'index' else name + '.html'
                expected = {'en': HOST+'/'+suffix, 'fr': HOST+'/fr/'+suffix, 'x-default': HOST+'/'+suffix}
                assert alternates == expected, 'Translation links mismatch'
                for url in expected.values():
                    assert file_for(url).is_file(), f'Missing alternate target: {url}'
            else:
                assert not alternates, 'Invented translation'
                assert not page.meta.get('og:locale:alternate'), 'Invented alternate locale'
            assert len(page.switches) == 1, 'Missing or duplicate language switch'
            assert file_for(page.switches[0]['href']).is_file(), 'Broken language switch'
            assert page.one('og:title') and page.one('twitter:title') and page.title, 'Missing title'
            image = page.one('og:image')
            assert image == page.one('twitter:image'), 'Social images differ'
            assert image.startswith(HOST+'/') and file_for(image).is_file(), 'Missing/nonabsolute preview image'
            if name == 'index':
                assert image == HOST+'/files/images/Hero.png', 'Homepage uses blog artwork'
                assert page.one('twitter:card') == 'summary', 'Portrait card style'
                assert page.title == page.one('og:title') == page.one('twitter:title'), 'Homepage titles differ'
            if french:
                assert page.one('og:image:alt') == 'Portrait de Gabriel Frazer-McKee', 'French image alt missing'
        except AssertionError as error:
            raise AssertionError(f'{rel}: {error}') from error
    ns = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
    sitemap = ElementTree.parse(ROOT/'sitemap.xml')
    urls = [x.text for x in sitemap.iter(ns+'loc')]
    assert len(urls) == len(set(urls)), 'Duplicate sitemap URL'
    assert set(urls) == indexed, f'Sitemap differs from indexable pages: {set(urls) ^ indexed}'
    assert all(file_for(url).is_file() for url in urls), 'Missing sitemap target'
    assert not list(sitemap.iter(ns+'lastmod')), 'Unexpected unverified modification dates'
    assert 'Sitemap: '+HOST+'/sitemap.xml' in (ROOT/'robots.txt').read_text(), 'robots.txt sitemap mismatch'
    print(f'PASS: {len(pages)} HTML files; {count} indexable pages; {len(urls)} matching sitemap URLs; {len(PAIRS)} reciprocal language pairs.')


if __name__ == '__main__':
    audit()
