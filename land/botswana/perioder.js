// Regimeperiodene i Botswana 1885–2025. Inndelingen er studiens egen: kolonistyre, delvis valgt styre og perioder der partiene konkurrerte om makten.
export const PERIODER = [
  { id: "protektorat", fra: "1885-03-31", til: "1961-06-20", type: "militær", navn: "Protektoratet Bechuanaland", ledere: "Britiske høykommissærer",
    tekst: [
      "Storbritannia erklærte protektorat over området 31. mars 1885. Høykommissæren i Sør-Afrika fikk ansvaret i 1891, og administrasjonen lå i Mafeking, som er en by utenfor protektoratets grenser. Tswana-høvdingene beholdt mye av styringen lokalt.",
      "Afrikanere og europeere hadde hver sin rådgivende forsamling uten lovgivende makt. Bare europeerne valgte sine medlemmer direkte. I 1948 giftet Seretse Khama, tronarving hos bangwatoene, seg med den britiske Ruth Williams. Britene nektet Khama å vende hjem. I 1956 fikk ekteparet komme tilbake, etter at Khama hadde gitt avkall på tronen.",
    ] },
  { id: "raad", fra: "1961-06-20", til: "1965-03-01", type: "begrenset", navn: "Det lovgivende rådet", ledere: "Resident commissioner og et delvis valgt råd",
    tekst: [
      "Et lovgivende råd åpnet i Lobatsi 20. juni 1961. Europeerne valgte ti medlemmer og asiatene ett. De ti afrikanske medlemmene ble pekt ut av det afrikanske rådet, selv om afrikanerne var det store flertallet av befolkningen.",
      "Partiene kom til i samme periode. Bechuanaland People's Party krevde rask selvstendighet. Khama stiftet Bechuanaland Democratic Party (BDP), som var mer forsiktig og sto sterkt på landsbygda.",
    ] },
  { id: "khama", fra: "1965-03-01", til: "1980-07-13", type: "demokrati", navn: "Selvstendighet under Seretse Khama", ledere: "Seretse Khama (BDP)",
    tekst: [
      "Valget 1. mars 1965 var det første med allmenn stemmerett. BDP fikk 80 prosent av stemmene og 28 av 31 seter. Landet ble selvstendig 30. september 1966, og Khama gikk fra statsminister til president.",
      "I 1969 ga høvdingen Bathoen II fra seg tronen for å lede opposisjonspartiet Botswana National Front (BNF). BDP vant likevel stort hver gang. I 1974 stemte bare 31 prosent av de registrerte, og fire BDP-kandidater hadde ingen motkandidat. Khama døde i embetet 13. juli 1980.",
    ] },
  { id: "masire", fra: "1980-07-13", til: "1998-04-01", type: "demokrati", navn: "Quett Masire og de første reformene", ledere: "Quett Masire (BDP)",
    tekst: [
      "Opposisjonen vokste i byene. BNF vant begge setene i Gaborone i 1984 og alle fire i 1994. Det året fikk partiet 37 prosent av stemmene i landet og 13 av 40 seter.",
      "Valgene ble lenge administrert av regjeringen. En folkeavstemning i 1987 opprettet en valgleder (Supervisor of Elections). En ny i 1997 ga landet en uavhengig valgkommisjon, senket stemmerettsalderen fra 21 til 18 år og lot velgere i utlandet stemme. Bare 17 prosent deltok. Samme år ble presidentens tid i embetet begrenset til ti år.",
    ] },
  { id: "mogae-khama", fra: "1998-04-01", til: "2018-04-01", type: "demokrati", navn: "Mogae og Ian Khama", ledere: "Festus Mogae (til 2008) og Ian Khama (BDP)",
    tekst: [
      "Etter ti år overlater presidenten embetet til visepresidenten, og den nye lederen går til valg som sittende president. Slik skiftet det i 2008 og 2018. BNF ble splittet i 1998, da Botswana Congress Party (BCP) ble dannet, og BDP tjente på det i de neste valgene.",
      "I 2010 ble BDP selv splittet, og i 2011 streiket de offentlig ansatte i flere uker. I 2014 stilte flere opposisjonspartier sammen som Umbrella for Democratic Change (UDC). BDP falt under halvparten av stemmene for første gang, men fikk 37 av 57 seter fordi BCP stilte for seg selv.",
    ] },
  { id: "masisi", fra: "2018-04-01", til: "2024-11-01", type: "demokrati", navn: "Bruddet mellom Masisi og Khama", ledere: "Mokgweetsi Masisi (BDP)",
    tekst: [
      "Ian Khama brøt med etterfølgeren og forlot BDP i mai 2019. Khama støttet det nye partiet Botswana Patriotic Front (BPF), som vant tre seter i familiens hjemområde rundt Serowe. BDP vant valget likevel, med 53 prosent.",
      "V-Dems indeks falt fra 0,67 i 2018 til 0,56 i 2023, det laveste siden 1960-årene. Den steg igjen etter maktskiftet.",
    ] },
  { id: "boko", fra: "2024-11-01", til: "2026-01-01", type: "demokrati", navn: "Det første maktskiftet", ledere: "Duma Boko (UDC)",
    tekst: [
      "Ved valget 30. oktober 2024 falt BDP fra 38 til 4 seter. UDC fikk 36 av 61. Masisi erkjente nederlaget om morgenen 1. november, før opptellingen var ferdig, og Duma Boko ble tatt i ed samme dag. Det var første gang makten skiftet parti siden selvstendigheten.",
    ] },
];

/** Vendepunktene som er merket i tidslinjen. */
export const VENDEPUNKT = [
  { dato: "1966-09-30", hva: "Selvstendighet" },
  { dato: "1997-10-04", hva: "Folkeavstemning om valgkommisjon og stemmerettsalder" },
  { dato: "2024-10-30", hva: "BDP taper for første gang" },
];

/** Valgene som har kretskart. Kartene for de andre inndelingene er ikke hentet ennå, se README. */
export const MED_KART = [1974, 1979, 1984, 1989];
