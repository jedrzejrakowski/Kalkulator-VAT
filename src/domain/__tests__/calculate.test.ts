import { describe, expect, it } from 'vitest';
import { calculate, podzialKosztu, udzialy } from '../calculate';
import { round2 } from '../money';
import { DEFAULT_INPUT } from '../defaults';
import { splitAmount } from '../vat';
import type { CalculatorInput } from '../types';

function input(overrides: Partial<CalculatorInput> = {}): CalculatorInput {
  return { ...DEFAULT_INPUT, ...overrides };
}

describe('podział kwoty', () => {
  it('wylicza VAT od kwoty netto', () => {
    expect(splitAmount('net', 1000, 23)).toEqual({ net: 1000, vat: 230, gross: 1230 });
  });

  it('wydziela VAT z kwoty brutto', () => {
    expect(splitAmount('gross', 1230, 23)).toEqual({ net: 1000, vat: 230, gross: 1230 });
  });
});

describe('działalność gospodarcza — użytek mieszany', () => {
  const result = calculate(input({ amount: 1230, amountMode: 'gross' }));

  it('odlicza połowę podatku naliczonego', () => {
    expect(result.vat.deductionRate).toBe(0.5);
    expect(result.vat.deductible).toBe(115);
    expect(result.vat.nonDeductible).toBe(115);
  });

  it('podstawą kosztu jest netto powiększone o VAT nieodliczony', () => {
    expect(result.costBase).toBe(1115);
  });

  it('do kosztów trafia 75% podstawy', () => {
    expect(result.kup).toBe(836.25);
    expect(result.nkup).toBe(278.75);
  });
});

describe('fundacja z działalnością gospodarczą i statutową', () => {
  it('przy prewspółczynniku 50% odlicza 25% podatku', () => {
    const result = calculate(input({ entityType: 'ngo', prePercent: 50, amount: 1230 }));
    expect(result.vat.deductionRate).toBe(0.25);
    expect(result.vat.deductible).toBe(57.5);
    expect(result.vat.nonDeductible).toBe(172.5);
  });

  it('uwzględnia proporcję sprzedaży obok prewspółczynnika', () => {
    const result = calculate(
      input({ entityType: 'ngo', prePercent: 60, salesPercent: 80, amount: 1230 }),
    );
    // 60% * 80% * 50% = 24%
    expect(result.vat.deductionRate).toBeCloseTo(0.24, 10);
    expect(result.vat.deductible).toBe(55.2);
  });

  it('najpierw dzieli koszt według alokacji, a regułę 75% stosuje tylko do części gospodarczej', () => {
    const result = calculate(
      input({ entityType: 'ngo', prePercent: 50, businessSharePercent: 40, amount: 1230 }),
    );
    // netto 1000, VAT 230: statutowa 600 + 115 (cały VAT jej połowy), gospodarcza 400 + 57,50
    expect(result.statutory).toBe(715);
    expect(result.kup).toBe(343.13); // 457,50 × 75%
    expect(result.nkup).toBe(114.37);
    expect(result.statutory + result.kup + result.nkup).toBeCloseTo(result.costBase, 10);
  });

  it('obie części VAT sumują się do podatku z faktury', () => {
    const result = calculate(input({ entityType: 'ngo', prePercent: 37, amount: 999.99 }));
    expect(result.vat.deductible + result.vat.nonDeductible).toBeCloseTo(result.vat.vat, 10);
  });
});

describe('limity wartości pojazdu od 2026 roku', () => {
  const purchase = (overrides: Partial<CalculatorInput>) =>
    calculate(input({ category: 'purchase', amountMode: 'net', amount: 200_000, ...overrides }));

  it('samochód spalinowy powyżej 50 g/km ma limit 100 000 zł', () => {
    const result = purchase({ powertrain: 'emissionHigh' });
    expect(result.limit?.value).toBe(100_000);
    // wartość początkowa: 200 000 + 23 000 nieodliczonego VAT
    expect(result.depreciation?.initialValue).toBe(223_000);
    expect(result.limit?.ratio).toBeCloseTo(100_000 / 223_000, 10);
  });

  it('samochód poniżej 50 g/km ma limit 150 000 zł', () => {
    expect(purchase({ powertrain: 'emissionLow' }).limit?.value).toBe(150_000);
  });

  it('samochód elektryczny ma limit 225 000 zł', () => {
    const result = purchase({ powertrain: 'zeroEmission' });
    expect(result.limit?.value).toBe(225_000);
    // wartość początkowa poniżej limitu — całość odpisu jest kosztem
    expect(result.limit?.ratio).toBe(1);
    expect(result.depreciation?.annualNkup).toBe(0);
  });

  it('pozwala nadpisać limit ręcznie', () => {
    const result = purchase({ powertrain: 'emissionHigh', limitOverride: 165_000 });
    expect(result.limit?.value).toBe(165_000);
    expect(result.limit?.overridden).toBe(true);
  });

  it('pozwala wpisać proporcję ręcznie zamiast wyliczać ją z limitu', () => {
    const result = purchase({ powertrain: 'emissionHigh', ratioOverridePercent: 37.5 });
    expect(result.limit?.ratio).toBe(0.375);
    expect(result.limit?.ratioOverridden).toBe(true);
    const dep = result.depreciation!;
    // odpis roczny 44 600 zł (20% z 223 000) × 37,5%
    expect(dep.annualKup).toBe(16_725);
    expect(dep.annualNkup).toBe(27_875);
    expect(dep.lifetimeNkup).toBe(139_375);
  });

  it('rozbija odpis roczny na część kosztową i wyłączoną', () => {
    const result = purchase({ powertrain: 'emissionLow', depreciationRatePercent: 20 });
    const dep = result.depreciation!;
    expect(dep.annual).toBeCloseTo(dep.annualKup + dep.annualNkup, 2);
    expect(dep.annual).toBe(44_600);
  });
});

