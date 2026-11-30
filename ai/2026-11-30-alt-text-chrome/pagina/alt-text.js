const OPZIONI = {
  expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

const stato = document.getElementById("stato");
let modello;

function preparaModello() {
  modello ??= LanguageModel.create({
    ...OPZIONI,
    monitor(m) {
      m.addEventListener("downloadprogress", evento => {
        stato.textContent = `Download del modello: ${Math.floor(evento.loaded * 100)}%`;
      });
    },
  });
  return modello;
}

async function scriviAltText(file, prompt) {
  const risposta = await fetch(`/screenshot/${file}`);
  const immagine = await risposta.blob();
  const sessione = await (await preparaModello()).clone();
  try {
    const inizio = performance.now();
    const testo = await sessione.prompt([
      { role: "user", content: [{ type: "text", value: prompt }, { type: "image", value: immagine }] },
    ]);
    return { testo, millisecondi: Math.round(performance.now() - inizio) };
  } finally {
    sessione.destroy();
  }
}

document.getElementById("avvia").addEventListener("click", async () => {
  const sessione = await preparaModello();
  stato.textContent = `Modello pronto, contesto di ${sessione.contextWindow} token`;
});

globalThis.disponibilita = () => LanguageModel.availability(OPZIONI);
globalThis.scriviAltText = scriviAltText;
