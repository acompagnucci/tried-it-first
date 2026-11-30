import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { apriChromeConModello } from "./chrome.mjs";

const qui = dirname(fileURLToPath(import.meta.url));
const PORTA = 8124;
const LINGUE = ["en", "it", "es", "de", "fr", "ja"];
const DOMANDA_IN_ITALIANO = "Rispondi in italiano: cos'è un alt text? Una frase.";

const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!DOCTYPE html><title>lingue</title>");
}).listen(PORTA);

const browser = await apriChromeConModello(qui);
try {
  const pagina = await browser.newPage();
  await pagina.goto(`http://localhost:${PORTA}/`);
  const esito = await pagina.evaluate(
    async (lingue, domanda) => {
      const opzioni = lingua => ({
        expectedInputs: [{ type: "text", languages: [lingua] }],
        expectedOutputs: [{ type: "text", languages: [lingua] }],
      });
      const righe = [];
      for (const lingua of lingue) {
        righe.push(`availability() con ${lingua}: ${await globalThis.LanguageModel.availability(opzioni(lingua))}`);
      }
      const creaInItaliano = await globalThis.LanguageModel.create(opzioni("it")).then(
        () => "sessione creata",
        e => `${e.name}: ${e.message}`,
      );
      righe.push(`create() con it: ${creaInItaliano}`);
      const sessione = await globalThis.LanguageModel.create(opzioni("en"));
      righe.push(`create() con en e la domanda "${domanda}":`, await sessione.prompt(domanda));
      return righe.join("\n");
    },
    LINGUE,
    DOMANDA_IN_ITALIANO,
  );
  console.log(esito);
  await mkdir(join(qui, "prove"), { recursive: true });
  await writeFile(join(qui, "prove", "lingue.txt"), `${esito}\n`);
} finally {
  await browser.close();
  server.close();
}
