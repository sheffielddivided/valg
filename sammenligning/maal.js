// Felles mål for sammenligningen av valgsystemer. Brukes av siden og av testen.
import { gallagher } from "../assets/js/valgmetoder.js";

/** Hovedtypene av valgordninger. */
export const TYPER = {
  FPTP: { navn: "Flertallsvalg, én runde", kort: "Flertall", farge: "#c2410c", mork: "#f0773b" },
  TRS: { navn: "Flertallsvalg, to runder", kort: "To runder", farge: "#b45309", mork: "#e8a33d" },
  MIX: { navn: "Blandet eller med bonus", kort: "Blandet", farge: "#7c3aed", mork: "#a78bfa" },
  PRD: { navn: "Forholdsvalg i kretser", kort: "Kretser", farge: "#0f766e", mork: "#2fc0ae" },
  PRC: { navn: "Forholdsvalg med utjevning eller én krets", kort: "Utjevning", farge: "#1d4ed8", mork: "#6b9bff" },
};

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const enp = (o) => { const t = sum(o); return t ? 1 / Object.values(o).reduce((a, n) => a + (n / t) ** 2, 0) : null; };

/**
 * Nøkkeltall for ett valg. v: stemmer (andeler i prosent), s: mandater, andre: samleposter.
 * Samleposter («andre») regnes som én enhet i Gallagher og stemmer-ENP, men kan ikke være største parti.
 */
export function maal(valg, andre = []) {
  const v = valg.stemmer;
  const s = valg.mandater;
  const S = sum(s);
  const ekte = (k) => !andre.includes(k);
  const parties = Object.keys(v).filter(ekte);
  const mestStemmer = parties.sort((a, b) => v[b] - v[a])[0];
  const mestSeter = Object.keys(s).filter(ekte).sort((a, b) => s[b] - s[a] || (v[b] || 0) - (v[a] || 0))[0];
  const tapt = Object.entries(v).filter(([k]) => !s[k]).reduce((a, [, n]) => a + n, 0);
  const storsteV = v[mestSeter] || 0;
  const storsteS = ((s[mestSeter] || 0) / S) * 100;
  return {
    gallagher: gallagher(v, s),
    enpStemmer: enp(v),
    enpSeter: enp(s),
    storste: mestSeter,
    storsteStemmer: storsteV,
    storsteSeter: storsteS,
    bonus: storsteS - storsteV,
    flertall: storsteS > 50,
    skaptFlertall: storsteS > 50 && storsteV < 50,
    feilVinner: mestStemmer !== mestSeter && (s[mestStemmer] || 0) < (s[mestSeter] || 0),
    mestStemmer,
    tapt,
    // Når en samlepost («andre») har seter, vet vi ikke hvor mange av stemmene i den som ga sete: tallet er en nedre grense.
    taptNedre: andre.some((k) => s[k] > 0),
    deltakelse: valg.deltakelse,
  };
}

/** Målene som kan velges på siden: navn, enhet, retning og beskrivelse. */
export const MAAL = {
  gallagher: { navn: "Gallagher-indeks", f: (x) => x.toFixed(1).replace(".", ","), enhet: "", lavBest: true, d: "Avstanden mellom stemmeandeler og seteandeler (kvadratroten av halve summen av kvadrerte avvik). 0 er perfekt proporsjonalt." },
  enpSeter: { navn: "Effektivt antall partier (seter)", f: (x) => x.toFixed(1).replace(".", ","), enhet: "", d: "Laakso–Taagepera-indeksen på setene: hvor mange like store partier setefordelingen tilsvarer." },
  enpStemmer: { navn: "Effektivt antall partier (stemmer)", f: (x) => x.toFixed(1).replace(".", ","), enhet: "", d: "Laakso–Taagepera-indeksen på stemmene. Samleposten «andre» regnes som ett parti." },
  bonus: { navn: "Største partis setebonus", f: (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1).replace(".", ",")}`, enhet: " poeng", lavBest: true, d: "Seteandelen minus stemmeandelen for partiet med flest seter, i prosentpoeng." },
  tapt: { navn: "Stemmer uten sete", f: (x) => `${x.toFixed(1).replace(".", ",")} %`, enhet: "", lavBest: true, d: "Andelen av stemmene som gikk til partier som ikke fikk noe sete i hele landet. I enmannskretser og små kretser går i tillegg mange stemmer til tapende kandidater i kretsen; det er ikke med her." },
  deltakelse: { navn: "Valgdeltakelse", f: (x) => `${x.toFixed(1).replace(".", ",")} %`, enhet: "", d: "Avgitte (eller gyldige) stemmer delt på stemmeberettigede, slik hver studie oppgir det. USA og Spania mangler tall." },
};

/** Snitt av et mål over valgene (null-verdier hoppes over). */
export function snitt(rader, k) {
  const xs = rader.map((r) => r[k]).filter((x) => x != null && Number.isFinite(x));
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
