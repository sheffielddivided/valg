// Regimeperiodene i Chile 1833–2025. Inndelingen er studiens egen, laget etter hvordan makten ble vunnet og om alle fikk stille.
import { varighet } from "../../assets/js/regimehistorie.js";

export const PERIODER = [
  { id: "presidentstyret", fra: "1833-05-25", til: "1891-08-29", type: "begrenset", navn: "Presidentenes republikk", ledere: "Blant andre Montt, Santa María og Balmaceda",
    tekst: [
      "Grunnloven av 1833 ga presidenten stor makt over provinsene og dermed over valgene. Stemmeretten var knyttet til eiendom eller inntekt, senere til å kunne lese og skrive. Den sittende presidenten kunne i praksis peke ut etterfølgeren.",
      "I 1891 brøt det ut borgerkrig mellom president José Manuel Balmaceda og flertallet i Kongressen, som fikk marinen med seg. Kongressens styrker vant i august.",
    ] },
  { id: "parlamentstiden", fra: "1891-08-29", til: "1924-09-11", type: "begrenset", navn: "Parlamentstiden", ledere: "Blant andre Germán Riesco, Pedro Montt og Arturo Alessandri",
    tekst: [
      "Etter borgerkrigen lå makten i Kongressen, og regjeringene skiftet ofte. Det ble holdt valg etter tur, men stemmer ble kjøpt, og godseierne styrte stemmene på landsbygda. Kvinner og analfabeter var uten stemmerett.",
      "Arturo Alessandri vant så vidt valget i 1920 med støtte fra middelklassen og arbeiderne i nord. Kongressen stanset reformene Alessandri hadde lovet.",
    ] },
  { id: "juntaene", fra: "1924-09-11", til: "1925-12-23", type: "militær", navn: "To kupp på fem måneder", ledere: "General Altamiranos junta, januarjuntaen og Alessandri",
    tekst: [
      "I september 1924 møtte unge offiserer opp i Senatet og slo sablene i gulvet i protest mot at politikerne ville gi seg selv lønn. Få dager etter satt en junta under general Luis Altamirano med makten. Alessandri dro i eksil, og Kongressen ble oppløst.",
      "23. januar 1925 ble juntaen selv avsatt av offiserer rundt Carlos Ibáñez og Marmaduke Grove. De hentet Alessandri tilbake. En ny grunnlov ble godkjent samme år, med direkte valg av president og en sterkere stilling for presidenten overfor Kongressen.",
    ] },
  { id: "figueroa", fra: "1925-12-23", til: "1927-05-10", type: "begrenset", navn: "Figueroa", ledere: "Emiliano Figueroa",
    tekst: [
      "De store partiene samlet seg om Emiliano Figueroa, som fikk 71 prosent av stemmene. Krigsminister Ibáñez hadde den virkelige makten, og Figueroa gikk av i mai 1927 etter press.",
    ] },
  { id: "ibanez", fra: "1927-05-10", til: "1931-07-26", type: "militær", navn: "Ibáñez' diktatur", ledere: "Oberst, senere general Carlos Ibáñez del Campo",
    tekst: [
      "Ibáñez lot seg velge til president 22. mai 1927 med 98 prosent av stemmene. De tradisjonelle partiene stilte ikke, og den eneste motkandidaten var kommunisten Elías Lafertte. Opponenter ble fengslet eller sendt i eksil.",
      "Verdenskrisen rammet Chile hardt. Etter protester med om lag 20 døde i juli 1931 forlot Ibáñez landet.",
    ] },
  { id: "montero", fra: "1931-07-26", til: "1932-06-04", type: "begrenset", navn: "Montero", ledere: "Juan Esteban Montero",
    tekst: [
      "Montero vant et åpent valg i oktober 1931 med 64 prosent, men satt i bare et halvt år. Regjeringen fikk verken kontroll over krisen eller over offiserene.",
    ] },
  { id: "sosialistrepublikken", fra: "1932-06-04", til: "1932-12-24", type: "militær", navn: "Sosialistrepublikken", ledere: "Marmaduke Grove, Carlos Dávila og general Bartolomé Blanche",
    tekst: [
      "Offiserer under Grove avsatte Montero 4. juni 1932 og utropte en sosialistisk republikk. Kongressen ble oppløst. Etter tolv dager ble Grove kastet av Dávila, som selv måtte gå i september.",
      "General Blanche overlot til slutt makten til høyesterettspresident Abraham Oyanedel, som utlyste valg til 30. oktober 1932. Alessandri vant med 55 prosent.",
    ] },
  { id: "faa-velgere", fra: "1932-12-24", til: "1958-08-06", type: "demokrati", navn: "Åpen konkurranse, få velgere", ledere: "Alessandri, Aguirre Cerda, Ríos, González Videla og Ibáñez",
    tekst: [
      "Fra 1932 skiftet makten bare etter valg. Folkefronten av radikale, sosialister og kommunister vant i 1938 med 50,5 prosent. Kvinnene fikk stemme på president første gang i 1952.",
      "Konkurransen hadde klare grenser. Analfabeter manglet stemmerett, og på landsbygda kunne jordeierne fortsatt styre mange stemmer. I 1948 ble kommunistpartiet forbudt med en lov motstanderne kalte «den forbannede loven», og om lag 26 650 personer ble strøket fra manntallet. Loven ble opphevet 6. august 1958. V-Dems indeks ligger på 0,30 til 0,45 i perioden.",
    ] },
  { id: "tre-tredeler", fra: "1958-08-06", til: "1973-09-11", type: "demokrati", navn: "Tre like store blokker", ledere: "Jorge Alessandri, Eduardo Frei Montalva og Salvador Allende",
    tekst: [
      "Felles offentlig stemmeseddel fra 1958 gjorde det vanskeligere å kjøpe eller tvinge fram stemmer. Manntallet vokste raskt, og i 1970 fikk analfabeter og 18-åringer stemmerett. Velgerne var delt mellom høyre, kristeligdemokrater og venstre.",
      "Salvador Allende vant i 1970 med 36,6 prosent og ble valgt av Kongressen, slik grunnloven krevde når ingen hadde flertall. Folkefrontregjeringen Unidad Popular nasjonaliserte kobberet og fordelte jord. Landet ble dypt delt, økonomien gikk i stå, og USA arbeidet aktivt mot regjeringen.",
    ] },
  { id: "pinochet", fra: "1973-09-11", til: "1990-03-11", type: "militær", navn: "Militærdiktaturet", ledere: "General Augusto Pinochet",
    tekst: [
      "11. september 1973 bombet de væpnede styrkene presidentpalasset La Moneda. Allende tok sitt eget liv. Juntaen oppløste Kongressen to dager senere, forbød partiene i Unidad Popular og satte resten ut av virksomhet.",
      "De offisielle kommisjonene har anerkjent 3197 drepte eller forsvunne. Titusener ble fengslet og torturert, og mange flyktet. En ny grunnlov ble godkjent i 1980 i en folkeavstemning uten manntall og uten like vilkår.",
      "Grunnloven krevde en ny avstemning om åtte år til med Pinochet. 5. oktober 1988 stemte 56 prosent nei. Før makten ble overlatt, vedtok regimet valgordningen med to seter i hver krets, som favoriserte den nest største blokken.",
    ] },
  { id: "demokratiet", fra: "1990-03-11", til: "2026-01-01", type: "demokrati", navn: "Demokratiet siden 1990", ledere: "Fra Aylwin til Boric",
    tekst: [
      "Sentrum-venstre-alliansen Concertación hadde presidentmakten i de første 20 årene. Pinochet forble hærsjef til 1998 og ble så senator på livstid. Utpekte senatorer og valgordningen gjorde det vanskelig å endre grunnloven. De utpekte senatorene forsvant etter en grunnlovsreform i 2005, og tomannskretsene ble brukt siste gang i 2013.",
      "Etter de store protestene i 2019 fikk landet to forsøk på å skrive ny grunnlov. Velgerne forkastet det første utkastet i september 2022 med 62 prosent og det andre i desember 2023 med 56. Grunnloven fra 1980 gjelder fortsatt, med mange endringer. Makten har skiftet mellom venstre og høyre ved hvert presidentvalg siden 2009.",
    ] },
];

