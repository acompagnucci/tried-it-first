import { createServer } from "node:http";
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { apriChromeConModello } from "./chrome.mjs";

const qui = dirname(fileURLToPath(import.meta.url));
const prove = join(qui, "prove");
const risposte = join(prove, "risposte.jsonl");
const PORTA = 8123;
const GIRI = Number(process.argv[2] ?? 3);
if (!Number.isInteger(GIRI) || GIRI < 1) {
  throw new Error(`Numero di giri non valido: ${process.argv[2]}`);
}
const ATTESA_MASSIMA_DEL_MODELLO_MS = 30 * 60_000;

const PROMPT_GENERICO =
  "Write the alt text for this screenshot. A screen reader will read it to a developer who cannot see the image. " +
  "Use one or two sentences.";

const COSA_CHIEDERE = {
  "stack-trace": "It is a Java stack trace: say which exception was thrown, and the file and line of the first frame " +
    "in the application's own code (package it.padel).",
  grafico: "It is a bar chart: say which day has the highest value, and the value.",
  codice: "It is code in an IDE: say the name of the file and the name of the method.",
  benchmark: "It is JMH benchmark output: say which benchmark has the highest score, and the score.",
  "docker-ps": "It is the output of docker ps: say which container is not running normally, and its status.",
};

const PROMPT = {
  generico: () => PROMPT_GENERICO,
  guidato: tipo => `${PROMPT_GENERICO} ${COSA_CHIEDERE[tipo]}`,
};

const chromeChiuso = () => console.error("Chrome si è chiuso prima della fine della prova");

const screenshot = JSON.parse(await readFile(join(qui, "screenshot", "fatti.json"), "utf8"));
const fileServiti = new Map([
  ["/", { percorso: join(qui, "pagina", "index.html"), tipo: "text/html; charset=utf-8" }],
  ["/alt-text.js", { percorso: join(qui, "pagina", "alt-text.js"), tipo: "text/javascript; charset=utf-8" }],
  ...screenshot.map(s => [`/screenshot/${s.file}`, { percorso: join(qui, "screenshot", s.file), tipo: "image/png" }]),
]);

async function modelloScaricato() {
  const cartella = join(qui, ".profilo-chrome", "OptGuideOnDeviceModel");
  const [versione] = await readdir(cartella);
  const manifest = JSON.parse(await readFile(join(cartella, versione, "manifest.json"), "utf8"));
  return `${manifest.BaseModelSpec.name} ${manifest.BaseModelSpec.version}, componente ${manifest.version}`;
}

const server = createServer(async (req, res) => {
  const file = fileServiti.get(new URL(req.url, `http://localhost:${PORTA}`).pathname);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": file.tipo }).end(await readFile(file.percorso));
}).listen(PORTA);

const browser = await apriChromeConModello(qui);
browser.on("disconnected", chromeChiuso);
try {
  const pagina = await browser.newPage();
  await pagina.goto(`http://localhost:${PORTA}/`);
  console.log(`LanguageModel.availability(): ${await pagina.evaluate(() => globalThis.disponibilita())}`);
  await pagina.click("#avvia");
  await pagina.waitForFunction(
    () => globalThis.document.getElementById("stato").textContent.startsWith("Modello pronto"),
    { timeout: ATTESA_MASSIMA_DEL_MODELLO_MS },
  );

  const ambiente = [
    `Chrome: ${await browser.version()}`,
    `Modello: ${await modelloScaricato()}`,
    `Pagina: ${await pagina.$eval("#stato", el => el.textContent)}`,
  ].join("\n");
  console.log(ambiente);
  await mkdir(prove, { recursive: true });
  await writeFile(join(prove, "ambiente.txt"), `${ambiente}\n`);
  await writeFile(risposte, "");
  for (let giro = 1; giro <= GIRI; giro++) {
    for (const [prompt, testoDelPrompt] of Object.entries(PROMPT)) {
      for (const { file, tipo } of screenshot) {
        const esito = await pagina.evaluate(
          (nome, testo) => globalThis.scriviAltText(nome, testo).catch(e => ({ errore: `${e.name}: ${e.message}` })),
          file,
          testoDelPrompt(tipo),
        );
        await appendFile(risposte, JSON.stringify({ giro, prompt, file, tipo, ...esito }) + "\n");
        console.log(`giro ${giro}, prompt ${prompt}, ${file}: ${esito.errore ?? `${esito.millisecondi} ms`}`);
      }
    }
  }
} catch (errore) {
  console.error(`Prova interrotta: ${errore.message}`);
  process.exitCode = 1;
} finally {
  browser.off("disconnected", chromeChiuso);
  await browser.close();
  server.close();
}
