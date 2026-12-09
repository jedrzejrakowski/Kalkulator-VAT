# Kalkulator — samochód osobowy do celów mieszanych

Rozlicza pojedynczą fakturę dotyczącą firmowego samochodu osobowego używanego do celów
mieszanych, czyli bez ewidencji przebiegu i bez zgłoszenia VAT-26. Odpowiada na trzy pytania:
ile VAT-u podlega odliczeniu, ile podatku powiększa wartość kosztu i jaka część wydatku trafia
do kosztów uzyskania przychodu.

**Kalkulator online: https://samochod.apkownia.cloud**

## Dwa tryby rozliczenia VAT

**Działalność gospodarcza** — pełne prawo do odliczenia ograniczone do 50% z uwagi na użytek
mieszany (art. 86a ust. 1 ustawy o VAT).

**Fundacja lub stowarzyszenie** prowadzące równolegle działalność gospodarczą i statutową —
wskaźniki mnożą się kolejno:

```
odliczenie = VAT × prewspółczynnik × proporcja sprzedaży × 50%
```

Przy prewspółczynniku 50% i braku sprzedaży zwolnionej daje to 25% podatku do odliczenia:
połowa przypada na działalność niegospodarczą i nie podlega odliczeniu w ogóle, a z drugiej
połowy odliczeniu podlega 50%, czyli 25% całości.

Prewspółczynnik i proporcję sprzedaży zaokrągla się w górę do pełnych procentów
(art. 86 ust. 2g i art. 90 ust. 4 ustawy o VAT), dlatego pola przyjmują wyłącznie liczby całkowite.

Przycisk „Zapisz jako PDF” pod wynikiem pobiera gotowy plik PDF (składa go `src/domain/pdf.ts`,
bez okna drukowania). Plik zawiera datę wyliczenia, dane wejściowe, wynik, dekret, opis
księgowania i podstawę prawną. W zainstalowanej aplikacji przycisk „Drukuj dekret” w pasku
tytułu otwiera zwykłe okno drukowania.

„Pobierz Excel” zapisuje to samo jako arkusz .xlsx — kwoty i procenty są liczbami, a nie
tekstem, więc można na nich dalej liczyć. Plik składa `src/domain/xlsx.ts` z archiwum ZIP
z `src/domain/zip.ts` (ten sam co w Kalkulatorze walut), bez dodatkowej biblioteki.

## Rodzaje wydatków

| Wydatek | Koszt podatkowy |
| --- | --- |
| Eksploatacja — paliwo, serwis, opony, myjnia, parking | 75% podstawy |
| Rata leasingu, najmu, dzierżawy | część kapitałowa objęta limitem, odsetkowa w całości (do wyboru 75%) |
| Zakup samochodu | odpisy amortyzacyjne objęte limitem |
| Ubezpieczenie AC, GAP | proporcjonalnie do limitu 150 000 zł |
| Ubezpieczenie OC, NNW, assistance | w całości |

Przy racie leasingu wpisuje się osobno kapitał i odsetki netto — tak, jak stoją w dwóch
pozycjach faktury. Limit wartości pojazdu obejmuje tylko kapitał. Odsetki wraz z nieodliczonym
VAT od nich limitowi nie podlegają. Domyślnie wchodzą do kosztów w całości, jako koszt
finansowania. Przełącznik „Odsetki w kosztach” → „75%” traktuje je jak inne wydatki na używanie
samochodu i wyłącza 25% z kosztów (art. 23 ust. 1 pkt 46a ustawy o PIT, art. 16 ust. 1 pkt 51
ustawy o CIT; objaśnienia podatkowe MF z 9 kwietnia 2020 r.) — jeśli tak zdecyduje księgowość.

Podstawą kosztu jest zawsze kwota netto powiększona o VAT niepodlegający odliczeniu
(art. 23 ust. 5a ustawy o PIT, art. 16 ust. 5a ustawy o CIT).

## Limity wartości pojazdu

Limity obowiązujące od 1 stycznia 2026 r. — art. 23 ust. 1 pkt 4 ustawy o PIT,
art. 16 ust. 1 pkt 4 ustawy o CIT:

| Pojazd | Limit |
| --- | --- |
| Emisja CO₂ od 50 g/km | 100 000 zł |
| Emisja CO₂ poniżej 50 g/km | 150 000 zł |
| Elektryczny lub wodorowy | 225 000 zł |

Pole z limitem jest edytowalne — do umów objętych przepisami przejściowymi można wpisać
limit sprzed 2026 r.

Proporcję limitu można też wpisać ręcznie (leasing, zakup, ubezpieczenie AC) — zaznacz „Wpisz proporcję
ręcznie” i podaj procent. Wtedy limit i wartość pojazdu (lub wartość dla celów ubezpieczenia)
nie wpływają na wynik.

