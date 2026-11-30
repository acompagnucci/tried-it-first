import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const qui = dirname(fileURLToPath(import.meta.url));
const prove = join(qui, "prove");

const nomeLungoDelMese = new Map(
  Array.from({ length: 12 }, (_, mese) => {
    const data = new Date(Date.UTC(2026, mese, 1));
    const nome = stile => new Intl.DateTimeFormat("en", { month: stile, timeZone: "UTC" }).format(data);
    return [nome("short"), nome("long")];
  }),
);

const perRegex = testo => testo.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const senzaSeparatoreMigliaia = testo => testo.replaceAll(/(\d),(?=\d{3}\b)/g, "$1");

const contieneParola = (testo, parola) =>
  new RegExp(String.raw`(?<![\w-])${perRegex(parola)}(?![\w-])`, "i").test(testo);

const contieneNumero = (testo, numero) =>
  new RegExp(String.raw`(?<![\d.])${numero}(?!\d)`).test(senzaSeparatoreMigliaia(testo));

function contieneData(testo, etichetta) {
  const [, giorno, mese] = etichetta.split(" ");
  const nomiDelMese = `(?:${mese}|${nomeLungoDelMese.get(mese)})`;
  return new RegExp(
    String.raw`\b${giorno}(?:st|nd|rd|th)?\s+(?:of\s+)?${nomiDelMese}\b|\b${nomiDelMese}\.?\s+${giorno}(?!\d)`,
    "i",
  ).test(testo);
}

const CONTROLLI = {
  eccezione: contieneParola,
  riga: contieneNumero,
  data: contieneData,
  valore: contieneNumero,
  classe: contieneParola,
  metodo: contieneParola,
  vincitore: contieneParola,
  punteggio: contieneNumero,
  container: contieneParola,
  stato: contieneParola,
};

function mediana(valori) {
  const ordinati = valori.toSorted((a, b) => a - b);
  return ordinati[Math.floor((ordinati.length - 1) / 2)];
}

const fattiPerFile = new Map(
  JSON.parse(await readFile(join(qui, "screenshot", "fatti.json"), "utf8")).map(s => [s.file, s.fatti]),
);
const risposte = (await readFile(join(prove, "risposte.jsonl"), "utf8"))
  .trim()
  .split("\n")
  .map(riga => JSON.parse(riga));

const controllate = risposte.map(risposta => {
  const trovati = risposta.errore
    ? {}
    : Object.fromEntries(
      Object.entries(fattiPerFile.get(risposta.file)).map(([cosa, atteso]) => [
        cosa,
        CONTROLLI[cosa](risposta.testo, atteso),
      ]),
    );
  return { ...risposta, trovati, giusta: !risposta.errore && Object.values(trovati).every(Boolean) };
});
await writeFile(join(prove, "controllate.jsonl"), controllate.map(c => JSON.stringify(c)).join("\n") + "\n");

function riepilogo(gruppo, etichetta) {
  const riuscite = gruppo.filter(c => !c.errore);
  const perFatto = Object.keys(fattiPerFile.get(gruppo[0].file))
    .map(cosa => `${cosa} ${riuscite.filter(c => c.trovati[cosa]).length}`)
    .join(", ");
  const errori = gruppo.length - riuscite.length;
  return `  ${etichetta.padEnd(12)} giusti ${gruppo.filter(c => c.giusta).length} su ${gruppo.length} (${perFatto})` +
    `${errori ? `, errori ${errori}` : ""}; a metà ${mediana(riuscite.map(c => c.millisecondi))} ms` +
    ` e ${mediana(riuscite.map(c => c.testo.length))} caratteri`;
}

const righe = [];
for (const prompt of new Set(controllate.map(c => c.prompt))) {
  const delPrompt = controllate.filter(c => c.prompt === prompt);
  righe.push(`Prompt ${prompt}`);
  for (const tipo of new Set(delPrompt.map(c => c.tipo))) {
    righe.push(riepilogo(delPrompt.filter(c => c.tipo === tipo), tipo));
  }
  righe.push(`  ${"totale".padEnd(12)} giusti ${delPrompt.filter(c => c.giusta).length} su ${delPrompt.length}`, "");
}
await writeFile(join(prove, "risultati.txt"), righe.join("\n"));
console.log(righe.join("\n"));