/** Kuppene i det 20. århundret: dato, hvem som ble avsatt, og neste valg til president. */
export const KUPP = [
  { dato: "1924-09-11", avsatt: "Arturo Alessandri (liberal)", leder: "Altamirano", kongress: "Oppløst", partier: "Ikke forbudt", valg: "1925-10-24" },
  { dato: "1925-01-23", avsatt: "Altamiranos junta", leder: "Bello Codesido, deretter Alessandri", kongress: "Fortsatt oppløst", partier: "Ikke forbudt", valg: "1925-10-24" },
  { dato: "1932-06-04", avsatt: "Juan Esteban Montero (radikal)", leder: "Grove, Dávila, Blanche", kongress: "Oppløst", partier: "Ikke forbudt", valg: "1932-10-30" },
  { dato: "1973-09-11", avsatt: "Salvador Allende (sosialist)", leder: "Pinochet", kongress: "Oppløst", partier: "Venstrepartiene forbudt, de andre satt ut av virksomhet", valg: "1989-12-14" },
];

/** År med militærstyre 1924–1990. */
export const militaeraar = () => PERIODER.filter((p) => p.type === "militær").reduce((a, p) => a + varighet(p), 0);

/** Vilkårene for presidentvalgene: [type, tekst]. */
export const VILKAAR = {
  1925: ["begrenset", "Det første direkte valget. De store partiene var enige om Figueroa på forhånd, mens Ibáñez satt som krigsminister. Legen José Santos Salas stilte for arbeiderne og fikk 28 prosent."],
  1927: ["begrenset", "Ibáñez hadde makten allerede. De tradisjonelle partiene stilte ikke, og Lafertte var den eneste motkandidaten."],
  1931: ["demokrati", "Åpent valg etter Ibáñez' fall. Montero slo Alessandri klart."],
  1932: ["demokrati", "Åpent valg etter fire måneder med skiftende juntaer. Lederen for juntaen i juni, Marmaduke Grove, ble nummer to."],
  1938: ["demokrati", "Folkefrontens kandidat vant med 50,5 mot 49,5 prosent."],
  1942: ["demokrati", "Valget ble framskyndet fordi Aguirre Cerda døde i vervet. Ríos samlet venstresiden og deler av sentrum mot Ibáñez."],
  1946: ["demokrati", "Ingen fikk flertall, og Kongressen valgte González Videla. Kommunistene støttet kandidaturet og fikk plass i regjeringen, men ble forbudt to år senere."],
  1952: ["begrenset", "Kvinnene stemte for første gang på president. Kommunistpartiet var forbudt og velgerne strøket fra manntallet. Ibáñez, som hadde vært diktator 1927–31, vant og ble valgt av Kongressen."],
  1958: ["demokrati", "Første presidentvalg med felles offentlig stemmeseddel, en måned etter at forbudet mot kommunistene falt. Kongressen valgte Alessandri, som hadde slått Allende med 2,7 prosentpoeng."],
  1964: ["demokrati", "Høyresiden støttet Frei for å stanse Allende. Frei fikk flertall alene."],
  1970: ["demokrati", "Allende ledet med 1,3 prosentpoeng. Kristeligdemokratene stemte for Allende i Kongressen etter å ha fått inn garantier i grunnloven."],
  1989: ["demokrati", "Det første valget siden 1970, holdt mens Pinochet ennå satt. Opposisjonen samlet seg om Aylwin."],
  1993: ["demokrati", "Eduardo Frei Ruiz-Tagle, sønn av presidenten fra 1964, fikk 58 prosent."],
  1999: ["demokrati", "Første gang med to runder. Lagos ledet med et halvt prosentpoeng og vant andre runde i januar 2000."],
  2005: ["demokrati", "Høyresiden stilte med to kandidater. Bachelet vant andre runde over Piñera og ble den første kvinnen i vervet."],
  2009: ["demokrati", "Piñera ble den første presidenten fra høyresiden siden diktaturet. Enríquez-Ominami brøt ut av Concertación og fikk 20 prosent."],
  2013: ["demokrati", "Første presidentvalg med frivillig stemmegivning og automatisk innføring i manntallet. Deltakelsen falt til under halvparten av de stemmeberettigede."],
  2017: ["demokrati", "Frente Amplios Beatriz Sánchez var nær å komme til andre runde. Piñera vant over Guillier."],
  2021: ["demokrati", "For første gang kom ingen av de to gamle blokkene til andre runde. Boric lå bak Kast etter første, men vant med 55,9 prosent."],
  2025: ["demokrati", "Det første presidentvalget siden 2009 med stemmeplikt. Kommunisten Jara ledet første runde, men kandidatene til høyre hadde til sammen flertall, og Kast vant den andre med 58,2 prosent."],
};
