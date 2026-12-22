// Regimeperiodene i Brasil 1889–2025. Inndelingen er studiens egen, laget etter hvordan makten ble vunnet og om alle fikk stille.
import { varighet } from "../../assets/js/regimehistorie.js";

export const PERIODER = [
  { id: "sverdrepublikken", fra: "1889-11-15", til: "1894-11-15", type: "militær", navn: "Sverdrepublikken", ledere: "Marskalkene Deodoro da Fonseca og Floriano Peixoto",
    tekst: [
      "15. november 1889 avsatte marskalk Deodoro keiser Pedro II i et ublodig kupp, og Brasil ble republikk. Grunnloven av 1891 bygde på den amerikanske. Kongressen valgte Deodoro til president samme år.",
      "Deodoro oppløste Kongressen i november 1891, møtte opprør i marinen og gikk av. Visepresident Floriano styrte videre og slo ned opprør i marinen og i sør.",
    ] },
  { id: "gamle-republikk", fra: "1894-11-15", til: "1930-10-24", type: "begrenset", navn: "Den gamle republikken", ledere: "Blant andre Campos Sales, Epitácio Pessoa og Washington Luís",
    tekst: [
      "Presidentene ble valgt direkte, men bare menn som kunne lese og skrive, hadde stemmerett. Stemmene ble avgitt åpent, og lokale stormenn, «oberstene», styrte dem. Guvernørene avgjorde hvem som ble president, og São Paulo og Minas Gerais dominerte. Kongressen kunne underkjenne opposisjonens seire.",
      "I 1930 brøt samarbeidet mellom de to delstatene. Júlio Prestes ble erklært vinner med 57,7 prosent mot Getúlio Vargas. Opposisjonen godtok ikke resultatet, og etter drapet på visepresidentkandidaten João Pessoa begynte opprøret i oktober.",
    ] },
  { id: "vargas-1", fra: "1930-10-24", til: "1934-07-16", type: "militær", navn: "Vargas' midlertidige styre", ledere: "Getúlio Vargas",
    tekst: [
      "Militære avsatte president Washington Luís 24. oktober 1930 og ga makten til Vargas ti dager senere. Grunnloven ble satt til side, Kongressen oppløst og guvernørene erstattet med utsendinger fra regjeringen.",
      "Valgloven av 1932 innførte hemmelig valg, egne valgdomstoler og stemmerett for kvinner. São Paulo gjorde opprør samme år og tapte. En folkevalgt forsamling vedtok en ny grunnlov i juli 1934.",
    ] },
  { id: "grunnloven-1934", fra: "1934-07-16", til: "1937-11-10", type: "begrenset", navn: "Grunnloven av 1934", ledere: "Getúlio Vargas",
    tekst: [
      "Vargas ble valgt av den grunnlovgivende forsamlingen, ikke av folket. Valget av etterfølger var satt til januar 1938, og Vargas kunne ikke stille. Den venstreorienterte alliansen ANL ble forbudt i 1935, og etter et mislykket kommunistisk opprør samme år ble landet styrt med unntakslover.",
    ] },
  { id: "estado-novo", fra: "1937-11-10", til: "1946-01-31", type: "militær", navn: "Estado Novo", ledere: "Getúlio Vargas, José Linhares fra oktober 1945",
    tekst: [
      "10. november 1937 brukte Vargas en forfalsket kommunistisk kuppplan, Cohen-planen, som påskudd til å stenge Kongressen med militærets støtte. En autoritær grunnlov ble kunngjort samme dag. I desember ble alle partier oppløst. Det ble ikke holdt nasjonale valg i åtte år, pressen var sensurert, og politiet torturerte fanger.",
      "Brasil gikk inn i krigen på de alliertes side, og diktaturet ble vanskelig å forsvare hjemme. Vargas utlyste valg, men ble avsatt av militæret 29. oktober 1945. Høyesterettspresident Linhares styrte til den valgte presidenten tok over.",
    ] },
  { id: "fire-valg", fra: "1946-01-31", til: "1964-04-01", type: "demokrati", navn: "Republikken 1946–64", ledere: "Dutra, Vargas, Kubitschek, Quadros og Goulart",
    tekst: [
      "Fire presidenter ble valgt i direkte valg der de store partiene stilte fritt. Analfabetene, en stor del av den voksne befolkningen, hadde fortsatt ikke stemmerett. Kommunistpartiet, som hadde fått nær 10 prosent i 1945, mistet registreringen i mai 1947.",
      "Forsvaret grep inn flere ganger. Vargas tok sitt eget liv i august 1954 under press om å gå av. I november 1955 sikret general Henrique Lott med et motkupp at Juscelino Kubitschek kunne tiltre. Da Jânio Quadros gikk av i august 1961, ville de militære ministrene hindre visepresident João Goulart i å ta over. Løsningen ble et parlamentarisk styre, som velgerne avviste i januar 1963.",
    ] },
  { id: "militaerdiktaturet", fra: "1964-04-01", til: "1985-03-15", type: "militær", navn: "Militærdiktaturet", ledere: "Generalene Castelo Branco, Costa e Silva, Médici, Geisel og Figueiredo",
    tekst: [
      "Kuppet begynte 31. mars 1964. USA hadde krigsskip klare til å støtte det. Generalene styrte med «institusjonelle akter» som sto over grunnloven. I oktober 1965 ble partiene oppløst og presidentvalgene gjort indirekte. To partier ble tillatt: regjeringens ARENA og den lovlige opposisjonen MDB.",
      "Femte institusjonelle akt, AI-5, fra desember 1968 stengte Kongressen og opphevet retten til å få en fengsling prøvd. Sannhetskommisjonen fant i 2014 at minst 434 mennesker ble drept eller forsvant, og at tortur ble brukt systematisk.",
      "Kongressvalgene fortsatte, i motsetning til i Argentina og Chile. MDB gjorde det så godt i 1974 at regimet endret reglene i 1977. Amnestiloven fra 1979 lot de landsforviste komme hjem og beskyttet samtidig torturistene. Kravet om direkte valg falt i Kongressen i 1984. Opposisjonens Tancredo Neves vant likevel i valgmannsforsamlingen i januar 1985, men døde før tiltredelsen.",
    ] },
  { id: "demokratiet", fra: "1985-03-15", til: "2026-01-01", type: "demokrati", navn: "Demokratiet siden 1985", ledere: "Fra Sarney til Lula",
    tekst: [
      "Visepresident José Sarney tok over. Analfabetene fikk stemmerett i 1985, og grunnloven av 1988 ga den også til 16-åringer. I 1989 valgte velgerne president direkte for første gang på 29 år. To presidenter er avsatt i riksrett: Fernando Collor gikk av i 1992 før dommen falt, og Dilma Rousseff ble dømt i 2016.",
      "8. januar 2023 stormet tilhengere av Jair Bolsonaro Kongressen, Høyesterett og presidentpalasset en uke etter at Lula var innsatt. I september 2025 dømte Høyesterett Bolsonaro til 27 år og tre måneders fengsel for å ha forsøkt å holde på makten med et kupp etter valget i 2022.",
    ] },
];

