"""
Generuje src/domain/pdfCzcionki.ts — czcionkę osadzaną w eksporcie PDF.

Bez osadzonej czcionki PDF tylko odwołuje się do Helvetiki, a przeglądarka
podstawia własną; część z nich (Acrobat, podgląd w Windows) gubi wtedy polskie
litery. Osadzamy więc podzbiór Liberation Sans (metrycznie zgodnej z
Helvetiką/Arialem, licencja SIL OFL 1.1) — tylko znaki, których używa
rozliczenie, żeby plik i aplikacja pozostały małe.

Licencja OFL zastrzega nazwę „Liberation” dla wersji niezmienionych, a
podzbiór jest wersją zmienioną — dlatego nazywa się „KalkulatorSans”. Nota
o prawach autorskich i licencji zostaje w tabeli `name` czcionki.

Uruchomienie (potrzebny pakiet fonttools):
    python3 scripts/czcionki-pdf.py /ścieżka/do/LiberationSans-Regular.ttf /ścieżka/do/LiberationSans-Bold.ttf
"""

import base64
import io
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

POLSKIE = 'ĄąĆćĘęŁłŃńÓóŚśŹźŻż'
DODATKOWE = '–—‘’‚“”„…•€‰−≤≥→×₂✓'
ZNAKI = (
    [chr(c) for c in range(0x20, 0x7F)]
    + [chr(c) for c in range(0xA0, 0x100)]
    + list(POLSKIE)
    + list(DODATKOWE)
)

NAZWY = {'zwykla': 'KalkulatorSans', 'gruba': 'KalkulatorSans-Bold'}


def podzbior(sciezka: str, nazwa: str) -> TTFont:
    font = TTFont(sciezka)
    opcje = subset.Options()
    opcje.name_IDs = ['*']
    opcje.name_languages = [0x409]
    opcje.notdef_outline = True
    opcje.recalc_bounds = True
    opcje.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'kern', 'DSIG']
    opcje.layout_features = []
    opcje.hinting = False
    sub = subset.Subsetter(opcje)
    sub.populate(unicodes=[ord(z) for z in ZNAKI])
    sub.subset(font)

    rodzina, styl = (nazwa.split('-') + ['Regular'])[:2]
    tabela = font['name']
    for rekord in list(tabela.names):
        if rekord.nameID in (1, 3, 4, 6, 16, 17):
            tabela.removeNames(nameID=rekord.nameID)
    for nid, wartosc in {1: rodzina, 2: styl, 3: f'{nazwa};subset', 4: nazwa.replace('-', ' '), 6: nazwa}.items():
        tabela.setName(wartosc, nid, 3, 1, 0x409)
    tabela.setName(
        'Podzbiór (wersja zmieniona) Liberation Sans 2.1.5 na potrzeby eksportu PDF.',
        10, 3, 1, 0x409,
    )
    return font


def opis(font: TTFont, nazwa: str) -> str:
    jednostki = font['head'].unitsPerEm
    skala = lambda v: round(v * 1000 / jednostki)  # noqa: E731
    porzadek = font.getGlyphOrder()
    gid_nazwy = {n: i for i, n in enumerate(porzadek)}
    cmap = font.getBestCmap()
    gid = {cp: gid_nazwy[n] for cp, n in sorted(cmap.items())}
    hmtx = font['hmtx']
    szer = [skala(hmtx[n][0]) for n in porzadek]
    head = font['head']
    os2 = font['OS/2']
    bbox = [skala(head.xMin), skala(head.yMin), skala(head.xMax), skala(head.yMax)]

    bufor = io.BytesIO()
    font.save(bufor)
    dane = base64.b64encode(bufor.getvalue()).decode('ascii')

    linie = [
        '  {',
        f"    nazwa: '{nazwa}',",
        f'    bbox: [{", ".join(map(str, bbox))}],',
        f'    wznoszenie: {skala(os2.sTypoAscender)},',
        f'    obnizenie: {skala(os2.sTypoDescender)},',
        f'    wersaliki: {skala(getattr(os2, "sCapHeight", 0) or os2.sTypoAscender)},',
        f'    gid: {{{", ".join(f"{cp}: {g}" for cp, g in gid.items())}}},',
        f'    szer: [{", ".join(map(str, szer))}],',
        f"    dane: '{dane}',",
        '  }',
    ]
    return '\n'.join(linie)


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    zwykla = podzbior(sys.argv[1], NAZWY['zwykla'])
    gruba = podzbior(sys.argv[2], NAZWY['gruba'])
    wynik = f"""// Plik wygenerowany przez scripts/czcionki-pdf.py — nie edytuj ręcznie.
//
// Podzbiór czcionki Liberation Sans 2.1.5 (wersja zmieniona, przemianowana
// na „KalkulatorSans” zgodnie z zastrzeżeniem nazwy w licencji).
// Digitized data copyright (c) 2010 Google Corporation.
// Copyright (c) 2012 Red Hat, Inc. with Reserved Font Name Liberation.
// Licencja: SIL Open Font License 1.1 — https://openfontlicense.org

export interface CzcionkaPdf {{
  /** Nazwa czcionki w pliku PDF (bez przedrostka podzbioru). */
  nazwa: string;
  /** Prostokąt obejmujący wszystkie znaki, w tysięcznych częściach em. */
  bbox: [number, number, number, number];
  wznoszenie: number;
  obnizenie: number;
  wersaliki: number;
  /** Punkt kodowy Unicode → numer znaku (GID) w podzbiorze. */
  gid: Record<number, number>;
  /** Szerokość każdego znaku (po GID), w tysięcznych częściach em. */
  szer: number[];
  /** Plik TrueType podzbioru, base64. */
  dane: string;
}}

export const CZCIONKI: {{ zwykla: CzcionkaPdf; gruba: CzcionkaPdf }} = {{
  zwykla:
{opis(zwykla, NAZWY['zwykla'])},
  gruba:
{opis(gruba, NAZWY['gruba'])},
}};
"""
    with open('src/domain/pdfCzcionki.ts', 'w', encoding='utf-8') as plik:
        plik.write(wynik)


if __name__ == '__main__':
    main()
