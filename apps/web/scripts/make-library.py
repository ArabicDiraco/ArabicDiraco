#!/usr/bin/env python3
"""Makes the free books of the website from Standard Ebooks (https://standardebooks.org), and one from an older plain text.

    python3 apps/web/scripts/make-library.py

The texts are in the public domain and Standard Ebooks gives its own work away under CC0. Only books are listed here whose
writer and translator died more than 70 years ago, so that they are free in the UAE, the US and Europe alike.

Writes src/lib/server/books/library/index.json (what the books are) and text/<slug>.json (the chapters, as simple HTML).
The HTML has only the tags in KEEP and no attributes but `lang`, `class` ("verse" and "notes") and the links between a note and
its number, because the reader puts it in the page as it is.
"""
import html
import json
import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAW = 'https://raw.githubusercontent.com/standardebooks/{repo}/master/src/epub/{file}'
OUT = Path(__file__).resolve().parent.parent / 'src/lib/server/books/library'

# repository, slug, title, writer, translator, first published, genre, language of the original, about the book
BOOKS = [
    ('kahlil-gibran_the-prophet', 'the-prophet', 'The Prophet', 'Kahlil Gibran', None, 1923, 'Poetry',
     'Before he sails home, a wise man answers the questions of a city: about love, children, work, freedom and death. The best-known book of the Lebanese-American poet.'),
    ('omar-khayyam_the-rubaiyat-of-omar-khayyam_edward-fitzgerald', 'the-rubaiyat', 'The Rubáiyát of Omar Khayyám', 'Omar Khayyám', 'Edward FitzGerald', 1859, 'Poetry',
     'Four-line poems about wine, love and how short life is, by a Persian poet who was also an astronomer.'),
    ('kahlil-gibran_the-madman', 'the-madman', 'The Madman', 'Kahlil Gibran', None, 1918, 'Poetry',
     'Short stories and poems told by a man who lost his masks. Gibran’s first book in English.'),
    ('kahlil-gibran_the-forerunner', 'the-forerunner', 'The Forerunner', 'Kahlil Gibran', None, 1920, 'Poetry',
     'Twenty-odd short parables and poems. The book Gibran wrote just before The Prophet.'),
    ('marcus-aurelius_meditations_george-long', 'meditations', 'Meditations', 'Marcus Aurelius', 'George Long', 180, 'Philosophy',
     'Notes a Roman emperor wrote to himself, on staying calm, fair and useful in a hard life.'),
    ('epictetus_short-works_george-long', 'epictetus', 'Short Works', 'Epictetus', 'George Long', 125, 'Philosophy',
     'The lessons of a teacher who was born a slave: worry about what is in your power, and let go of the rest.'),
    ('niccolo-machiavelli_the-prince_w-k-marriott', 'the-prince', 'The Prince', 'Niccolò Machiavelli', 'W. K. Marriott', 1532, 'History',
     'How rulers get power and keep it, written without softening anything, by a diplomat from Florence.'),
    ('benjamin-franklin_the-autobiography-of-benjamin-franklin', 'benjamin-franklin', 'The Autobiography of Benjamin Franklin', 'Benjamin Franklin', None, 1791, 'History',
     'From printer’s apprentice to inventor and statesman, with the rules he made for himself along the way.'),
    ('p-t-barnum_the-art-of-money-getting', 'the-art-of-money-getting', 'The Art of Money Getting', 'P. T. Barnum', None, 1880, 'Economics',
     'Twenty rules about debt, work and spending, from the showman who went bankrupt and paid it all back.'),
    ('john-maynard-keynes_the-economic-consequences-of-the-peace', 'economic-consequences-of-the-peace', 'The Economic Consequences of the Peace', 'John Maynard Keynes', None, 1919, 'Economics',
     'The economist who was at the peace talks of 1919 explains why he thought the treaty would ruin Europe.'),
    ('thorstein-veblen_the-theory-of-the-leisure-class', 'theory-of-the-leisure-class', 'The Theory of the Leisure Class', 'Thorstein Veblen', None, 1899, 'Economics',
     'Why people buy things to be seen with. The book that gave us the words “conspicuous consumption”.'),
    ('arthur-conan-doyle_the-adventures-of-sherlock-holmes', 'sherlock-holmes', 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', None, 1892, 'Fiction',
     'Twelve cases of the detective from Baker Street, each a story of its own.'),
    ('jane-austen_pride-and-prejudice', 'pride-and-prejudice', 'Pride and Prejudice', 'Jane Austen', None, 1813, 'Fiction',
     'Elizabeth Bennet and Mr. Darcy can’t stand each other, until they get to know each other.'),
    ('h-g-wells_the-time-machine', 'the-time-machine', 'The Time Machine', 'H. G. Wells', None, 1895, 'Fiction',
     'An inventor travels to the year 802,701 and finds out what became of people.'),
    ('jules-verne_around-the-world-in-eighty-days_george-makepeace-towle', 'around-the-world-in-eighty-days', 'Around the World in Eighty Days', 'Jules Verne', 'George Makepeace Towle', 1872, 'Fiction',
     'Phileas Fogg bets half his fortune that he can go round the world in eighty days, by train, ship and elephant.'),
    ('robert-louis-stevenson_treasure-island', 'treasure-island', 'Treasure Island', 'Robert Louis Stevenson', None, 1883, 'Fiction',
     'A boy, a map and a ship full of pirates, with Long John Silver as the cook.'),
    ('mary-shelley_frankenstein', 'frankenstein', 'Frankenstein', 'Mary Shelley', None, 1818, 'Fiction',
     'A young scientist makes a living being and then runs away from it. Mary Shelley was eighteen when she began it.'),
    ('lewis-carroll_alices-adventures-in-wonderland_john-tenniel', 'alice-in-wonderland', 'Alice’s Adventures in Wonderland', 'Lewis Carroll', None, 1865, 'Fiction',
     'Alice follows a white rabbit down a hole, to a world where nothing works the way it should.'),
]

