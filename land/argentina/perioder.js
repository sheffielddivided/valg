// Regimeperiodene i Argentina 1853–2025. Inndelingen er studiens egen, laget etter hvordan makten ble vunnet og om alle fikk stille.
// type: "militær" (makten tatt ved kupp, ingen nasjonalt valgt regjering), "begrenset" (valg, men med svindel, forbud eller ulike vilkår), "demokrati".
export const TYPER = {
  militær: { navn: "Militærstyre", farge: "#b3473a", mork: "#d9695a" },
  begrenset: { navn: "Valg uten like vilkår", farge: "#d6a24a", mork: "#c9963f" },
  demokrati: { navn: "Konkurranse om makten", farge: "#5a9a68", mork: "#6bb07a" },
};

export const PERIODER = [
  { id: "faamannsstyret", fra: "1853-05-01", til: "1912-02-10", type: "begrenset", navn: "Fåmannsstyret", ledere: "Blant andre Mitre, Sarmiento, Roca og Sáenz Peña",
    tekst: [
      "Grunnloven av 1853 innførte et føderalt styre med valgt president, men stemmene ble avgitt åpent. Kjøp av stemmer, trusler og fusk var vanlig, og mellom 1 og 2 prosent av befolkningen deltok i valgene fram til 1910. Partido Autonomista Nacional (PAN) satt sammenhengende med presidentmakten fra 1874 til 1916.",
      "De radikale (Unión Cívica Radical, UCR) svarte med opprør og valgboikott. President Roque Sáenz Peña fikk vedtatt en ny valglov i februar 1912, med hemmelig og obligatorisk stemmerett for menn og manntall etter vernepliktsrullene.",
    ] },
  { id: "mannsdemokratiet", fra: "1912-02-10", til: "1930-09-06", type: "demokrati", navn: "Demokrati for menn", ledere: "Yrigoyen (1916–22, 1928–30) og Alvear (1922–28)",
    tekst: [
      "I 1912 ble det første deputertvalget holdt etter den nye loven, og i 1916 vant Hipólito Yrigoyen (UCR) det første presidentvalget. Deltakelsen gikk opp fra 1–2 til nesten 9 prosent av befolkningen. I Deputertkammeret fikk den største listen i provinsen to tredeler av setene og den nest største resten.",
      "Mange sto utenfor. Kvinner hadde ikke stemmerett. I 1914 var 30 prosent av innbyggerne født i utlandet, og bare de få som var statsborgere, kunne stemme. Innbyggerne i nasjonalterritoriene, det meste av Patagonia og nordøst, fikk ikke stemme i nasjonale valg før i 1951.",
    ] },
  { id: "uriburu", fra: "1930-09-06", til: "1932-02-20", type: "militær", navn: "Uriburus diktatur", ledere: "General José Félix Uriburu",
    tekst: [
      "6. september 1930 rykket Uriburu inn i hovedstaden med en liten styrke og avsatte Yrigoyen. Kongressen ble oppløst. Uriburu ville erstatte valgloven med en korporativ ordning etter fascistisk mønster.",
      "Som en prøve ble det holdt guvernørvalg i Buenos Aires-provinsen i april 1931. De radikale vant, og valget ble annullert. Før presidentvalget i november 1931 ble radikale som hadde hatt verv under Yrigoyen, nektet å stille. UCR boikottet valget, og general Agustín P. Justo vant.",
    ] },
  { id: "infame", fra: "1932-02-20", til: "1943-06-04", type: "begrenset", navn: "Det skjendige tiåret", ledere: "Justo (1932–38), Ortiz (1938–42) og Castillo (1942–43)",
    tekst: [
      "Alliansen Concordancia styrte med valg, partier og kongress, men sikret seg flertall med svindel. Tilhengerne kalte det «patriotisk svindel»: det var rett å bryte loven for å holde de radikale borte. Identitetspapirer ble samlet inn og brukt til å stemme flere ganger, og velgere ble avvist.",
      "UCR boikottet valgene til 1935. I presidentvalget i 1937 fikk Roberto Ortiz 55,8 prosent mot Alvears 41,4. I hovedstaden, der det var vanskeligere å jukse, fikk Ortiz 27,8 prosent. I Buenos Aires-provinsen ble det meldt 76,2. Ortiz prøvde å stanse svindelen, men ble syk, og visepresident Ramón Castillo tok den opp igjen.",
    ] },
  { id: "junirevolusjonen", fra: "1943-06-04", til: "1946-06-04", type: "militær", navn: "Militærstyret 1943–46", ledere: "Generalene Rawson, Ramírez og Farrell",
    tekst: [
      "Offiserslosjen GOU sto bak kuppet 4. juni 1943, få måneder før et valg som Castillo hadde lagt opp til at en utpekt etterfølger skulle vinne. Kongressen ble oppløst, og partiene ble forbudt ved utgangen av året.",
      "Oberst Juan Perón ble arbeidsminister og bygde seg opp støtte i fagforeningene, senere også som krigsminister og visepresident. Rivaler i hæren fengslet Perón i oktober 1945, men en stor demonstrasjon 17. oktober tvang fram en løslatelse. Perón vant valget i februar 1946 med 53,7 prosent.",
    ] },
  { id: "peron", fra: "1946-06-04", til: "1955-09-23", type: "begrenset", navn: "Peróns første regjeringer", ledere: "Juan Domingo Perón",
    tekst: [
      "Perón ble valgt to ganger med klart flertall, og flere fikk stemme enn før. Kvinnene fikk stemmerett i 1947 og brukte den nasjonalt første gang i 1951. Samme år stemte også innbyggerne i territoriene. Deltakelsen var 88 prosent.",
      "Samtidig ble vilkårene ulike. Opposisjonen ble stengt ute fra kringkastingen, avisen La Prensa ble ekspropriert, og presidentkandidaten Ricardo Balbín (UCR) hadde sittet fengslet før valget i 1951. Høyesterett ble skiftet ut, og grunnloven av 1949 åpnet for ubegrenset gjenvalg. Enmannskretser med grenser til fordel for regjeringen ga UCR 14 av 149 valgte deputerte i 1951 med om lag en tredel av stemmene.",
      "16. juni 1955 bombet marine- og flyvåpenfly Plaza de Mayo i et kuppforsøk. Minst 150 mennesker, kanskje over 300, ble drept. I september lyktes et nytt opprør, og Perón gikk i eksil.",
    ] },
  { id: "libertadora", fra: "1955-09-23", til: "1958-05-01", type: "militær", navn: "Revolución Libertadora", ledere: "Generalene Lonardi og Aramburu",
    tekst: [
      "Kongressen ble stengt, dommere ble avsatt, og peronistpartiet ble oppløst. Dekret 4161 fra mars 1956 gjorde det straffbart å nevne Peróns navn, vise bilder eller synge peronistenes sanger, med fengsel fra 30 dager til 6 år.",
      "Da det ble valgt en grunnlovgivende forsamling i juli 1957, ba Perón velgerne om å stemme blankt. Det ble avgitt 2,1 millioner blanke stemmer, flere enn noe parti fikk. I presidentvalget i 1958 vant Arturo Frondizi (UCRI) etter en hemmelig avtale med Perón.",
    ] },
  { id: "forbudt", fra: "1958-05-01", til: "1962-03-29", type: "begrenset", navn: "Frondizi og det forbudte flertallet", ledere: "Arturo Frondizi",
    tekst: [
      "Peronistene kunne fortsatt ikke stille under eget navn. I 1960 var en firedel av stemmene blanke eller ugyldige. I mars 1962 lot Frondizi peronister stille gjennom andre partier, og de vant 10 av 14 guvernørvalg, også i Buenos Aires-provinsen.",
      "Etter press fra de væpnede styrkene satte Frondizi flere av provinsene under føderal administrasjon, men ble likevel avsatt og fengslet 29. mars.",
    ] },
  { id: "guido", fra: "1962-03-29", til: "1963-10-12", type: "militær", navn: "Guido under militær kontroll", ledere: "Senatspresident José María Guido",
    tekst: [
      "Guido var den eneste sivile som fikk presidentvervet etter et kupp. Militæret hadde vetorett i praksis. Guido annullerte valgene fra mars 1962, satte Kongressen ut av funksjon i mai og forbød peronistisk virksomhet. To fraksjoner i forsvaret, «de blå» og «de røde», kjempet mot hverandre med våpen.",
      "Valget i juli 1963 ble holdt med Frondizi i fangenskap, Perón i eksil og peronistenes lister forbudt. 1,9 millioner stemte blankt, en femdel av alle. Arturo Illia (UCR) ble president med 31,9 prosent av de gyldige stemmene.",
    ] },
  { id: "illia", fra: "1963-10-12", til: "1966-06-28", type: "begrenset", navn: "Illia", ledere: "Arturo Illia",
    tekst: [
      "Forholdsvalg med d'Hondts metode ble brukt første gang i 1963. Illia lot peronistene stille i kongressvalget i 1965 gjennom Unión Popular, som ble størst. Perón ble hindret i å vende tilbake i desember 1964.",
      "Åpningen for peronistene var en av grunnene til at de væpnede styrkene avsatte Illia i juni 1966, foran guvernørvalgene i 1967.",
    ] },
  { id: "revolucion-argentina", fra: "1966-06-28", til: "1973-05-25", type: "militær", navn: "Revolución Argentina", ledere: "Generalene Onganía, Levingston og Lanusse",
    tekst: [
      "Juntaen kalte seg ikke midlertidig, slik de tidligere hadde gjort. Målet var å styre på ubestemt tid. Kongressen og partiene ble oppløst. I juli 1966 stormet politiet Universitetet i Buenos Aires, og universitetenes selvstyre ble opphevet. Statsviteren Guillermo O'Donnell beskrev styret som en «byråkratisk-autoritær stat».",
      "Opprøret i Córdoba i mai 1969, Cordobazo, svekket Onganía. Geriljagrupper og statlig vold vokste fram på samme tid. Lanusse utlyste valg til mars 1973, men krevde at kandidatene måtte ha bodd i landet siden august 1972. Det stengte Perón ute. Stedfortrederen Héctor Cámpora fikk 49,5 prosent, og Balbín trakk seg fra andre runde.",
    ] },
  { id: "tredje-peronisme", fra: "1973-05-25", til: "1976-03-24", type: "demokrati", navn: "Peronistene tilbake", ledere: "Cámpora, Lastiri, Juan Perón og Isabel Perón",
    tekst: [
      "For første gang siden 1955 kunne alle de store partiene stille. Cámpora gikk av etter få uker, og Perón fikk 61,9 prosent i valget i september 1973. Perón døde i juli 1974 og ble etterfulgt av visepresidenten og ektefellen, Isabel Perón.",
      "Den politiske volden tiltok. Dødsskvadronen Triple A, ledet i hemmelighet av velferdsminister José López Rega, regnes å ha drept mellom 700 og 1100 mennesker. Geriljagruppene Montoneros og ERP angrep militære og politi, og hæren fikk fullmakt til å slå dem ned. Perioden regnes her som demokrati fordi valgene var åpne, men rettssikkerheten var svak.",
    ] },
  { id: "prosessen", fra: "1976-03-24", til: "1983-12-10", type: "militær", navn: "Militærdiktaturet 1976–83", ledere: "Videla, Viola, Galtieri og Bignone",
    tekst: [
      "24. mars 1976 tok sjefene for hæren, marinen og flyvåpenet makten. De kalte styret «Den nasjonale reorganiseringsprosessen». Kongressen ble oppløst, partiene ble forbudt eller satt ut av virksomhet, og pressen ble sensurert.",
      "Staten bortførte, torturerte og drepte systematisk egne innbyggere. Undersøkelseskommisjonen CONADEP dokumenterte 8961 forsvunne og om lag 340 hemmelige fangesentre, og skrev at det virkelige tallet måtte være høyere. Menneskerettsorganisasjonene bruker 30 000. Fanger ble kastet levende fra fly over havet. Barn som ble født i fangenskap, ble gitt til familier med bånd til regimet. Bestemødrene på Plaza de Mayo leter fortsatt etter dem.",
      "Utenlandsgjelden mangedoblet seg, og økonomien brøt sammen. I april 1982 invaderte juntaen Falklandsøyene (Malvinas). Nederlaget i juni gjorde slutt på støtten, og Bignone måtte utlyse valg til 30. oktober 1983.",
    ] },
  { id: "demokratiet", fra: "1983-12-10", til: "2026-01-01", type: "demokrati", navn: "Demokratiet siden 1983", ledere: "Fra Alfonsín til Milei",
    tekst: [
      "Under Raúl Alfonsín (UCR) ble juntaens amnesti opphevet, og ni juntamedlemmer ble stilt for retten i 1985. Fem ble dømt, Videla og Massera til livstid. Etter opprør i hæren begrenset Kongressen rettsforfølgelsen i 1986 og 1987, og Carlos Menem benådet de dømte i 1989 og 1990. Lovene ble kjent grunnlovsstridige i 2005, og siden er mange hundre dømt.",
      "I 1989 overtok for første gang siden 1916 en valgt president fra et annet parti enn forgjengeren. Demokratiet har stått gjennom hyperinflasjonen i 1989 og sammenbruddet i 2001, da Fernando de la Rúa gikk av og landet fikk flere presidenter på to uker. Endringene i ledelse har siden 1983 fulgt grunnloven.",
    ] },
];