Limit dla składek AC jest osobny i wynosi 150 000 zł niezależnie od rodzaju napędu — również
dla pojazdów elektrycznych. Nie zależy więc od emisji CO₂, w odróżnieniu od limitów amortyzacji
i leasingu. Pole pozostaje edytowalne.

## Alokacja kosztu w organizacji

W trybie fundacji dostępne jest pole „Udział działalności gospodarczej w koszcie”. Nie wynika
ono wprost z ustawy — odzwierciedla politykę rachunkowości organizacji i domyślnie wynosi 100%.

Kolejność ma znaczenie: **najpierw podział, potem limity**. Każda część faktury (przy leasingu
osobno kapitał i odsetki) dzieli się na statutową i gospodarczą. Netto — według udziału
w koszcie; VAT idzie za swoim źródłem: część statutowa nie ma prawa do odliczenia, więc
dostaje cały podatek przypadający na nią według prewspółczynnika, a gospodarcza — tylko tę
część swojego podatku, której nie odliczono. Dalej są dwa warianty
do wyboru:

- **wariant B** (domyślny): limit wartości pojazdu i reguła 75% liczone od obu części, bo
  dotyczą samochodu, a nie rodzaju działalności. Część statutowa dzieli się na tę w kosztach
  (konto kosztu) i tę ponad limity (konto wyłączeń);
- **wariant A**: część statutowa bez limitów, w całości na koncie kosztu.

W obu wariantach koszt podatkowy działalności gospodarczej jest ten sam — różni się tylko
podział części statutowej. Kalkulator podaje ten podział rachunkowy (np. na konta 500 i 501), z odsetkami
wykazanymi w każdej części osobno. Przy zakupie samochodu podziału nie ma — kosztem są
dopiero odpisy amortyzacyjne.

## Zaokrąglenie do groszy

Wszystkie iloczyny i ilorazy — odliczenie VAT, podział 75%, proporcje limitu,
odpisy amortyzacyjne, podział kosztu organizacji — liczymy na liczbach
całkowitych (`src/domain/grosze.ts`), a zaokrąglamy raz, na końcu: końcówki
od pół grosza w górę.

Wcześniej liczyło się to na liczbach zmiennoprzecinkowych, w których kwota
kończąca się równo na połowie grosza leży jako …4999…: 16,025 zł odliczenia
zamieniało się w 16,02. Przy odliczeniu 50% zdarzało się to mniej więcej na
co trzydziestej fakturze, a błąd szedł dalej — do VAT nieodliczonego i podstawy
kosztu.

Dwie rzeczy liczymy celowo w jednym rachunku, zamiast mnożyć przez gotowy
ułamek. **Odliczenie organizacji** idzie z procentów (podatek × prewspółczynnik
× proporcja × ½), bo sam wskaźnik 0,73 × 0,88 × 0,5 jest w pamięci
niedokładny. **Proporcja limitu** idzie jako kwota × limit ÷ wartość pojazdu,
bo 150 000 / 187 501 nie ma skończonego rozwinięcia. Testy porównują wyniki
ze wzorcem na dwóch milionach kwot VAT i stu tysiącach losowych proporcji.

## Uruchomienie

```bash
npm install
npm run dev      # serwer deweloperski
npm run build    # build produkcyjny do dist/
npm test         # testy logiki podatkowej
```

## Wdrożenie

Kalkulator działa pod https://samochod.apkownia.cloud — na VPS Hostingera
Caddy (`/opt/caddy/Caddyfile`) podaje pliki z `/srv/apps/kalkulator-samochod`.

Każdy push do `main`, po zielonych testach, wysyła `dist/` przez rsync jako
`deploy` — tak jak Kalkulator walut. Potrzebny sekret repozytorium `DEPLOY_KEY`
(ten sam klucz co w Kalkulatorze walut, base64); bez niego krok się pomija.

Kopia Caddyfile sprzed dodania strony: `/opt/caddy/Caddyfile.przed-samochodem`.

## Struktura

```
src/domain/     reguły podatkowe, niezależne od interfejsu
  grosze.ts     dokładne mnożenie i dzielenie z zaokrągleniem do groszy
  vat.ts        wskaźnik odliczenia i podział podatku naliczonego
  cost.ts       koszt uzyskania przychodu dla każdej kategorii wydatku
  limits.ts     limity wartości pojazdu
  calculate.ts  złożenie wyniku wraz z opisem księgowania
src/components/ interfejs
```

Logika podatkowa nie zależy od Reacta i jest pokryta testami w
`src/domain/__tests__/calculate.test.ts`.

## Zastrzeżenie

Wynik jest wyliczeniem pomocniczym, nie poradą podatkową. Przy nietypowych umowach oraz przy
stosowaniu przepisów przejściowych do limitów należy sprawdzić stan prawny na dzień
poniesienia wydatku.