/** Kuppene som skiftet regime: dato, hvem som ble avsatt, og neste direkte valg til president. */
export const KUPP = [
  { dato: "1889-11-15", avsatt: "Keiser Pedro II", leder: "Deodoro da Fonseca", kongress: "Oppløst", partier: "Monarkiets partier falt bort", valg: "1894-03-01" },
  { dato: "1930-10-24", avsatt: "Washington Luís", leder: "Getúlio Vargas", kongress: "Oppløst", partier: "Ikke forbudt", valg: "1945-12-02" },
  { dato: "1937-11-10", avsatt: "Ingen, Vargas beholdt makten", leder: "Getúlio Vargas", kongress: "Oppløst", partier: "Alle partier oppløst", valg: "1945-12-02" },
  { dato: "1945-10-29", avsatt: "Getúlio Vargas", leder: "José Linhares (sivil)", kongress: "Ingen kongress å oppløse", partier: "Tillatt fra tidligere i 1945", valg: "1945-12-02" },
  { dato: "1964-04-01", avsatt: "João Goulart (PTB)", leder: "Castelo Branco og fire generaler til", kongress: "Beholdt, men renset. Stengt 1968–69 og i 1977", partier: "Oppløst i 1965, bare to tillatt til 1979", valg: "1989-11-15" },
];

/** År der makten var tatt ved kupp. */
export const kuppaar = () => PERIODER.filter((p) => p.type === "militær").reduce((a, p) => a + varighet(p), 0);

/** Vilkårene for presidentvalgene: [type, tekst]. */
export const VILKAAR = {
  1945: ["demokrati", "Holdt fem uker etter at Vargas var avsatt. Vargas støttet til slutt sin tidligere krigsminister Dutra. Kommunistene stilte lovlig for eneste gang i denne perioden."],
  1950: ["begrenset", "Vargas kom tilbake gjennom valg. Kommunistpartiet var fratatt registreringen, ellers var konkurransen åpen."],
  1955: ["begrenset", "Kubitschek vant med 35,7 prosent, og motstanderne ville hindre innsettelsen. Kommunistpartiet kunne ikke stille."],
  1960: ["begrenset", "Quadros vant klart, men gikk av etter sju måneder. President og visepresident ble valgt hver for seg, og Goulart fra motparten ble visepresident. Kommunistpartiet kunne ikke stille."],
  1989: ["demokrati", "Det første direkte valget siden 1960, med mer enn 20 kandidater og to runder. Collor slo Lula i den andre."],
  1994: ["demokrati", "Cardoso hadde stanset hyperinflasjonen som finansminister og vant i første runde. Nesten hver femte stemme var blank eller ugyldig."],
  1998: ["demokrati", "Etter en grunnlovsendring i 1997 kunne presidenten gjenvelges. Cardoso vant igjen i første runde."],
  2002: ["demokrati", "Lula vant på fjerde forsøk og ble den første presidenten med bakgrunn som arbeider."],
  2006: ["demokrati", "Lula ble gjenvalgt etter korrupsjonssaken Mensalão."],
  2010: ["demokrati", "Dilma Rousseff ble den første kvinnen i vervet."],
  2014: ["demokrati", "Rousseff slo Neves med 3,3 prosentpoeng i andre runde. Eduardo Campos omkom i en flyulykke under valgkampen, og Marina Silva tok over."],
  2018: ["demokrati", "Lula ledet målingene, men satt fengslet og ble nektet å stille etter en korrupsjonsdom. Høyesterett opphevet dommen i 2021. Bolsonaro ble knivstukket under valgkampen."],
  2022: ["demokrati", "Den jevneste andre runden til da: Lula fikk 50,9 prosent. Bolsonaro erkjente ikke nederlaget offentlig."],
  2026: ["demokrati", "Jair Bolsonaro var dømt og kunne ikke stille. Sønnen Flávio ble størst i første runde, men Lula vant den andre med 51,8 prosent."],
};
