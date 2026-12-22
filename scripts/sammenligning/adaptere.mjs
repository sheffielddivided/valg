// Adaptere som gjør hvert lands datafil om til et felles format for sammenligningen.
//
// Hvert land i assets/data/studier.json MÅ ha en adapter her (testen tests/sammenligning.test.mjs sjekker det).
// En adapter returnerer:
//   {
//     system:   dagens valgordning (type, seter, kretser, metode, sperregrense, utjevning, effektivTerskel, tekst),
//     perioder: [{ fra, til, type, tekst }]  valgordningene over tid (type: se TYPER i sammenligning/maal.js),
//     partier:  { nøkkel: { kort, farge } },
//     andre:    nøkler som er samleposter («andre», uavhengige …),
//     valg:     [{ id, år, dato?, seter, stemmer: { nøkkel: antall eller andel }, mandater: { nøkkel: n }, deltakelse: % | null }]
//   }
// Stemmene kan være antall eller prosent; de regnes om til andeler i byggeskriptet.
import { readFileSync } from "node:fs";
import * as NO from "../../land/norge/valgsystem.js";
import * as SE from "../../land/sverige/valgsystem.js";
import * as UK from "../../land/storbritannia/valgsystem.js";
import * as ES from "../../land/spania/valgsystem.js";

const ROOT = new URL("../../", import.meta.url);
const load = (p) => JSON.parse(readFileSync(new URL(p, ROOT)));
const meta = (dict, nameKey = "short") => Object.fromEntries(Object.entries(dict).map(([k, v]) => [k, { kort: v[nameKey] ?? v.short ?? v.name ?? k, farge: v.color ?? "#999" }]));
const pct = (num, den) => (num && den ? (num / den) * 100 : null);
const periode = (perioder, år) => perioder.find((p) => år >= p.fra && år <= (p.til ?? 9999));

// Effektiv terskel (Taagepera): 75 % / (M + 1), der M er gjennomsnittlig kretsstørrelse.
// Med nasjonal utjevning eller én landsdekkende krets brukes den lovfestede grensen (eller én kvote).
const taagepera = (seter, kretser) => 75 / (seter / kretser + 1);
// Partier som vant kretsseter uten å stille liste, får 0 listestemmer (blandede systemer).
const medNull = (stemmer, mandater) => ({ ...Object.fromEntries(Object.keys(mandater).map((k) => [k, 0])), ...stemmer });