/** De seks vellykkede kuppene etter 1912: dato, hvem som ble avsatt, og neste nasjonale valg til president. */
export const KUPP = [
  { dato: "1930-09-06", avsatt: "Hipólito Yrigoyen (UCR)", leder: "Uriburu", kongress: "Oppløst", partier: "UCRs kandidater utestengt", valg: "1931-11-08" },
  { dato: "1943-06-04", avsatt: "Ramón Castillo (konservativ)", leder: "Rawson, Ramírez, Farrell", kongress: "Oppløst", partier: "Alle partier oppløst", valg: "1946-02-24" },
  { dato: "1955-09-16", avsatt: "Juan Perón (peronist)", leder: "Lonardi, Aramburu", kongress: "Oppløst", partier: "Peronistpartiet forbudt", valg: "1958-02-23" },
  { dato: "1962-03-29", avsatt: "Arturo Frondizi (UCRI)", leder: "Guido (sivil)", kongress: "Satt ut av funksjon fra mai 1962", partier: "Peronistene forbudt", valg: "1963-07-07" },
  { dato: "1966-06-28", avsatt: "Arturo Illia (UCR)", leder: "Onganía, Levingston, Lanusse", kongress: "Oppløst", partier: "Alle partier oppløst", valg: "1973-03-11" },
  { dato: "1976-03-24", avsatt: "Isabel Perón (peronist)", leder: "Videla, Viola, Galtieri, Bignone", kongress: "Oppløst", partier: "Forbudt eller satt ut av virksomhet", valg: "1983-10-30" },
];

