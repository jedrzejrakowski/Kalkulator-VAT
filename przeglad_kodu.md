# Przegląd kodu — Kalkulator celów mieszanych

Data: 2026-12-09. Stan: `main` @ 9abdac9. Testy: 171 przechodzi, `tsc -b` i build czyste.

**Poprawione na tej gałęzi:** 1, 2, 3, 4 (`POWERTRAIN_LABELS`), 6 (tryb kwoty wraca po leasingu), 7.
Zostają: 8 (CI), 10 (do decyzji księgowej).

## Błędy (do poprawy)

1. **Opis księgowania leasingu kłamie przy odsetkach „w całości”.**
   `src/domain/calculate.ts:43` zawsze pisze „część kapitałowa ponad limit i 25% części
   odsetkowej”, a od #25 domyślnie odsetki są w kosztach w 100%. Sprawdzone: przy
   `interest75: false` kwota NKUP (np. 1393,75 zł) to sam kapitał — 25% odsetek nie ma.
   Ten tekst trafia też do PDF i Excela. Poprawka: dopisywać „i 25% części odsetkowej”
   tylko gdy `input.interest75`.

2. **README sprzeczne z programem w sprawie odsetek.** README (linie 42 i 47–52) mówi, że
   odsetki „wchodzą do kosztów w 75%”, a przełącznik pozwala ująć je w całości. Program od #25
   domyślnie ujmuje je w całości, a przełącznik nazywa się „Odsetki w kosztach”
   (75% / W całości). Tabela „Rodzaje wydatków” też podaje „odsetkowa w 75%”.

3. **README opisuje stary przycisk PDF.** Linie 29–31: „otwiera okno drukowania przeglądarki”.
   Od #23 przycisk pobiera gotowy plik PDF (`pdf.ts`). Okno drukowania otwiera tylko
   „Drukuj dekret” w pasku zainstalowanej aplikacji (`TitleBar.tsx`).

## Pozostałości i drobiazgi

4. **Martwy eksport `POWERTRAIN_LABELS`** (`src/domain/limits.ts:21`) — nigdzie nieużywany
   (napisy napędów siedzą w `NAPEDY` w `App.tsx`). Do usunięcia.
   `iloczynPrzezIloraz` w `grosze.ts` też jest nieużywany, ale plik jest wspólny
   z Kalkulatorem walut — zostawić.
5. **README: „pola przyjmują wyłącznie liczby całkowite”** (prewspółczynnik, proporcja) —
   `PercentField` z `roundUp` zaokrągla w górę, więc w praktyce się zgadza; do sprawdzenia
   tylko, czy treść podpowiedzi na ekranie mówi to samo.
6. **Tryb kwoty po wyjściu z leasingu** (`App.tsx:160`): leasing przełącza na „Netto”, a po
   powrocie do np. eksploatacji zostaje „Netto”, choć domyślnie jest „Brutto”. Łatwo wpisać
   kwotę brutto w trybie netto. Do decyzji: przywracać poprzedni tryb albo zostawić.
7. **Data objaśnień MF w README** — „objaśnienia podatkowe MF z 9 lipca 2019 r.”; oficjalne
   objaśnienia w sprawie samochodów osobowych są z **9 kwietnia 2020 r.**
   (podatki.gov.pl). Warto sprawdzić i poprawić cytat.
8. **Wdrożenie (CI)**: `ssh-keyscan` przy każdym przebiegu ufa kluczowi serwera „na słowo”.
   Bezpieczniej trzymać odcisk klucza VPS w sekrecie i zapisywać go do `known_hosts`.
   Ryzyko małe, poprawka 2 linie.
9. **Service worker**: czcionki Google (inny origin) nie są zapisywane, więc offline
   aplikacja przechodzi na czcionkę systemową. Działa, tylko wygląda inaczej — nic nie trzeba.

## Do sprawdzenia przez księgową (nie błąd programu na pewno)

10. **Ubezpieczenia a reguła 75%.** Program: AC/GAP — tylko limit 150 000 zł, bez 75%;
    OC/NNW/assistance — 100%. Źródła wtórne się różnią:
    - OC — powszechnie poza 75%;
    - NNW (i assistance niezależny od wartości auta) — część źródeł: w pełni w kosztach;
    - AC — część źródeł (np. pit.pl) zalicza dobrowolne AC do „wydatków z tytułu używania”,
      czyli po limicie 150 000 zł jeszcze 75%.
    Jeśli księgowa uzna, że AC podlega 75%, trzeba dopisać to w `cost.ts` (insuranceAC)
    i w dekrecie (opis NKUP).

## Co działa dobrze

- Rachunek na groszach (BigInt) z jednym zaokrągleniem — dekret zawsze się bilansuje
  (sprawdzone dla firmy i NGO, oba warianty odsetek).
- Odporne wczytywanie ustawień i planu kont z `localStorage` (tryb prywatny nie psuje aplikacji).
- Service worker „najpierw sieć” — poprawki reguł nie utkną w pamięci przeglądarki.
