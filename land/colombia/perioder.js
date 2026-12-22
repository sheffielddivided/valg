// Regimeperiodene i Colombia 1886–2025. Inndelingen er studiens egen, laget etter hvordan makten ble vunnet og om alle fikk stille.
import { varighet } from "../../assets/js/regimehistorie.js";

export const PERIODER = [
  { id: "regenerasjonen", fra: "1886-08-05", til: "1910-08-07", type: "begrenset", navn: "Regenerasjonen og borgerkrigen", ledere: "Blant andre Rafael Núñez, José Manuel Marroquín og Rafael Reyes",
    tekst: [
      "Grunnloven av 1886 samlet makten hos presidenten i Bogotá og ga kirken en sterk stilling. Presidenten ble valgt indirekte, og de liberale var så godt som uten plass i Kongressen. De gjorde opprør i 1899, og «tusendagerskrigen» varte til 1902.",
      "Midt i krigen, i 1900, avsatte konservative sin egen president, og visepresident Marroquín tok over. Panama løsrev seg i 1903 med støtte fra USA. General Rafael Reyes stengte Kongressen da den ikke ville samarbeide, og styrte til 1909.",
    ] },
  { id: "konservative", fra: "1910-08-07", til: "1930-08-07", type: "begrenset", navn: "Det konservative hegemoniet", ledere: "Blant andre Concha, Suárez, Ospina og Abadía",
    tekst: [
      "En grunnlovsreform i 1910 innførte direkte presidentvalg, holdt første gang i 1914, og krevde valgmåter som ga også mindretallspartiene plasser i folkevalgte organer. Bare menn som kunne lese og skrive, eller som hadde en viss eiendom eller inntekt, kunne stemme på president.",
      "De konservative kontrollerte valgapparatet, og fram til 1926 var det i praksis erkebiskopen av Bogotá, Bernardo Herrera Restrepo, som pekte ut partiets presidentkandidat. De liberale hevdet at valget i 1922 ble avgjort med svindel. I 1926 stilte de ikke. Etterfølgeren klarte ikke å samle partiet. I 1930 delte de konservative seg i to, og den liberale Enrique Olaya Herrera vant med 44,9 prosent.",
    ] },
  { id: "liberale", fra: "1930-08-07", til: "1946-08-07", type: "demokrati", navn: "Den liberale republikken", ledere: "Olaya Herrera, López Pumarejo, Santos og Lleras Camargo",
    tekst: [
      "Makten skiftet fredelig i 1930, og reformen i 1936 ga alle menn over 21 år stemmerett. Konkurransen var likevel ofte ensidig. De konservative mente at de ikke fikk trygge vilkår, og boikottet presidentvalgene i 1934 og 1938.",
      "I 1946 var det de liberale som stilte med to kandidater. Den konservative Mariano Ospina Pérez vant med 41,4 prosent, og makten skiftet igjen. V-Dems indeks er lav i hele perioden, om lag 0,25, blant annet fordi kvinner ikke hadde stemmerett.",
    ] },
  { id: "la-violencia", fra: "1946-08-07", til: "1953-06-13", type: "begrenset", navn: "La Violencia og stengt kongress", ledere: "Mariano Ospina Pérez, Laureano Gómez og Roberto Urdaneta",
    tekst: [
      "Volden mellom liberale og konservative tiltok etter regjeringsskiftet. Drapet på den liberale lederen Jorge Eliécer Gaitán 9. april 1948 utløste store opptøyer i Bogotá, El Bogotazo. Minst 200 000 mennesker regnes å ha mistet livet i La Violencia, som varte til ut på 1960-tallet.",
      "Da det liberale flertallet i Kongressen ville stille Ospina for riksrett i november 1949, stengte presidenten Kongressen og innførte unntakstilstand. De liberale trakk seg fra presidentvalget samme måned, og Laureano Gómez var eneste kandidat. De boikottet også kongressvalget i september 1951. Den nye Kongressen var nesten helt konservativ og vedtok å innkalle en grunnlovgivende forsamling.",
    ] },
  { id: "rojas", fra: "1953-06-13", til: "1958-08-07", type: "militær", navn: "Militærstyret", ledere: "General Gustavo Rojas Pinilla, deretter en junta på fem",
    tekst: [
      "General Rojas Pinilla avsatte Gómez 13. juni 1953 uten kamp og med støtte fra mange liberale og konservative, som håpet på slutt på volden. Mange geriljaer la ned våpnene etter et amnesti. Kvinnene fikk stemmerett i 1954, men det ble ikke holdt valg de kunne bruke den i.",
      "Rojas stengte aviser og ville sitte til 1962. De to partiene gikk sammen mot generalen, og etter streiker og demonstrasjoner overlot Rojas makten til en junta 10. mai 1957. Juntaen lot velgerne ta stilling til partienes avtale 1. desember 1957. 4,17 millioner stemte ja og 0,2 millioner nei. Det var første gang kvinner stemte.",
    ] },
  { id: "frente-nacional", fra: "1958-08-07", til: "1974-08-07", type: "begrenset", navn: "Den nasjonale fronten", ledere: "Lleras Camargo, Guillermo León Valencia, Lleras Restrepo og Misael Pastrana",
    tekst: [
      "De liberale og de konservative avtalte å bytte på presidentvervet hvert fjerde år og dele setene i Kongressen likt, uansett valgresultat. Andre partier kunne ikke stille under eget navn. Avtalen dempet volden mellom de to partiene, men stengte alle andre ute.",
      "Rojas Pinilla brukte fløyene i partiene til å stille med bevegelsen ANAPO. I 1962 ble Rojas' stemmer kjent ugyldige. I 1970 tapte Rojas med 1,6 prosentpoeng, og mange mente at valget ble stjålet. Geriljaen M-19 tok navn etter valgdagen, 19. april. FARC og ELN ble dannet midt på 1960-tallet.",
    ] },
  { id: "etter-fronten", fra: "1974-08-07", til: "1991-07-04", type: "demokrati", navn: "Åpne valg under unntakstilstand", ledere: "López Michelsen, Turbay, Betancur, Barco og Gaviria",
    tekst: [
      "Fra 1974 konkurrerte partiene igjen om presidentvervet. Landet ble styrt under unntakstilstand det meste av tiden, og krigen mellom staten, geriljaene, paramilitære grupper og narkotikakartellene ble stadig verre.",
      "Venstrepartiet Unión Patriótica ble stiftet i 1985 etter fredssamtaler med FARC. Overgangsdomstolen JEP har kommet til at om lag 5700 mennesker ble drept eller forsvant i angrepene på partiet, de fleste av dem medlemmer. Fire presidentkandidater ble drept mellom 1987 og 1990: Jaime Pardo Leal, Luis Carlos Galán, Bernardo Jaramillo og Carlos Pizarro. Perioden regnes her som konkurranse fordi alle kunne stille, men mange risikerte livet ved å gjøre det.",
    ] },
  { id: "grunnloven-1991", fra: "1991-07-04", til: "2026-01-01", type: "demokrati", navn: "Grunnloven av 1991", ledere: "Fra Gaviria til Petro",
    tekst: [
      "Etter press fra studenter vedtok velgerne i 1990 at det skulle lages en ny grunnlov. Den demobiliserte geriljaen M-19 fikk en stor plass i forsamlingen. Grunnloven innførte to runder ved presidentvalg, egne seter for urfolk og afrocolombianere, en forfatningsdomstol og flere rettigheter.",
      "Volden fortsatte. Paramilitære grupper påvirket valgene i mange områder rundt 2002, og flere titalls kongressmedlemmer ble siden dømt for samarbeid med dem. Fredsavtalen med FARC i 2016 ga geriljaen ti faste seter i Kongressen i to perioder, og 16 ekstra seter til konfliktområdene i 2022 og 2026. I 2022 vant Gustavo Petro som den første presidenten fra venstresiden.",
    ] },
];

