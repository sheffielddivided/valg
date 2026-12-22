// Regimeperiodene på Mauritius 1886–2025. Inndelingen er studiens egen: kolonistyre, perioder uten like vilkår og perioder der partiene konkurrerte om makten.
export const PERIODER = [
  { id: "koloni", fra: "1886-01-01", til: "1948-08-01", type: "militær", navn: "Kronkoloni med valg for de få", ledere: "Britiske guvernører",
    tekst: [
      "Fra 1886 ble noen av medlemmene i kolonirådet valgt, men bare eiendomsbesittere kunne stemme, om lag én prosent av befolkningen. Guvernøren utnevnte resten og bestemte.",
      "De fleste innbyggerne stammet fra indiske kontraktarbeidere på sukkerplantasjene eller fra slaver. De var i praksis uten stemmerett.",
    ] },
  { id: "utvidet", fra: "1948-08-01", til: "1959-03-09", type: "begrenset", navn: "Stemmerett for alle som kunne skrive", ledere: "Britiske guvernører og et råd med flertall av valgte",
    tekst: [
      "Fra 1948 kunne alle voksne som skrev navnet sitt på et av øyas språk, stemme. Det gjaldt også kvinner. 19 medlemmer ble valgt, og guvernøren utnevnte 12. Emilienne Rochecouste ble den første kvinnen i rådet.",
      "Arbeiderpartiet vant 13 av 19 seter i 1953. Guvernøren utnevnte konservative til de tolv andre plassene, og partiet fikk ikke flertall.",
    ] },
  { id: "veien", fra: "1959-03-09", til: "1968-03-12", type: "demokrati", navn: "Veien til selvstendighet", ledere: "Seewoosagur Ramgoolam (Arbeiderpartiet)",
    tekst: [
      "Valget 9. mars 1959 var det første med allmenn stemmerett. Det ble holdt i 40 enmannskretser. Muslimer og andre mindretall fryktet å bli uten plass i forsamlingen, og partiet Comité d'Action Musulman krevde garantier. Svaret ble «best loser»-setene og kretsene med tre seter, som ble brukt fra 1967.",
      "Valget 7. august 1967 handlet om selvstendighet. Independence Party var for og fikk 55 prosent av stemmene og 43 av 70 seter. Parti Mauricien var mot og fikk 44 prosent. Sammenstøt i Port Louis i januar 1968 kostet minst 29 mennesker livet, og britiske soldater ble hentet inn. Landet ble selvstendig 12. mars.",
    ] },
  { id: "unntak", fra: "1968-03-12", til: "1976-12-20", type: "begrenset", navn: "Utsatt valg og unntakstilstand", ledere: "Seewoosagur Ramgoolam",
    tekst: [
      "Etter en generalstreik innførte regjeringen unntakstilstand i desember 1971. Lederne for det nye venstrepartiet Mouvement Militant Mauricien (MMM) ble fengslet og satt til slutten av 1972. Valget som skulle vært holdt i 1972, ble utsatt til 1976 med en grunnlovsendring. Dermed gikk det ni år mellom valgene.",
      "I mai 1975 demonstrerte tusener av skoleelever og studenter.",
    ] },
  { id: "tre-partier", fra: "1976-12-20", til: "1992-03-12", type: "demokrati", navn: "Konkurranse og det første maktskiftet", ledere: "Ramgoolam, fra 1982 Anerood Jugnauth",
    tekst: [
      "MMM ble størst i 1976 med 34 av 70 seter, men Arbeiderpartiet og PMSD dannet regjering sammen. I 1982 vant MMM og Parti Socialiste Mauricien alle de 60 setene på hovedøya, og makten skiftet for første gang. Anerood Jugnauth ble statsminister.",
      "Alliansen sprakk etter få måneder. Jugnauth stiftet Militant Socialist Movement (MSM) og vant valgene i 1983 og 1987 sammen med de tidligere motstanderne i Arbeiderpartiet og PMSD. I 1987 fikk alliansen bare 1,7 prosentpoeng flere stemmer enn MMM, men 20 flere seter.",
    ] },
  { id: "republikk", fra: "1992-03-12", til: "2019-11-07", type: "demokrati", navn: "Republikken og de skiftende alliansene", ledere: "Anerood Jugnauth, Navin Ramgoolam, Paul Bérenger og Pravind Jugnauth",
    tekst: [
      "Mauritius ble republikk 12. mars 1992. Presidenten velges av nasjonalforsamlingen og har liten makt. Statsministeren styrer. Arbeiderpartiet, MSM og MMM har siden inngått nesten alle mulige allianser med hverandre, og valgene i 1995, 2000, 2005 og 2014 endte med maktskifte.",
      "I februar 1999 brøt det ut opptøyer etter at sangeren Kaya døde i politiets varetekt. I 2003 overtok Paul Bérenger etter Anerood Jugnauth slik de to hadde avtalt før valget i 2000. Bérenger er den eneste statsministeren som ikke har hatt indisk bakgrunn. I 2017 overlot Anerood Jugnauth stillingen til sønnen Pravind uten valg.",
    ] },
  { id: "tilbakegang", fra: "2019-11-07", til: "2024-11-10", type: "demokrati", navn: "Tilbakegang under Pravind Jugnauth", ledere: "Pravind Jugnauth (MSM)",
    tekst: [
      "I 2019 fikk Jugnauths allianse 38 prosent av stemmene og 42 av 70 seter, fordi motstanderne stilte i to blokker. V-Dems indeks falt fra 0,69 i 2019 til 0,47 i 2023.",
      "Like før valget i 2024 ble opptak av avlyttede telefonsamtaler lagt ut på nettet. Regjeringen stengte sosiale medier, men måtte oppheve stengningen etter en dag.",
    ] },
  { id: "skiftet-2024", fra: "2024-11-10", til: "2026-01-01", type: "demokrati", navn: "Maktskiftet i 2024", ledere: "Navin Ramgoolam (Arbeiderpartiet)",
    tekst: [
      "Alliance du Changement, med Arbeiderpartiet og MMM, vant alle de 60 setene på hovedøya med 61 prosent av stemmene. Det var tredje gang en allianse vant alt, etter 1982 og 1995. Regjeringen har lovet en valgreform med innslag av forholdstall. V-Dems indeks var tilbake på 0,74 i 2025.",
    ] },
];

/** Vendepunktene som er merket i tidslinjen. */
export const VENDEPUNKT = [
  { dato: "1968-03-12", hva: "Selvstendighet" },
  { dato: "1982-06-11", hva: "Første maktskifte" },
  { dato: "1992-03-12", hva: "Republikk" },
  { dato: "2024-11-10", hva: "Maktskifte" },
];
