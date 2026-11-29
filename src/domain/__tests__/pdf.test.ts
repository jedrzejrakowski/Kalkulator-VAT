import { describe, expect, it } from 'vitest';
import { calculate } from '../calculate';
import { DEFAULT_INPUT } from '../defaults';
import { koduj, plikPdf, szerokosc, zlam } from '../pdf';
import type { CalculatorInput } from '../types';

const rataBnp: CalculatorInput = {
  ...DEFAULT_INPUT,
  entityType: 'ngo',
  prePercent: 50,
  salesPercent: 100,
  businessSharePercent: 50,
  category: 'leasing',
  amountMode: 'net',
  amount: 2216.07,
  vatRatePercent: 23,
  interestNet: 38.39,
  ratioOverridePercent: 58.44,
};

const jakoTekst = (b: Uint8Array) => Array.from(b, (k) => String.fromCharCode(k)).join('');

/**
 * Odczytuje tekst stron tak jak przeglądarka PDF przy kopiowaniu: numery
 * znaków z poleceń Tj tłumaczy przez mapę /ToUnicode właściwej czcionki.
 */
function odczytaj(pdf: string): string {
  const obiekt = (nr: string) => {
    const start = pdf.indexOf(`\n${nr} 0 obj\n`);
    return pdf.slice(start, pdf.indexOf('endobj', start));
  };
  const mapy = new Map<string, Map<string, string>>();
  for (const m of pdf.matchAll(/\/(F\d) (\d+) 0 R/g)) {
    if (mapy.has(m[1])) continue;
    const nrMapy = /\/ToUnicode (\d+) 0 R/.exec(obiekt(m[2]))![1];
    const mapa = new Map<string, string>();
    for (const p of obiekt(nrMapy).matchAll(/<([0-9A-F]{4})> <([0-9A-F]{4})>/g))
      mapa.set(p[1], String.fromCharCode(parseInt(p[2], 16)));
    mapy.set(m[1], mapa);
  }
  const linie: string[] = [];
  for (const t of pdf.matchAll(/\/(F\d) [\d.]+ Tf [^<]*<([0-9A-F]*)> Tj/g)) {
    const mapa = mapy.get(t[1])!;
    linie.push((t[2].match(/.{4}/g) ?? []).map((k) => mapa.get(k) ?? '?').join(''));
  }
  return linie.join('\n');
}

describe('plik PDF rozliczenia', () => {
  const pdf = jakoTekst(plikPdf(rataBnp, calculate(rataBnp), new Date(2026, 10, 25, 12, 0)));

  it('ma nagłówek, zakończenie i poprawną tablicę odsyłaczy', () => {
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(xref, xref + 4)).toBe('xref');
    // Każdy wpis w tablicy wskazuje dokładnie na początek swojego obiektu.
    const wpisy = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    wpisy.forEach((przesuniecie, i) => expect(pdf.slice(przesuniecie).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('podaje długości strumieni zgodne z treścią', () => {
    for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
      const start = m.index! + m[0].length;
      expect(pdf.slice(start + Number(m[1]), start + Number(m[1]) + 10)).toBe('\nendstream');
    }
  });

  it('osadza czcionkę z mapą Unicode', () => {
    expect(pdf).toContain('/FontFile2');
    expect(pdf).toContain('/Encoding /Identity-H');
    expect(pdf).toContain('/ToUnicode');
    // Bez odwołania do nieosadzonej Helvetiki — to ona gubiła polskie litery.
    expect(pdf).not.toContain('/BaseFont /Helvetica');
  });

  it('zawiera dekret i polskie litery, odczytane przez mapę /ToUnicode', () => {
    const tekst = odczytaj(pdf);
    expect(tekst).toContain('Wn 402-13');
    expect(tekst).toContain('1492,17');
    expect(tekst).toContain('Kalkulator celów mieszanych');
    expect(tekst).toContain('Dane wejściowe');
    expect(tekst).toContain('Działalność statutowa');
    expect(tekst).not.toContain('?');
  });

  it('ma przynajmniej jedną stronę A4 i numery stron', () => {
    const stron = Number(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(pdf)![1]);
    expect(stron).toBeGreaterThanOrEqual(1);
    expect(pdf).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(odczytaj(pdf)).toContain(`Strona 1 z ${stron}`);
  });
});

describe('tekst w PDF', () => {
  it('koduje polskie litery i zastępuje znaki spoza czcionki', () => {
    const pytajnik = koduj('?')[0];
    expect(koduj('ąćęłńśźż ĄĆĘŁŃŚŹŻ óÓ')).not.toContain(pytajnik);
    expect(koduj('ąę', 'gruba')).not.toContain(koduj('?', 'gruba')[0]);
    expect(koduj('✓')).toEqual(koduj('OK'));
    expect(koduj('—„”…')).not.toContain(pytajnik);
  });

  it('łamie długi tekst tak, że każda linia mieści się w kolumnie', () => {
    const t = 'Część kapitałowa ponad limit wyłączona z kosztów — według objaśnień MF z 9 lipca 2019 r.';
    const linie = zlam(t, 'zwykla', 9.5, 120);
    expect(linie.length).toBeGreaterThan(1);
    linie.forEach((l) => expect(szerokosc(l, 'zwykla', 9.5)).toBeLessThanOrEqual(120));
    expect(linie.join(' ')).toBe(t);
  });
});