describe('leasing operacyjny', () => {
  it('limit obejmuje część kapitałową, a odsetki — jako koszt używania — idą w 75%', () => {
    const result = calculate(
      input({
        category: 'leasing',
        amountMode: 'net',
        amount: 2000,
        interestNet: 400,
        interest75: true,
        vehicleValue: 200_000,
        powertrain: 'emissionHigh',
      }),
    );
    expect(result.limit?.ratio).toBe(0.5);

    // netto 2000, VAT 460, nieodliczony 230 -> podstawa 2230
    expect(result.costBase).toBe(2230);
    // odsetki 400 netto to 20% raty, więc 46 zł nieodliczonego VAT
    // kapitał: 1784 × 50% = 892 KUP; odsetki 446 × 75% = 334,50 KUP
    expect(result.kup).toBe(1226.5);
    expect(result.nkup).toBe(1003.5);
  });

  it('opis księgowania wspomina 25% odsetek tylko przy odsetkach w 75%', () => {
    const rata = (interest75: boolean) =>
      calculate(
        input({ category: 'leasing', amountMode: 'net', amount: 2000, interestNet: 400, interest75 }),
      ).booking.join(' ');
    expect(rata(true)).toContain('25% części odsetkowej');
    expect(rata(false)).not.toContain('odsetkowej');
  });

  it('bez wartości pojazdu ostrzega i nie stosuje limitu', () => {
    const result = calculate(
      input({ category: 'leasing', amountMode: 'net', amount: 2000, vehicleValue: 0 }),
    );
    expect(result.limit?.ratio).toBe(1);
    expect(result.warnings.join(' ')).toContain('wartości samochodu');
  });

  it('ręczna proporcja obejmuje tylko część kapitałową, bez wartości pojazdu i ostrzeżenia', () => {
    const result = calculate(
      input({
        category: 'leasing',
        amountMode: 'net',
        amount: 2000,
        interestNet: 400,
        interest75: true,
        vehicleValue: 0,
        ratioOverridePercent: 40,
      }),
    );
    // kapitał 1784 × 40% = 713,60; odsetki 446 × 75% = 334,50
    expect(result.kup).toBe(1048.1);
    expect(result.nkup).toBe(1181.9);
    expect(result.warnings.join(' ')).not.toContain('wartości samochodu');
  });
});

describe('faktura leasingowa z KSeF', () => {
  it('kapitał i odsetki z faktury dają jej kwoty VAT i brutto', () => {
    // 17467/09/2026/RL/LS: 2178,14 + 34,78 netto, VAT 508,97, brutto 2721,89.
    const result = calculate(
      input({ category: 'leasing', amountMode: 'net', amount: 2212.92, interestNet: 34.78 }),
    );
    expect(result.vat.vat).toBe(508.97);
    expect(result.vat.gross).toBe(2721.89);
  });
});