const AAR = 365.25 * 864e5;
export const varighet = (p) => (new Date(p.til) - new Date(p.fra)) / AAR;
/** År med militærstyre 1930–1983. */
export const militaeraar = () => PERIODER.filter((p) => p.type === "militær").reduce((a, p) => a + varighet(p), 0);

/** Vilkårene for presidentvalgene: [type, tekst]. */
export const VILKAAR = {
  1916: ["demokrati", "Det første presidentvalget med hemmelig stemmerett for menn. Yrigoyen fikk flertall i valgmannskollegiet med noen få stemmers margin, takket være radikale valgmenn fra Santa Fe som hadde stilt på egen liste."],
  1922: ["demokrati", "Åpent valg. UCR vant klart mot en konservativ samling."],
  1928: ["demokrati", "Åpent valg. De radikale var delt i tilhengere av Yrigoyen og «antipersonalister», som støttet Leopoldo Melo sammen med de konservative."],
  1931: ["begrenset", "Holdt under Uriburus diktatur. UCRs kandidater ble utestengt, og partiet boikottet valget. Svindel i Buenos Aires-provinsen og Mendoza."],
  1937: ["begrenset", "Omfattende svindel til fordel for regjeringens kandidat Ortiz. Resultatet sier lite om hva velgerne ville."],
  1946: ["demokrati", "Holdt av militærstyret, men med åpen konkurranse. Perón vant mot en samling av nesten alle de andre partiene. Bare menn stemte."],
  1951: ["begrenset", "Kvinner og innbyggere i territoriene stemte for første gang. Opposisjonen manglet tilgang til kringkastingen og ble trakassert."],
  1958: ["begrenset", "Holdt under militærstyre. Peronistene kunne ikke stille. Perón ba sine velgere støtte Frondizi, og mange andre stemte blankt."],
  1963: ["begrenset", "Peronistene var forbudt, og Frondizi satt fengslet. En femdel av velgerne stemte blankt. To av tre gyldige stemmer gikk til andre enn vinneren, og Illia ble valgt med støtte fra andre partiers valgmenn."],
  1973: ["begrenset", "Peronistene kunne stille, men ikke Perón selv. Militærstyret hadde innført direkte valg og to runder. Cámpora fikk 49,5 prosent, og Balbín trakk seg før andre runde."],
  "1973b": ["demokrati", "Nytt valg etter at Cámpora hadde gått av. For første gang siden 1951 sto Perón på stemmeseddelen."],
  1983: ["demokrati", "Slutten på diktaturet. Alfonsín ga peronistene deres første nederlag i et åpent presidentvalg."],
  1989: ["demokrati", "Holdt midt i hyperinflasjonen. Alfonsín overlot makten til Menem fem måneder før tiden."],
  1995: ["demokrati", "Første valg etter grunnlovsreformen i 1994: direkte valg, fire års periode, ett gjenvalg. Menem vant i første runde."],
  1999: ["demokrati", "Alianza mellom UCR og FREPASO vant. De la Rúa gikk av i desember 2001."],
  2003: ["demokrati", "Tre peronister stilte mot hverandre. Menem ble størst, men trakk seg før andre runde, og Kirchner ble president med 22,2 prosent."],
  2007: ["demokrati", "Cristina Fernández de Kirchner vant i første runde med 45,3 prosent, knapt over grensen på 45."],
  2011: ["demokrati", "Første presidentvalg med obligatoriske primærvalg (PASO). Største seier siden 1973."],
  2015: ["demokrati", "Det første presidentvalget som ble avgjort i andre runde. Macri lå bak etter første, men vant med 51,3 prosent."],
  2019: ["demokrati", "Alberto Fernández vant i første runde. Macri ble den første sittende presidenten som tapte et gjenvalg."],
  2023: ["demokrati", "Massa ledet etter første runde. Milei vant den andre med 55,7 prosent, med støtte fra mange av Bullrichs velgere."],
};