# A plain text without its own table of contents: address, file, the first and the last line of the book, and what BOOKS has.
NIGHTS = ('https://raw.githubusercontent.com/GITenberg/The-Arabian-Nights-Entertainments_128/master/128.txt',
          ('the-arabian-nights', 'The Arabian Nights', 'Andrew Lang', None, 1898, 'Fiction',
           'Scheherazade saves her life by telling a king a story every night: Aladdin, Sindbad, the enchanted horse and many more.'))

WRONG = {'The Higher Learning as an Expression of the Pecuniary': 'The Higher Learning as an Expression of the Pecuniary Culture'}

SKIP = re.compile(r'^(titlepage|imprint|halftitlepage|colophon|uncopyright|endnotes|loi|toc|epigraph|frontispiece)(-\d+)?\.xhtml$')
X, EPUB, LANG = '{http://www.w3.org/1999/xhtml}', '{http://www.idpf.org/2007/ops}type', '{http://www.w3.org/XML/1998/namespace}lang'
KEEP = {'p', 'blockquote', 'em', 'strong', 'i', 'b', 'br', 'hr', 'ul', 'ol', 'li', 'h3', 'h4', 'h5', 'h6', 'cite', 'q', 'sup', 'sub',
        'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'dl', 'dt', 'dd'}
DROP = {'figure', 'img', 'svg', 'math', 'script', 'style', 'nav', 'audio', 'video', 'object'}
VERSE = re.compile(r'z3998:(verse|poem|song|hymn|lyrics)')
INDENT = re.compile(r'\bi([1-6])\b')
ROMAN = {'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100, 'D': 500, 'M': 1000}


def fetch(repo, file):
    with urllib.request.urlopen(RAW.format(repo=repo, file=file), timeout=30) as answer:
        return ET.fromstring(answer.read())


def number(roman):
    values = [ROMAN[c] for c in roman]
    return sum(-v if v < max(values[i:]) else v for i, v in enumerate(values))


def words(text):
    return len(re.findall(r'\w[\w’\'-]*', re.sub(r'<[^>]+>', ' ', html.unescape(text))))


def tidy(text):
    return re.sub(r'\s+', ' ', text.replace('\u2060', '').replace('\ufeff', ''))


class Writer:
    """Turns one chapter into simple HTML, and remembers which notes it mentions."""

    def __init__(self):
        self.notes = []

    def text(self, value):
        return html.escape(tidy(value or ''), quote=False)

    def inside(self, node, verse=False):
        out = self.text(node.text)
        for child in node:
            out += self.element(child, verse) + self.text(child.tail)
        return out

    def element(self, node, verse=False):
        if not isinstance(node.tag, str):
            return ''
        tag, kind = node.tag.replace(X, ''), node.get(EPUB, '')
        if tag in DROP or not node.tag.startswith(X):
            return ''
        if 'noteref' in kind:
            note = node.get('href', '').split('#')[-1]
            self.notes.append(note)
            n = len(self.notes)
            return f'<sup><a href="#note-{n}" id="ref-{n}" aria-label="Note {n}">{n}</a></sup>'
        if 'backlink' in kind:
            return ''
        verse = verse or bool(VERSE.search(kind))
        content = self.inside(node, verse)
        if tag in ('h1', 'h2'):
            tag = 'h3'
        if tag not in KEEP:
            step = verse and INDENT.search(node.get('class', ''))
            return '\u2003' * int(step.group(1)) + content if step else content
        if tag in ('br', 'hr'):
            return f'<{tag}>'
        if not content.strip():
            return ''
        if 'bridgehead' in kind:
            content = f'<i>{content.strip()}</i>'
        attributes = ' class="verse"' if verse and tag == 'p' else ''
        lang = node.get(LANG, '')
        if re.fullmatch(r'[a-z]{2,3}(-[A-Za-z]{2,4})?', lang):
            attributes += f' lang="{lang}"'
        return f'<{tag}{attributes}>{content.strip() if tag not in ("i", "b", "em", "strong", "q", "cite") else content}</{tag}>'

    def chapter(self, body):
        parts = [n for n in body if n.tag in (X + 'section', X + 'article')]
        if len(parts) == 1:
            # The page shows the title of a chapter itself.
            for holder in [parts[0], *parts[0].findall(f'{X}header')]:
                for child in list(holder)[:1]:
                    if re.fullmatch(re.escape(X) + '(h[1-6]|hgroup)', str(child.tag)):
                        holder.remove(child)
        return self.inside(body).strip()


def title_of(root):
    title = root.find(f'{X}head/{X}title')
    return tidy(title.text or '').strip()


def curly(text):
    text = html.escape(text, quote=False).replace('--', '—')
    text = re.sub(r"(^|[\s(—\u201c])'", '\\1‘', re.sub(r'(^|[\s(—\'])"', '\\1“', text))
    return re.sub(r'_([^_]+)_', r'<i>\1</i>', text.replace('"', '”').replace("'", '’'))


def nights():
    address, (slug, title, writer, _, year, genre, about) = NIGHTS
    with urllib.request.urlopen(address, timeout=30) as answer:
        text = answer.read().decode('ascii').replace('\r\n', '\n')
    text = text.split('*** START OF', 1)[1].split('\nEnd of Project Gutenberg', 1)[0]
    contents, text = text.split('\nContents\n', 1)[1].split('\n\n\n\n', 1)
    plain = lambda t: re.sub(r'[^a-z]', '', t.lower())
    names = {plain(n) for n in re.sub(r'\n {4}(and of)', r' \1', contents).split('\n') if n.strip()}
    blocks = [b for b in (re.sub(r'\s+', ' ', b).strip() for b in re.split(r'\n{2,}', text)) if b]
    starts = [i for i, b in enumerate(blocks) if plain(b) in names]
    if len(starts) != len(names):
        raise SystemExit(f'{len(starts)} chapters in the Arabian Nights, but {len(names)} in its contents')
    out, texts, part = [], [], None
    for start, end in zip(starts, starts[1:] + [len(blocks)]):
        name = blocks[start].replace('Calendar', 'Calender').replace("'", '’')
        if name == 'Preface':
            continue
        if name.startswith('The Seven Voyages'):
            part, name = name, 'How Sindbad came to tell his story'
        elif not name.endswith('Voyage'):
            part = None
        body = ' '.join('<hr>' if re.fullmatch(r'[*\s]+', b) else f'<p>{curly(b)}</p>' for b in blocks[start + 1:end])
        out.append({'title': name, 'words': words(body), **({'part': part} if part else {})})
        texts.append(body)
    entry = {'slug': slug, 'title': title, 'author': writer, 'year': year, 'genre': genre, 'about': about,
             'source': 'https://www.gutenberg.org/ebooks/128', 'chapters': out}
    return entry, texts


def make(book):
    repo, slug, title, writer, translator, year, genre, about = book
    toc = fetch(repo, 'toc.xhtml')
    files = []
    for link in toc.find(f'.//{X}nav[@id="toc"]').iter(f'{X}a'):
        file = link.get('href').split('#')[0].replace('text/', '')
        if file not in files and not SKIP.match(file):
            files.append(file)
    pages = {f: fetch(repo, f'text/{f}') for f in files}
    try:
        notes = {li.get('id'): li for li in fetch(repo, 'text/endnotes.xhtml').iter(f'{X}li')}
    except urllib.error.HTTPError:
        notes = {}

    chapters, texts, part = [], [], None
    for file in files:
        root = pages[file]
        name, w = title_of(root), Writer()
        content = w.chapter(root.find(f'{X}body'))
        match = re.fullmatch(r'(?:(Chapter|Part|Letter|Book|Volume) )?([IVXLCDM]+)(?:: (.+))?', name)
        length = words(content)
        if length < 12 and re.match(r'(part|volume|book|division)-', file):
            part = match.group(3) if match and match.group(3) else name  # a page with only the name of a part
            continue
        if not length or (file == 'dedication.xhtml' and length < 60):
            continue
        if w.notes:
            items = []
            for n, note in enumerate(w.notes, 1):
                text = w.inside(notes[note]).strip() if note in notes else ''
                items.append(f'<li id="note-{n}">{text} <a href="#ref-{n}" aria-label="Back to the text">↩</a></li>')
            content += '<h3>Notes</h3><ol class="notes">' + ''.join(items) + '</ol>'
        if match:
            name = match.group(3) or f'{match.group(1) or "Chapter"} {number(match.group(2))}'
        chapter = {'title': WRONG.get(name, name), 'words': length}
        if match and match.group(3):
            by_file = re.fullmatch(r'chapter-(?:\d+-)?(\d+)\.xhtml', file)
            chapter['number'] = int(by_file.group(1)) if by_file else number(match.group(2))
        if part:
            chapter['part'] = part
        chapters.append(chapter)
        texts.append(content)

    entry = {'slug': slug, 'title': title, 'author': writer, 'year': year, 'genre': genre, 'about': about,
             'source': f'https://standardebooks.org/ebooks/{repo.replace("_", "/")}', 'chapters': chapters}
    if translator:
        entry['translator'] = translator
    return entry, texts


def main():
    with ThreadPoolExecutor(6) as pool:
        made = list(pool.map(make, BOOKS))
    made.insert(1, nights())
    (OUT / 'text').mkdir(parents=True, exist_ok=True)
    for entry, texts in made:
        (OUT / 'text' / f'{entry["slug"]}.json').write_text(json.dumps(texts, ensure_ascii=False, indent=0) + '\n', encoding='utf-8')
        print(f'{entry["slug"]:38} {len(texts):3} chapters {sum(c["words"] for c in entry["chapters"]):7} words')
    (OUT / 'index.json').write_text(json.dumps([e for e, _ in made], ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