export const ADAPTERE = {
  // ---------------- Norden ----------------
  578: () => {
    const D = load("land/norge/data/norge.json");
    const perioder = [
      { fra: 1945, til: 1949, type: "PRD", tekst: "d'Hondt i fylkene, ingen utjevning" },
      { fra: 1953, til: 1985, type: "PRD", tekst: "Modifisert Sainte-Laguë (1,4) i fylkene, ingen utjevning" },
      { fra: 1989, til: 2001, type: "PRC", tekst: "Modifisert Sainte-Laguë og 8 utjevningsmandater med 4 % sperregrense" },
      { fra: 2005, til: null, type: "PRC", tekst: "Modifisert Sainte-Laguë og 19 utjevningsmandater med 4 % sperregrense" },
    ];
    const partier = { ...meta(D.families) };
    return {
      system: { type: "PRC", seter: 169, kretser: 19, metode: "Modifisert Sainte-Laguë (1,4)", sperregrense: 4, utjevning: "19 utjevningsmandater", effektivTerskel: 4, tekst: "150 distriktsmandater i 19 valgdistrikter og 19 utjevningsmandater. Sperregrensen gjelder bare utjevningsmandatene." },
      perioder, partier, andre: ["andre"],
      valg: D.elections.map((e) => {
        const v = NO.sumByKey(NO.groupedVotes(e, D.parties));
        const stemmer = {};
        for (const [k, n] of Object.entries(v)) { const kk = k.startsWith("x") ? "andre" : k; stemmer[kk] = (stemmer[kk] || 0) + n; }
        const s = NO.nationalResult(e, D.parties);
        const mandater = {};
        for (const [k, n] of Object.entries(s)) { const kk = k.startsWith("x") ? "andre" : k; mandater[kk] = (mandater[kk] || 0) + n; }
        return { id: String(e.year), år: e.year, seter: e.seats, stemmer, mandater, deltakelse: e.turnout?.["0"] ?? null };
      }),
    };
  },
  752: () => {
    const D = load("land/sverige/data/sverige.json");
    return {
      system: { type: "PRC", seter: 349, kretser: 29, metode: "Modifisert Sainte-Laguë (1,2)", sperregrense: 4, utjevning: "39 utjevningsmandater", effektivTerskel: 4, tekst: "310 faste mandater i 29 valgkretser og 39 utjevningsmandater. 4 % i hele landet eller 12 % i en valgkrets." },
      perioder: [{ fra: 1970, til: null, type: "PRC", tekst: "Enkammerriksdag med utjevningsmandater og 4 % sperregrense" }],
      partier: meta(D.parties), andre: ["ÖVRIGA"],
      valg: D.elections.map((e) => {
        const el = e.eligible["00"];
        return { id: String(e.year), år: e.year, seter: e.seats, stemmer: SE.nationalVotes(e), mandater: e.nationalResult, deltakelse: el ? (1 - e.nonvoters / el) * 100 : null };
      }),
    };
  },
  208: () => {
    const D = load("land/danmark/data/danmark.json");
    return {
      system: { type: "PRC", seter: 175, kretser: 10, metode: "d'Hondt i storkredsene, største brøk i hele landet", sperregrense: 2, utjevning: "40 tilleggsmandater", effektivTerskel: 2, tekst: "175 mandater i Danmark: 135 kredsmandater i 10 storkredser og 40 tilleggsmandater. Færøyene og Grønland velger to hver (ikke med i tallene her)." },
      perioder: [{ fra: 1953, til: null, type: "PRC", tekst: "Kretsmandater og tilleggsmandater, 2 % sperregrense" }],
      partier: meta(D.parties), andre: ["andre"],
      valg: D.elections.map((e) => ({
        id: e.id, år: e.year, dato: e.date, seter: Object.values(e.seats).reduce((a, b) => a + b, 0),
        stemmer: e.votes ?? e.votesPct, mandater: e.seats, deltakelse: e.turnout ?? pct(e.valid, e.electorate),
      })),
    };
  },
  246: () => {
    const D = load("land/finland/data/finland.json");
    return {
      system: { type: "PRD", seter: 200, kretser: 13, metode: "d'Hondt", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(200, 13), tekst: "13 valgkretser med d'Hondt og uten utjevning eller sperregrense. Åland er en enmannskrets." },
      perioder: [{ fra: 1907, til: null, type: "PRD", tekst: "d'Hondt i valgkretsene uten utjevning" }],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout ?? null })),
    };
  },

  // ---------------- Vest-Europa ----------------
  620: () => {
    const D = load("land/portugal/data/portugal.json");
    return {
      system: { type: "PRD", seter: 230, kretser: 22, metode: "d'Hondt", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(230, 22), tekst: "22 valgkretser med d'Hondt og uten utjevning eller sperregrense: 18 distrikter, Azorene, Madeira og to utenlandskretser med 2 seter hver." },
      perioder: [{ fra: 1976, til: null, type: "PRD", tekst: "d'Hondt i valgkretsene uten utjevning (250 seter til 1987, 230 fra 1991)" }],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnoutHome })),
    };
  },
  // ---------------- Sentral-Europa ----------------
  616: () => {
    const D = load("land/polen/data/polen.json");
    return {
      system: { type: "PRD", seter: 460, kretser: 41, metode: "d'Hondt", sperregrense: 5, utjevning: "ingen", effektivTerskel: taagepera(460, 41), tekst: "41 valgkretser med 7–20 seter og d'Hondt. Sperregrense 5 % i hele landet for partier og 8 % for koalisjoner; lister for nasjonale minoriteter er unntatt." },
      perioder: [
        { fra: 1991, til: 1991, type: "PRD", tekst: "37 kretser med Hare-Niemeyer og 69 seter fra landslister, ingen sperregrense" },
        { fra: 1993, til: 1997, type: "PRD", tekst: "52 kretser med d'Hondt og 69 seter fra landslister, sperregrense 5 og 8 %" },
        { fra: 2001, til: 2001, type: "PRD", tekst: "41 kretser med modifisert Sainte-Laguë (1,4), sperregrense 5 og 8 %" },
        { fra: 2005, til: null, type: "PRD", tekst: "41 kretser med d'Hondt, sperregrense 5 og 8 %" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  203: () => {
    const D = load("land/tsjekkia/data/tsjekkia.json");
    return {
      system: { type: "PRC", seter: 200, kretser: 14, metode: "Imperiali-kvote i regionene, restene på landsbasis", sperregrense: 5, utjevning: "restmandater på landsbasis", effektivTerskel: 5, tekst: "14 regioner med Imperiali-kvote; restene samles på landsbasis og fordeles med Hagenbach-Bischoff-kvote. Sperregrense 5 % for partier, 8 % for koalisjoner av to og 11 % for koalisjoner av tre eller flere." },
      perioder: [
        { fra: 1990, til: 1998, type: "PRC", tekst: "8 kretser med Hagenbach-Bischoff-kvote og restmandater på landsbasis" },
        { fra: 2002, til: 2017, type: "PRD", tekst: "14 regioner med d'Hondt, sperregrense 5 % og 10–20 % for koalisjoner" },
        { fra: 2021, til: null, type: "PRC", tekst: "14 regioner med Imperiali-kvote og restmandater på landsbasis, sperregrense 5, 8 og 11 %" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  300: () => {
    const D = load("land/hellas/data/hellas.json");
    return {
      system: { type: "MIX", seter: 300, kretser: 59, metode: "Hare (største brøk) på landsbasis, glidende bonus til største parti", sperregrense: 3, utjevning: "setene fordeles på landsbasis", effektivTerskel: 3, tekst: "Setene fordeles på landsbasis med Hare og største brøk mellom partier over 3 %. Det største partiet får en bonus på 20 seter ved 25 % av stemmene, ett sete til per halve prosentpoeng og høyst 50 ved 40 %. Partienes seter fordeles deretter på 59 valgkretser." },
      perioder: [
        { fra: 1974, til: 1985, type: "PRD", tekst: "Forsterket forholdsvalg: kvote i 56 kretser, restmandatene i flere trinn med fordel for de store partiene" },
        { fra: 1989, til: 1990, type: "PRD", tekst: "Nesten rent forholdsvalg i 56 kretser med restmandater i 13 regioner" },
        { fra: 1993, til: 2004, type: "PRD", tekst: "Forsterket forholdsvalg med sperregrense 3 %" },
        { fra: 2007, til: 2019, type: "MIX", tekst: "Forholdsvalg på landsbasis over 3 % og 40 (2007–2009) eller 50 bonusseter til største parti" },
        { fra: 2023, til: null, type: "MIX", tekst: "Mai 2023 uten bonus; fra juni 2023 glidende bonus på 20–50 seter" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  372: () => {
    const D = load("land/irland/data/irland.json");
    return {
      system: { type: "PRD", seter: 174, kretser: 43, metode: "Overførbar enkeltstemme (STV, Droop-kvote)", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(174, 43), tekst: "43 valgkretser med 3–5 seter. Velgerne rangerer kandidatene, og setene fordeles med overførbar enkeltstemme (STV). Ingen lister, sperregrense eller utjevning. Stemmene er førstepreferansene." },
      perioder: [
        { fra: 1923, til: 1944, type: "PRD", tekst: "STV i kretser med 3–9 seter, universitetskretser til 1933" },
        { fra: 1948, til: null, type: "PRD", tekst: "STV i kretser med 3–5 seter" },
      ],
      partier: meta(D.parties), andre: ["IND", "OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  826: () => {
    const D = load("land/storbritannia/data/uk.json");
    return {
      system: { type: "FPTP", seter: 650, kretser: 650, metode: "Relativt flertall", sperregrense: null, utjevning: "ingen", effektivTerskel: 37.5, tekst: "650 enmannskretser. Kandidaten med flest stemmer vinner, også uten flertall." },
      perioder: [{ fra: 1950, til: null, type: "FPTP", tekst: "Enmannskretser med relativt flertall" }],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((raw) => {
        const e = UK.parseElection(raw);
        let el = 0; let va = 0;
        for (const c of e.cons) if (c.electorate > 0 && !c.unopposed) { el += c.electorate; va += c.valid; }
        return { id: e.id, år: +e.date.slice(0, 4), dato: e.date, seter: e.seats, stemmer: UK.nationalVotes(e), mandater: UK.actualSeats(e), deltakelse: pct(va, el) };
      }),
    };
  },
  250: () => {
    const D = load("land/frankrike/data/frankrike.json");
    return {
      system: { type: "TRS", seter: 577, kretser: 577, metode: "Flertallsvalg i to runder", sperregrense: null, utjevning: "ingen", effektivTerskel: 37.5, tekst: "577 enmannskretser. Absolutt flertall i første runde, ellers andre runde mellom kandidatene med minst 12,5 % av de registrerte velgerne." },
      perioder: [
        { fra: 1958, til: 1981, type: "TRS", tekst: "To runder i enmannskretser" },
        { fra: 1986, til: 1986, type: "PRD", tekst: "Forholdsvalg i departementene (d'Hondt, 5 %)" },
        { fra: 1988, til: null, type: "TRS", tekst: "To runder i enmannskretser" },
      ],
      partier: meta(D.parties), andre: [],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: pct(e.voters, e.eligible) })),
    };
  },
  724: () => {
    const D = load("land/spania/data/spania.json");
    return {
      system: { type: "PRD", seter: 350, kretser: 52, metode: "d'Hondt", sperregrense: 3, utjevning: "ingen", effektivTerskel: taagepera(350, 52), tekst: "52 provinser (Ceuta og Melilla er enmannskretser) med d'Hondt og 3 % sperregrense i provinsen. Minst to seter per provins." },
      perioder: [{ fra: 1977, til: null, type: "PRD", tekst: "d'Hondt i provinsene, 3 % i provinsen" }],
      partier: meta(D.families), andre: ["andre"],
      valg: D.elections.map((e) => {
        const base = { id: e.id, år: +e.date.slice(0, 4), dato: e.date, seter: 350, deltakelse: null };
        if (!e.detailed) return { ...base, stemmer: e.votesPct, mandater: e.seats };
        const famOf = (l) => D.listFamily[`${e.id}|${l}`] ?? "andre";
        const stemmer = {};
        for (const p of Object.values(e.provinces)) for (const [l, n] of Object.entries(p.lists)) stemmer[famOf(l)] = (stemmer[famOf(l)] || 0) + n;
        return { ...base, stemmer, mandater: ES.simulate(e, ES.historicRules(), famOf).byFamily };
      }),
    };
  },
  276: () => {
    const D = load("land/tyskland/data/tyskland.json");
    return {
      system: { type: "PRC", seter: 630, kretser: 299, metode: "Sainte-Laguë på landsplan", sperregrense: 5, utjevning: "full (andrestemmene avgjør)", effektivTerskel: 5, tekst: "299 valgkretser og delstatslister. Andrestemmene avgjør partienes seter. 5 % eller tre direktemandater." },
      perioder: [{ fra: 1949, til: null, type: "PRC", tekst: "Personlig forholdsvalg: valgkretser og lister, 5 % sperregrense" }],
      partier: meta(D.parties), andre: ["andre"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal, stemmer: e.votes2, mandater: e.seats, deltakelse: pct(e.voters, e.eligible) })),
    };
  },
  380: () => {
    const D = load("land/italia/data/italia.json");
    return {
      system: { type: "MIX", seter: 400, kretser: 147, metode: "Enmannskretser og forholdstall (Rosatellum)", sperregrense: 3, utjevning: "ingen (parallelt system)", effektivTerskel: 0.37 * 37.5 + 0.63 * 3, tekst: "147 enmannskretser og 245 seter med forholdstall, pluss 8 for velgere i utlandet. 3 % for lister, 10 % for koalisjoner. Effektiv terskel er et vektet snitt av de to delene." },
      perioder: [
        { fra: 1948, til: 1992, type: "PRC", tekst: "Forholdsvalg med restmandater samlet i hele landet" },
        { fra: 1994, til: 2001, type: "MIX", tekst: "Mattarellum: 75 % enmannskretser, 25 % forholdstall" },
        { fra: 2006, til: 2013, type: "MIX", tekst: "Porcellum: forholdsvalg med flertallsbonus" },
        { fra: 2018, til: null, type: "MIX", tekst: "Rosatellum: 37 % enmannskretser, 61 % forholdstall" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: pct(e.voters, e.eligible) })),
    };
  },
  528: () => {
    const D = load("land/nederland/data/nederland.json");
    return {
      system: { type: "PRC", seter: 150, kretser: 1, metode: "d'Hondt", sperregrense: 0.67, utjevning: "én landsdekkende krets", effektivTerskel: 0.67, tekst: "Hele landet er én valgkrets. En liste må ha én full kvote (1/150 av stemmene) for å få sete." },
      perioder: [{ fra: 1918, til: null, type: "PRC", tekst: "Forholdsvalg med hele landet som én krets" }],
      partier: meta(D.families), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnoutPct ?? null })),
    };
  },
  "056": () => {
    const D = load("land/belgia/data/belgia.json");
    return {
      system: { type: "PRD", seter: 150, kretser: 11, metode: "d'Hondt", sperregrense: 5, utjevning: "ingen", effektivTerskel: Math.max(5, taagepera(150, 11)), tekst: "11 valgkretser (provinsene og Brussel) med d'Hondt og 5 % sperregrense i kretsen." },
      perioder: [{ fra: 1919, til: null, type: "PRD", tekst: "d'Hondt i valgkretser, uten nasjonal utjevning" }],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout ?? null })),
    };
  },
  "040": () => {
    const D = load("land/osterrike/data/osterrike.json");
    return {
      system: { type: "PRC", seter: 183, kretser: 39, metode: "Hare-kvote i kretser og delstater, d'Hondt i hele landet", sperregrense: 4, utjevning: "tre nivåer", effektivTerskel: 4, tekst: "39 regionalkretser, 9 delstater og hele landet. 4 % eller ett direkte mandat i en regionalkrets." },
      perioder: [
        { fra: 1919, til: 1920, type: "PRD", tekst: "Forholdsvalg i valgkretser" },
        { fra: 1923, til: 1970, type: "PRC", tekst: "25 kretser, restmandater i fire valgkretsforbund" },
        { fra: 1971, til: 1990, type: "PRC", tekst: "9 kretser, restmandater i to valgkretsforbund" },
        { fra: 1994, til: null, type: "PRC", tekst: "Tre nivåer, d'Hondt i hele landet, 4 %" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout ?? null })),
    };
  },
  756: () => {
    const D = load("land/sveits/data/sveits.json");
    return {
      system: { type: "PRD", seter: 200, kretser: 26, metode: "Hagenbach-Bischoff (d'Hondt) med listeforbindelser", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(200, 26), tekst: "De 26 kantonene er valgkretser, fra 1 til 36 seter. Ingen sperregrense eller utjevning. Seks kantoner har ett sete." },
      perioder: [
        { fra: 1848, til: 1917, type: "TRS", tekst: "Flertallsvalg i flermannskretser, inntil tre runder" },
        { fra: 1919, til: null, type: "PRD", tekst: "Forholdsvalg i kantonene, listeforbindelser" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout ?? null })),
    };
  },

  // ---------------- Midtøsten ----------------
  376: () => {
    const D = load("land/israel/data/israel.json");
    const partier = {};
    const valg = D.valg.map((e) => {
      const stemmer = { andre: 0 }, mandater = {};
      for (const l of e.lister) {
        if (l.seter > 0 || l.stemmer / e.gyldige >= 0.01) {
          stemmer[l.id] = l.stemmer;
          if (l.seter) mandater[l.id] = l.seter;
          partier[l.id] = { kort: l.navn, farge: D.familier[l.familie]?.farge ?? "#9a9a9a" };
        } else stemmer.andre += l.stemmer;
      }
      return { id: e.id, år: e.år, dato: e.dato, seter: 120, stemmer, mandater, deltakelse: e.deltakelse ?? null };
    });
    return {
      system: { type: "PRC", seter: 120, kretser: 1, metode: "Bader-Ofer (d'Hondt)", sperregrense: 3.25, utjevning: "én landsdekkende krets", effektivTerskel: 3.25, tekst: "Hele landet er én valgkrets med 120 seter. Sperregrense 3,25 % og restmandatavtaler mellom par av lister." },
      perioder: [
        { fra: 1949, til: 1949, type: "PRC", tekst: "Én landsdekkende krets, d'Hondt, 1 % sperregrense" },
        { fra: 1951, til: 1969, type: "PRC", tekst: "Én landsdekkende krets, Hare-kvote og største rest, 1 %" },
        { fra: 1973, til: 1988, type: "PRC", tekst: "Bader-Ofer (d'Hondt), 1 %" },
        { fra: 1992, til: 2003, type: "PRC", tekst: "Bader-Ofer, 1,5 %" },
        { fra: 2006, til: 2013, type: "PRC", tekst: "Bader-Ofer, 2 %" },
        { fra: 2015, til: null, type: "PRC", tekst: "Bader-Ofer, 3,25 %" },
      ],
      partier: { ...partier, andre: { kort: "Andre", farge: "#9a9a9a" } }, andre: ["andre"], valg,
    };
  },

  // ---------------- Nord-Amerika ----------------
  124: () => {
    const D = load("land/canada/data/canada.json");
    return {
      system: { type: "FPTP", seter: 343, kretser: 343, metode: "Relativt flertall", sperregrense: null, utjevning: "ingen", effektivTerskel: 37.5, tekst: "343 enmannskretser (ridings) med relativt flertall." },
      perioder: [{ fra: 1867, til: null, type: "FPTP", tekst: "Relativt flertall, noen flermannskretser før 1968" }],
      partier: meta(D.parties), andre: ["OTH", "IND"],
      valg: D.elections.map((e) => ({ id: String(e.year), år: e.year, seter: e.seatsTotal ?? Object.values(e.seats).reduce((a, b) => a + b, 0), stemmer: e.votes, mandater: e.seats, deltakelse: pct(e.voters, e.eligible) })),
    };
  },
  840: () => {
    const D = load("land/usa/data/usa.json");
    return {
      system: { type: "FPTP", seter: 435, kretser: 435, metode: "Relativt flertall", sperregrense: null, utjevning: "ingen", effektivTerskel: 37.5, tekst: "Representantenes hus: 435 enmannsdistrikter. Distriktene tegnes av delstatene. Noen delstater har andre runde eller rangert stemmegivning." },
      perioder: [{ fra: 1976, til: null, type: "FPTP", tekst: "Enmannsdistrikter med relativt flertall" }],
      partier: meta(D.parties), andre: ["O"],
      valg: D.house.map((e) => ({ id: String(e.year), år: e.year, seter: 435, stemmer: e.votes, mandater: e.seats, deltakelse: null })),
    };
  },

  // ---------------- Oseania ----------------
  "036": () => {
    const D = load("land/australia/data/australia.json");
    return {
      system: { type: "FPTP", seter: 150, kretser: 150, metode: "Preferansevalg (absolutt flertall etter overførte preferanser)", sperregrense: null, utjevning: "ingen", effektivTerskel: 50, tekst: "150 enmannskretser. Velgerne rangerer alle kandidatene, og stemmene til de svakeste overføres til en kandidat har over halvparten. Stemmeplikt. Senatet velges med STV i hver delstat." },
      perioder: [{ fra: 1949, til: null, type: "FPTP", tekst: "Enmannskretser med preferansevalg (instant-runoff)" }],
      partier: meta(D.parties), andre: ["IND", "OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  554: () => {
    const D = load("land/new-zealand/data/new-zealand.json");
    return {
      system: { type: "PRC", seter: 120, kretser: 72, metode: "Sainte-Laguë på landsplan (MMP)", sperregrense: 5, utjevning: "full (partistemmene avgjør, overheng beholdes)", effektivTerskel: 5, tekst: "72 enmannskretser, 7 av dem Māori-kretser, og partilister. Partistemmene avgjør partienes seter. 5 % eller ett kretssete. Overhengsseter beholdes, så parlamentet kan få flere enn 120 seter." },
      perioder: [
        { fra: 1935, til: 1993, type: "FPTP", tekst: "Enmannskretser med relativt flertall (FPP)" },
        { fra: 1996, til: null, type: "PRC", tekst: "MMP: kretser og lister, 5 % eller ett kretssete" },
      ],
      partier: meta(D.parties), andre: ["IND", "OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  // ---------------- Øst-Asia ----------------
  158: () => {
    const D = load("land/taiwan/data/taiwan.json");
    return {
      system: { type: "MIX", seter: 113, kretser: 76, metode: "Enmannskretser og landsliste (parallelt, Hare)", sperregrense: 5, utjevning: "ingen (parallelt system)", effektivTerskel: (79 / 113) * 37.5 + (34 / 113) * 5, tekst: "73 enmannskretser, 6 urfolksseter valgt med SNTV i to landsdekkende kretser og 34 listeseter fordelt med Hare blant partier over 5 %. Listesetene kompenserer ikke for kretsene. Effektiv terskel er et vektet snitt av de to delene." },
      perioder: [
        { fra: 1992, til: 2004, type: "MIX", tekst: "SNTV i flermannskretser, landsliste fordelt etter kretsstemmene" },
        { fra: 2008, til: null, type: "MIX", tekst: "Enmannskretser og parallell landsliste (5 %)" },
      ],
      partier: meta(D.parties), andre: ["IND", "OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: medNull(e.votes, e.seats), mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  392: () => {
    const D = load("land/japan/data/japan.json");
    return {
      system: { type: "MIX", seter: 465, kretser: 300, metode: "Enmannskretser og d'Hondt i 11 blokker (parallelt)", sperregrense: null, utjevning: "ingen (parallelt system)", effektivTerskel: (289 / 465) * 37.5 + (176 / 465) * taagepera(176, 11), tekst: "289 enmannskretser og 176 listeseter fordelt med d'Hondt i 11 regionale blokker, uten sperregrense. Listesetene kompenserer ikke for kretsene. Effektiv terskel er et vektet snitt av de to delene." },
      perioder: [{ fra: 1996, til: null, type: "MIX", tekst: "Enmannskretser og parallelle listeblokker" }],
      partier: meta(D.parties), andre: ["IND", "OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: medNull(e.votes, e.seats), mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  410: () => {
    const D = load("land/sor-korea/data/sor-korea.json");
    return {
      system: { type: "MIX", seter: 300, kretser: 255, metode: "Enmannskretser og halvt kompenserende landsliste", sperregrense: 3, utjevning: "halvt kompenserende (omgått med satellittpartier)", effektivTerskel: (254 / 300) * 37.5 + (46 / 300) * 3, tekst: "254 enmannskretser og 46 listeseter. Et parti får halvparten av differansen mellom det listestemmene tilsier og kretssetene sine. 3 % eller 5 kretsseter. De store partiene stilte satellittpartier på listene i 2020 og 2024. Effektiv terskel er et vektet snitt av de to delene." },
      perioder: [
        { fra: 1988, til: 2000, type: "MIX", tekst: "Enmannskretser, nasjonale seter fordelt etter kretsresultatet" },
        { fra: 2004, til: 2016, type: "MIX", tekst: "Enmannskretser og parallell landsliste (to stemmer)" },
        { fra: 2020, til: null, type: "MIX", tekst: "Enmannskretser og halvt kompenserende landsliste" },
      ],
      partier: meta(D.parties), andre: ["IND", "OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: medNull(e.votes, e.seats), mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  "032": () => {
    const D = load("land/argentina/data/argentina.json");
    return {
      system: { type: "PRD", seter: 257, kretser: 24, metode: "d'Hondt", sperregrense: 3, utjevning: "ingen", effektivTerskel: taagepera(128.5, 24), tekst: "Deputertkammeret har 257 seter, og halvparten er på valg annethvert år. Setene fordeles med d'Hondt i 23 provinser og byen Buenos Aires mellom lister med minst 3 % av manntallet i kretsen. Hver krets har minst fem seter, så de minste velger to eller tre om gangen. Målene gjelder setene på valg." },
      perioder: [{ fra: 1983, til: null, type: "PRD", tekst: "d'Hondt i 24 kretser, halve kammeret annethvert år (hele i 1983)" }],
      // Provinspartiene er mange små partier i én gruppe, og regnes som samlepost.
      partier: meta(D.parties), andre: ["OTH", "PROV"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  152: () => {
    const D = load("land/chile/data/chile.json");
    return {
      system: { type: "PRD", seter: 155, kretser: 28, metode: "d'Hondt", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(155, 28), tekst: "155 seter i 28 kretser med tre til åtte seter, fordelt med d'Hondt mellom listene og så mellom partiene på hver liste. Ingen sperregrense. Til 2013 valgte 60 kretser to deputerte hver, og en liste måtte ha dobbelt så mange stemmer som nummer to for å få begge." },
      perioder: [
        { fra: 1989, til: 2013, type: "PRD", tekst: "60 kretser med to seter (binominalsystemet)" },
        { fra: 2017, til: null, type: "PRD", tekst: "d'Hondt i 28 kretser med tre til åtte seter" },
      ],
      // Partiene stiller på felles lister, så gruppene er pakter og ikke enkeltpartier.
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  "076": () => {
    const D = load("land/brasil/data/brasil.json");
    return {
      system: { type: "PRD", seter: 513, kretser: 27, metode: "Kvote og største gjennomsnitt (d'Hondt)", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(513, 27), tekst: "513 seter i 27 delstater med åtte til 70 seter. Listene er åpne, og kandidatene med flest personstemmer får listens seter. I restfordelingen må listen ha 80 % av kvoten og kandidaten 20 %." },
      perioder: [
        { fra: 1998, til: 2018, type: "PRD", tekst: "Åpne lister i delstatene, koalisjoner tillatt" },
        { fra: 2022, til: null, type: "PRD", tekst: "Åpne lister i delstatene, koalisjoner forbudt" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  "072": () => {
    const D = load("land/botswana/data/botswana.json");
    return {
      system: { type: "FPTP", seter: 61, kretser: 61, metode: "Relativt flertall", sperregrense: null, utjevning: "ingen", effektivTerskel: 37.5, tekst: "61 enmannskretser med relativt flertall. Noen få medlemmer velges i tillegg av forsamlingen selv og er ikke med." },
      perioder: [{ fra: 1965, til: null, type: "FPTP", tekst: "Enmannskretser med relativt flertall" }],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  356: () => {
    const D = load("land/india/data/india.json");
    return {
      system: { type: "FPTP", seter: 543, kretser: 543, metode: "Relativt flertall", sperregrense: null, utjevning: "ingen", effektivTerskel: 37.5, tekst: "543 enmannskretser med relativt flertall. Noen kretser er forbeholdt kandidater fra kasteløse og stammefolk, men alle velgerne i kretsen stemmer." },
      perioder: [
        { fra: 1952, til: 1957, type: "FPTP", tekst: "Relativt flertall, med to eller tre medlemmer i noen kretser" },
        { fra: 1962, til: null, type: "FPTP", tekst: "Enmannskretser med relativt flertall" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  480: () => {
    const D = load("land/mauritius/data/mauritius.json");
    return {
      system: { type: "FPTP", seter: 66, kretser: 21, metode: "Relativt flertall i flermannskretser", sperregrense: null, utjevning: "inntil 8 seter til «beste tapere»", effektivTerskel: 37.5, tekst: "20 kretser med tre seter og Rodrigues med to. Velgeren har én stemme per sete, og de med flest stemmer er valgt. Inntil åtte seter går til beste tapere fra underrepresenterte folkegrupper." },
      perioder: [{ fra: 1967, til: null, type: "FPTP", tekst: "Blokkvalg i kretser med tre seter, og beste tapere" }],
      // En allianse er ført under partiet som ledet den.
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
  170: () => {
    const D = load("land/colombia/data/colombia.json");
    return {
      system: { type: "PRD", seter: 162, kretser: 34, metode: "d'Hondt", sperregrense: null, utjevning: "ingen", effektivTerskel: taagepera(162, 34), tekst: "162 territoriale seter i 32 departementer, Bogotá og utlandet. Hvert parti har én liste, som må ha minst halvparten av kvotienten i kretsen (30 % i kretser med to seter). Særskilte seter for blant andre urfolk, afrocolombianere og konfliktområdene er ikke med." },
      perioder: [
        { fra: 2002, til: 2002, type: "PRD", tekst: "Kvote og største rest, ubegrenset antall lister per parti" },
        { fra: 2006, til: null, type: "PRD", tekst: "Én liste per parti, d'Hondt og sperregrense i kretsen" },
      ],
      partier: meta(D.parties), andre: ["OTH"],
      valg: D.elections.map((e) => ({ id: e.id, år: e.year, dato: e.date, seter: e.seatsTotal, stemmer: e.votes, mandater: e.seats, deltakelse: e.turnout })),
    };
  },
};

export { periode };
