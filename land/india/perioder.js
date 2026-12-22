// Regimeperiodene i India 1858–2025. Inndelingen er studiens egen: kolonistyre, delvis valgt styre eller unntakstilstand, og perioder der partiene konkurrerte om makten.
export const PERIODER = [
  { id: "raj", fra: "1858-08-02", til: "1919-12-23", type: "militær", navn: "Kolonien under den britiske kronen", ledere: "Britiske visekonger",
    tekst: [
      "Etter opprøret i 1857 tok den britiske kronen over styret fra Det ostindiske kompani. Deler av området ble styrt direkte. Resten var flere hundre fyrstestater med egne herskere under britisk overhøyhet.",
      "Indian National Congress ble stiftet i 1885. Reformene i 1909 lot noen få indere velge medlemmer til rådgivende forsamlinger, og ga muslimene egne kretser.",
    ] },
  { id: "raad", fra: "1919-12-23", til: "1947-08-15", type: "begrenset", navn: "Valg med begrenset stemmerett", ledere: "Britiske visekonger, og folkevalgte regjeringer i provinsene fra 1937",
    tekst: [
      "Loven av 1919 ga India et parlament med to kamre og delte styret i provinsene mellom guvernøren og folkevalgte. Bare de som eide eller tjente nok, kunne stemme. Kongresspartiet boikottet det første valget i 1920.",
      "Loven av 1935 økte antallet velgere fra rundt 5 til 35 millioner. Kongresspartiet dannet regjering i flere provinser etter valgene i 1937. I 1945–46 vant Kongresspartiet de fleste allmenne setene og Den muslimske liga de muslimske. Det styrket kravet om en egen muslimsk stat.",
    ] },
  { id: "grunnlov", fra: "1947-08-15", til: "1951-10-25", type: "begrenset", navn: "Den grunnlovgivende forsamlingen", ledere: "Jawaharlal Nehru",
    tekst: [
      "India ble selvstendig 15. august 1947, samtidig som Pakistan ble skilt ut. Den grunnlovgivende forsamlingen fungerte som parlament. Medlemmene var valgt indirekte av provinsforsamlingene eller utpekt av fyrstestatene.",
      "Grunnloven trådte i kraft 26. januar 1950 og ga alle voksne stemmerett. En egen valgkommisjon skulle holde valgene. Medlemmene av Lok Sabha skulle velges ved flertallsvalg.",
    ] },
  { id: "nehru", fra: "1951-10-25", til: "1964-05-27", type: "demokrati", navn: "Kongresspartiets store flertall", ledere: "Jawaharlal Nehru (INC)",
    tekst: [
      "Det første valget varte fra oktober 1951 til februar 1952, med 173 millioner registrerte velgere. Kongresspartiet fikk 45 prosent av stemmene og tre av fire seter. Opposisjonen var delt mellom sosialister, kommunister, Jana Sangh og mange lokale partier.",
      "Mønsteret var det samme i 1957 og 1962. Ingen andre partier fikk mer enn 11 prosent. Nehru døde i embetet 27. mai 1964.",
    ] },
  { id: "splittelse", fra: "1964-05-27", til: "1975-06-25", type: "demokrati", navn: "Splittelse og Indira Gandhis seier", ledere: "Lal Bahadur Shastri og Indira Gandhi (INC)",
    tekst: [
      "I 1967 falt Kongresspartiet til 41 prosent og 283 av 520 seter. I 1969 ble partiet splittet. Indira Gandhi ledet den største fløyen og vant 352 av 518 seter i 1971, etter en valgkamp mot fattigdom.",
      "12. juni 1975 kjente en domstol i Allahabad Indira Gandhi skyldig i å ha brukt statsapparatet i sin egen valgkamp. Opposisjonen krevde at statsministeren gikk av.",
    ] },
  { id: "unntak", fra: "1975-06-25", til: "1977-03-21", type: "begrenset", navn: "Unntakstilstanden", ledere: "Indira Gandhi (INC)",
    tekst: [
      "Regjeringen erklærte unntakstilstand natt til 26. juni 1975. Lederne for opposisjonen ble fengslet, pressen sensurert og valget utsatt. Over 100 000 mennesker ble holdt fengslet, og millioner ble sterilisert, mange under tvang.",
      "I januar 1977 skrev Indira Gandhi likevel ut valg. Fire partier stilte sammen som Janata og vant 295 av 542 seter. Statsministeren mistet sitt eget sete.",
    ] },
  { id: "janata", fra: "1977-03-21", til: "1989-12-02", type: "demokrati", navn: "Første maktskifte og Kongresspartiets retur", ledere: "Morarji Desai og Charan Singh (Janata), Indira Gandhi og Rajiv Gandhi (INC)",
    tekst: [
      "Morarji Desai ble den første statsministeren fra et annet parti enn Kongresspartiet. Janata reverserte mye av lovgivningen fra unntakstilstanden, men ble splittet i 1979. Året etter vant Indira Gandhi 353 seter.",
      "31. oktober 1984 ble Indira Gandhi drept. Rajiv Gandhi tok over og vant 49 prosent av stemmene to måneder senere, det høyeste noe parti har fått. Med Assam og Punjab, som stemte i 1985, ble det 48 prosent og 414 av 541 seter. BJP, som gjenoppsto fra Jana Sangh i 1980, fikk to.",
    ] },
  { id: "koalisjoner", fra: "1989-12-02", til: "2014-05-26", type: "demokrati", navn: "Tiden med koalisjoner", ledere: "Sju statsministre, blant dem P.V. Narasimha Rao og Manmohan Singh (INC) og Atal Bihari Vajpayee (BJP)",
    tekst: [
      "I sju valg på rad fikk ingen partier flertall. Regionale partier og partier for lavere kaster vokste, og regjeringene ble avhengige av dem. Mellom 1996 og 1999 ble det holdt tre valg. Vajpayees regjering falt med én stemme i april 1999.",
      "BJP samlet partnerne sine i alliansen NDA og styrte til 2004. Kongresspartiet svarte med UPA og styrte i ti år. Grensene for kretsene ble tegnet på nytt i 2008. Antall seter per delstat bygger fortsatt på folketellingen i 1971.",
    ] },
  { id: "modi", fra: "2014-05-26", til: "2026-01-01", type: "demokrati", navn: "BJP som største parti", ledere: "Narendra Modi (BJP)",
    tekst: [
      "I 2014 fikk BJP 282 seter med 31 prosent av stemmene. Aldri har et parti fått flertall med så liten oppslutning. I 2019 økte det til 303 seter. V-Dem har siden 2017 regnet India som et valgautokrati, blant annet på grunn av press mot medier og organisasjoner. Vurderingen er omstridt.",
      "I 2024 hadde de fleste av motstanderne samlet seg i alliansen INDIA. BJP falt til 240 seter og måtte for første gang under Modi støtte seg på partnerne, særlig TDP og JD(U). Valget viste at makten fortsatt kan flyttes ved stemmeurnene.",
    ] },
];

/** Hendelser som er merket med stiplede linjer i tidslinjen. */
export const VENDEPUNKT = [
  { dato: "1947-08-15", hva: "India blir selvstendig" },
  { dato: "1975-06-25", hva: "Unntakstilstanden" },
  { dato: "1977-03-20", hva: "Kongresspartiet taper for første gang" },
  { dato: "1989-11-26", hva: "Ingen partier får flertall" },
  { dato: "2014-05-16", hva: "BJP får flertall alene" },
];
