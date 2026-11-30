import { join } from "node:path";
import puppeteer from "puppeteer-core";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export function apriChromeHeadless() {
  return puppeteer.launch({ executablePath: chrome });
}

export function apriChromeConModello(cartella) {
  return puppeteer.launch({
    executablePath: chrome,
    headless: false,
    pipe: true,
    defaultViewport: null,
    ignoreDefaultArgs: true,
    args: [
      "--remote-debugging-pipe",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      `--user-data-dir=${join(cartella, ".profilo-chrome")}`,
    ],
  });
}
