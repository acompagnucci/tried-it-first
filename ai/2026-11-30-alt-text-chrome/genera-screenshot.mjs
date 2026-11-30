import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { apriChromeHeadless } from "./chrome.mjs";
import { GENERATORI, PER_TIPO } from "./screenshot.mjs";

const SEME = 30_112_026;
const cartella = join(dirname(fileURLToPath(import.meta.url)), "screenshot");

class RandomRiproducibile {
  #stato;

  constructor(seme) {
    this.#stato = seme;
  }

  #prossimo() {
    this.#stato = (this.#stato + 0x6d2b79f5) | 0;
    let t = Math.imul(this.#stato ^ (this.#stato >>> 15), 1 | this.#stato);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  }

  intero(minimo, massimo) {
    return minimo + Math.floor(this.#prossimo() * (massimo - minimo + 1));
  }

  mescola(elementi) {
    const copia = [...elementi];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = this.intero(0, i);
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  esadecimale(cifre) {
    return Array.from({ length: cifre }, () => this.intero(0, 15).toString(16)).join("");
  }
}

const random = new RandomRiproducibile(SEME);
const elenco = [];
await rm(cartella, { recursive: true, force: true });
await mkdir(cartella);

const browser = await apriChromeHeadless();
try {
  const pagina = await browser.newPage();
  for (const genera of GENERATORI) {
    for (let numero = 0; numero < PER_TIPO; numero++) {
      const screenshot = genera(numero, random);
      const file = `${screenshot.tipo}-${String(numero + 1).padStart(2, "0")}.png`;
      await pagina.setViewport({ width: screenshot.larghezza, height: screenshot.altezza });
      await pagina.setContent(screenshot.html);
      await pagina.screenshot({ path: join(cartella, file) });
      elenco.push({ file, tipo: screenshot.tipo, fatti: screenshot.fatti });
    }
  }
} finally {
  await browser.close();
}

await writeFile(join(cartella, "fatti.json"), JSON.stringify(elenco, null, 2) + "\n");
console.log(`${elenco.length} screenshot in ${cartella}`);