/** Kuppene i det 20. århundret: dato, hvem som ble avsatt, og neste valg til president. */
export const KUPP = [
  { dato: "1953-06-13", avsatt: "Laureano Gómez (konservativ)", leder: "Rojas Pinilla", kongress: "Konservativ kongress fra 1951 falt bort. Grunnlovsforsamlingen godkjente Rojas", partier: "Ikke forbudt", valg: "1958-05-04" },
  { dato: "1957-05-10", avsatt: "Gustavo Rojas Pinilla (general)", leder: "Junta på fem offiserer", kongress: "Ny kongress valgt i mars 1958", partier: "De to store i forhandlinger med juntaen", valg: "1958-05-04" },
];

/** År med militærstyre 1953–1958. */
export const militaeraar = () => PERIODER.filter((p) => p.type === "militær").reduce((a, p) => a + varighet(p), 0);

/** Vilkårene for presidentvalgene: [type, tekst]. */
export const VILKAAR = {
  1914: ["begrenset", "Det første direkte presidentvalget. En del av de liberale, ledet av Rafael Uribe Uribe, støttet den konservative Concha mot Nicolás Esguerra fra Unión Republicana."],
  1918: ["begrenset", "Suárez hadde kirkens støtte. Dikteren Guillermo Valencia, også konservativ, hadde støtte fra Unión Republicana og kjente liberale. En mindre gruppe liberale stilte med José María Lombana."],
  1922: ["begrenset", "Ospina slo den liberale generalen Benjamín Herrera. De liberale mente at resultatet var forfalsket."],
  1926: ["begrenset", "De liberale stilte ikke, og Abadía var i praksis eneste kandidat."],
  1930: ["demokrati", "To konservative kandidater delte stemmene, og den liberale Olaya Herrera vant. Det var det første partiskiftet på nesten et halvt århundre."],
  1934: ["begrenset", "De konservative boikottet valget. Den eneste motkandidaten var kommunisten Eutiquio Timoté."],
  1938: ["begrenset", "De konservative boikottet igjen, og Santos var eneste kandidat. Tre av ti i manntallet stemte."],
  1942: ["demokrati", "De konservative stilte ikke selv, men støttet den liberale utbryteren Carlos Arango Vélez mot López."],
  1946: ["demokrati", "De liberale var delt mellom Turbay og Gaitán, og den konservative Ospina Pérez vant med 41,4 prosent."],
  1949: ["begrenset", "Holdt under unntakstilstand etter at Kongressen var stengt. De liberale trakk seg, og Gómez var eneste kandidat."],
  1958: ["begrenset", "Etter avtalen om å dele makten støttet begge partiene Lleras Camargo. Jorge Leyva stilte mot avtalen. Første presidentvalg der kvinner stemte."],
  1962: ["begrenset", "Det var de konservatives tur, og bare konservative kandidater var gyldige. Stemmene til Alfonso López Michelsen og Rojas Pinilla ble annullert. Hver fjerde stemme ble regnet som ugyldig."],
  1966: ["begrenset", "Det var de liberales tur. José Jaramillo Giraldo stilte med støtte fra Rojas Pinillas ANAPO."],
  1970: ["begrenset", "Fire konservative kandidater. Rojas ledet i de første meldingene på valgkvelden, men Pastrana ble erklært vinner med 63 000 stemmers margin. Resultatet er fortsatt omstridt."],
  1974: ["demokrati", "Det første åpne valget etter fronten. Tre barn av tidligere presidenter stilte: López, Gómez og Rojas."],
  1978: ["demokrati", "Turbay slo Betancur med 2,9 prosentpoeng. Fire av ti stemte."],
  1982: ["demokrati", "De liberale var delt mellom López og Galán, og Betancur vant etter to tidligere nederlag."],
  1986: ["demokrati", "Barco vant med det høyeste stemmetallet til da. Jaime Pardo Leal fra Unión Patriótica ble nummer tre og ble drept året etter."],
  1990: ["demokrati", "Valgkampen var den blodigste i landets historie. Galán, Jaramillo og Pizarro ble drept. Gaviria tok over Galáns kampanje og vant."],
  1994: ["demokrati", "Første valg med to runder. Samper vant den andre med 2,1 prosentpoeng, men ble anklaget for å ha tatt imot penger fra Cali-kartellet. Bare hver tredje stemte i første runde."],
  1998: ["demokrati", "Serpa ledet knapt i første runde, Pastrana vant den andre."],
  2002: ["demokrati", "Uribe stilte som uavhengig med løfte om hard linje mot geriljaen, og vant i første runde."],
  2006: ["demokrati", "Grunnloven var endret så presidenten kunne gjenvelges. Uribe fikk 63,6 prosent."],
  2010: ["demokrati", "Forfatningsdomstolen stanset Uribes tredje kandidatur. Santos, som hadde vært forsvarsminister, vant andre runde klart."],
  2014: ["demokrati", "Valget handlet om fredssamtalene med FARC. Zuluaga ledet etter første runde, Santos vant den andre."],
  2018: ["demokrati", "Det første presidentvalget etter fredsavtalen. For første gang kom en kandidat fra venstresiden til andre runde."],
  2022: ["demokrati", "Petro slo forretningsmannen Rodolfo Hernández med 3,1 prosentpoeng. De gamle partiene hadde ingen kandidat i andre runde."],
  2026: ["demokrati", "Presidenten kan ikke gjenvelges. Høyrekandidaten Abelardo de la Espriella slo Iván Cepeda fra Pacto Histórico med ett prosentpoeng i andre runde."],
};