describe('podział rachunkowy organizacji', () => {
  // Faktura 17467/09/2026/RL/LS w fundacji: prewspółczynnik 50%, udział w koszcie 50%.
  const rata = (zmiany: Partial<CalculatorInput> = {}) =>
    calculate(
      input({
        entityType: 'ngo',
        prePercent: 50,
        salesPercent: 100,
        businessSharePercent: 50,
        category: 'leasing',
        amountMode: 'net',
        amount: 2212.92,
        interestNet: 34.78,
        ratioOverridePercent: 58.44,
        ...zmiany,
      }),
    );

  it('dzieli kapitał i odsetki osobno, każde z własnym VAT-em', () => {
    const a = rata().allocation!;
    // Statutowa: połowa netto (kapitał i odsetki) i cały VAT jej połowy.
    expect(a.statutory).toEqual({ net: 1106.46, vat: 254.49, total: 1360.95, odsetki: 21.39 });
    // Gospodarcza: połowa netto i tylko nieodliczona część jej VAT.
    expect(a.business).toEqual({ net: 1106.46, vat: 127.24, total: 1233.7, odsetki: 19.39 });
  });

  it('części sumują się do całego kosztu', () => {
    for (const businessSharePercent of [0, 37.5, 58.44, 100]) {
      const r = rata({ businessSharePercent, prePercent: 37, salesPercent: 88 });
      const a = r.allocation!;
      expect(a.statutory.total + a.business.total).toBeCloseTo(r.costBase, 10);
      expect(a.statutory.vat + a.business.vat).toBeCloseTo(r.vat.nonDeductible, 10);
      expect(r.statutory + r.kup + r.nkup).toBeCloseTo(r.costBase, 10);
    }
  });

  it('nie dotyczy działalności gospodarczej ani zakupu samochodu', () => {
    expect(rata({ entityType: 'business' }).allocation).toBeNull();
    expect(rata({ category: 'purchase' }).allocation).toBeNull();
  });
});

describe('ubezpieczenia', () => {
  it('AC podlega limitowi proporcjonalnemu', () => {
    const result = calculate(
      input({
        category: 'insuranceAC',
        amountMode: 'net',
        amount: 6000,
        vatRatePercent: 0,
        insuredValue: 300_000,
      }),
    );
    expect(result.kup).toBe(3000);
    expect(result.nkup).toBe(3000);
  });

  it('AC przyjmuje proporcję wpisaną ręcznie zamiast limitu do wartości ubezpieczenia', () => {
    const result = calculate(
      input({
        category: 'insuranceAC',
        amountMode: 'net',
        amount: 6000,
        vatRatePercent: 0,
        insuredValue: 0,
        ratioOverridePercent: 30,
      }),
    );
    expect(result.limit?.ratio).toBe(0.3);
    expect(result.limit?.ratioOverridden).toBe(true);
    expect(result.kup).toBe(1800);
    expect(result.nkup).toBe(4200);
    expect(result.warnings).toEqual([]);
  });

  it('OC jest kosztem w całości', () => {
    const result = calculate(
      input({ category: 'insuranceOC', amountMode: 'net', amount: 1200, vatRatePercent: 0 }),
    );
    expect(result.kup).toBe(1200);
    expect(result.nkup).toBe(0);
  });
});

describe('rata leasingowa w fundacji z kluczem kosztów 58,44%', () => {
  // Faktura 80 775,00 zł brutto, prewspółczynnik 50%, udział działalności
  // gospodarczej w koszcie 58,44%, wartość auta w granicach limitu.
  const result = calculate(
    input({
      entityType: 'ngo',
      category: 'leasing',
      amountMode: 'gross',
      amount: 80_775,
      vatRatePercent: 23,
      prePercent: 50,
      businessSharePercent: 58.44,
      vehicleValue: 100_000,
      powertrain: 'emissionHigh',
    }),
  );

  it('odlicza 25% podatku naliczonego', () => {
    expect(result.vat.deductionRate).toBe(0.25);
    expect(result.vat.deductible).toBeCloseTo(3776.06, 1);
    expect(result.vat.nonDeductible).toBeCloseTo(11_328.2, 1);
  });

  it('podstawa obejmuje netto i VAT niepodlegający odliczeniu', () => {
    expect(result.costBase).toBeCloseTo(76_998.94, 1);
  });

  it('statutowa dostaje 41,56% netto i cały VAT swojej połowy, gospodarcza resztę', () => {
    // Bez odsetek i w granicach limitu część gospodarcza w całości jest kosztem.
    expect(result.statutory).toBe(34_844.9);
    expect(result.kup).toBe(42_154.03);
    expect(result.nkup).toBe(0);
  });

  it('rozdział pokrywa całą podstawę', () => {
    expect(result.kup + result.statutory + result.nkup).toBeCloseTo(result.costBase, 2);
  });
});

describe('zaokrąglenie połówki grosza', () => {
  // Każdy z tych przypadków dawał grosz za mało, bo kwota kończąca się równo
  // na połowie grosza leży w pamięci komputera jako …4999… i była ścinana w dół.

  it('odliczenie 50% — 32,05 zł VAT to 16,025, czyli 16,03', () => {
    const r = calculate(input({ amount: 139.33, amountMode: 'net' }));
    expect(r.vat.vat).toBe(32.05);
    expect(r.vat.deductible).toBe(16.03);
    expect(r.vat.nonDeductible).toBe(16.02);
    // Błąd szedł dalej: nieodliczony VAT i podstawa kosztu wychodziły o grosz za wysokie.
    expect(r.costBase).toBe(155.35);
  });

  it('odliczenie organizacji liczone z procentów, nie z gotowego wskaźnika', () => {
    // 73% × 88% × 50% z 187,50 zł to dokładnie 60,225.
    const r = calculate(
      input({ entityType: 'ngo', prePercent: 73, salesPercent: 88, amount: 815.2, amountMode: 'net' }),
    );
    expect(r.vat.vat).toBe(187.5);
    expect(r.vat.deductible).toBe(60.23);
    expect(r.vat.deductible + r.vat.nonDeductible).toBeCloseTo(r.vat.vat, 10);
  });

  it('podział 75% kosztów eksploatacyjnych', () => {
    // Podstawa 112,10 zł × 75% to dokładnie 84,075.
    const r = calculate(input({ amount: 100.54, amountMode: 'net' }));
    expect(r.costBase).toBe(112.1);
    expect(r.kup).toBe(84.08);
    expect(r.nkup).toBe(28.02);
  });
});

describe('rozbicie do dekretu', () => {
  it('nie ma go przy zakupie, a poza leasingiem odsetki są zerowe', () => {
    expect(calculate(input({ category: 'purchase', amount: 50000, vehicleValue: 50000 })).rozbicie).toBeNull();
    const paliwo = calculate(input({ category: 'operating', amount: 500 })).rozbicie!;
    expect(paliwo.odsetki).toEqual({ statutowa: 0, statutowaWKosztach: 0, statutowaPozaKosztami: 0, kup: 0, nkup: 0, razem: 0 });
    expect(Math.round((paliwo.razem.razem + paliwo.vatOdliczony) * 100) / 100).toBe(paliwo.brutto);
  });

  it('w firmie nie ma części statutowej, a całość spina się z kwotą brutto', () => {
    const r = calculate(
      input({ category: 'leasing', amountMode: 'net', amount: 2212.92, interestNet: 34.78, vehicleValue: 180000 }),
    ).rozbicie!;
    expect(r.glowna.statutowa).toBe(0);
    expect(r.odsetki.statutowa).toBe(0);
    expect(Math.round((r.razem.razem + r.vatOdliczony) * 100) / 100).toBe(r.brutto);
    expect(Math.round((r.glowna.razem + r.odsetki.razem) * 100) / 100).toBe(r.razem.razem);
  });
});

describe('pasek podziału kosztu', () => {
  const suma = (i: CalculatorInput) =>
    round2(podzialKosztu(calculate(i)).reduce((s, c) => s + c.kwota, 0));
  const koszt = (i: CalculatorInput) => {
    const { vat } = calculate(i);
    return round2(vat.gross - vat.deductible);
  };

  it.each([
    ['eksploatacja w firmie', input({ amount: 1230 })],
    ['leasing fundacji, wariant B', input({ entityType: 'ngo', category: 'leasing', amountMode: 'net', amount: 2780, interestNet: 380, vehicleValue: 250_000 })],
    ['zakup w firmie', input({ category: 'purchase', amountMode: 'net', amount: 200_000 })],
    ['zakup w fundacji', input({ entityType: 'ngo', category: 'purchase', amountMode: 'net', amount: 200_000 })],
  ])('części sumują się do całego kosztu — %s', (_, i) => {
    expect(suma(i)).toBe(koszt(i));
  });

  it('pomija puste części', () => {
    expect(podzialKosztu(calculate(input({ amount: 1230 }))).map((c) => c.rodzaj)).toEqual(['kup', 'nkup']);
  });
});

describe('udziały procentowe w pasku podziału', () => {
  const setne = (u: number[]) => u.reduce((s, x) => s + Math.round(x * 10_000), 0);

  it('rata BNP w wariancie B daje razem 100%, a nie 99,99%', () => {
    // 725,53 / 509,91 / 1 362,90 — samo zaokrąglenie dawało 27,92 + 19,62 + 52,45
    const u = udzialy([725.53, 509.91, 1362.9]);
    expect(setne(u)).toBe(10_000);
    expect(u.map((x) => Math.round(x * 10_000))).toEqual([2792, 1963, 5245]);
  });

  it('zawsze sumuje się do 100%', () => {
    for (const kwoty of [[1, 1, 1], [0.01, 0.01, 999.98], [33.33, 33.33, 33.34], [5, 7]]) {
      expect(setne(udzialy(kwoty))).toBe(10_000);
    }
  });

  it('pusta całość to same zera', () => {
    expect(udzialy([0, 0])).toEqual([0, 0]);
  });
});
