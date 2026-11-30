# L'alt text dei miei screenshot, scritto da Chrome

Da Chrome 148 una pagina web può usare il modello che Chrome tiene sul computer, Gemini Nano, con la Prompt API: `LanguageModel.create()`, poi `session.prompt()`. Accetta anche immagini. Gira tutto in locale e, secondo la documentazione, lo screenshot non viene mandato a Google.

Gli screenshot che noi dev pubblichiamo su LinkedIn, su Slack o in un README, cioè stack trace, grafici di latenza, codice, benchmark, `docker ps`, quasi mai hanno un alt text. Chi usa uno screen reader sente "immagine" e basta. Ho chiesto a Chrome di scriverlo, e ho controllato se dentro c'è il dato che conta.

Gli screenshot li ho generati io, per un servizio inventato di prenotazione campi da padel: così so cosa c'è dentro e le risposte le controlla una regex.

## Contenuto

```
screenshot.mjs           i cinque tipi di screenshot: HTML e dati da trovare
genera-screenshot.mjs    genera i 50 PNG in screenshot/ con Chrome headless, sempre uguali (seed fisso)
screenshot/              i 50 PNG e fatti.json, cosa deve dire ogni alt text
pagina/                  la pagina che chiama la Prompt API: index.html e alt-text.js
chrome.mjs               apre Chrome con un profilo dedicato, dove resta il modello
prova.mjs                manda ogni screenshot al modello con due prompt, per 3 giri
controlla.mjs            cerca i dati attesi in ogni risposta e scrive il riepilogo
lingue.mjs               chiede alla Prompt API quali lingue supporta
prove/                   le risposte e i riepiloghi della mia prova
```

## Cosa serve

| | Minimo | Io ho usato |
|---|---|---|
| Chrome | 148 o successivo, desktop | 158.0.8127.88 |
| Sistema | macOS 13, Windows 10/11, Linux o ChromeOS su Chromebook Plus | macOS 27.2.1, Apple M2 Pro |
| Memoria | GPU con più di 4 GB, oppure 16 GB di RAM e 4 core | 16 GB, memoria unificata |
| Disco | 22 GB liberi sul volume del profilo Chrome | il modello ne occupa 4 |
| Node.js | 20 o successivo | 24.22.0 |
| Rete | senza limiti di traffico, solo per il primo download | |

I requisiti sono quelli della documentazione di Chrome. Su Android e iOS la Prompt API non c'è.

Ho provato tutto su macOS. Lo script cerca Chrome in `/Applications`: su Windows e Linux bisogna dirgli dov'è con la variabile `CHROME` (passo 3), e non l'ho provato.

## 1. Installa le dipendenze

Dalla cartella di questo README:

```sh
npm install
```

Installa solo `puppeteer-core` 25.19.0, che pilota il Chrome che avete già: non scarica un altro browser.

## 2. Genera gli screenshot

```sh
npm run screenshot
```

Crea i 50 PNG in `screenshot/`, 10 per tipo, e `screenshot/fatti.json`. Il seed è fisso: sul mio Mac due generazioni di fila danno file identici byte per byte. Su un altro sistema i font possono cambiare, mentre i dati restano quelli di `fatti.json`. Gli screenshot che ho usato sono già nel repo, il comando serve se volete cambiarli.

| Tipo | Cosa c'è | Cosa deve dire l'alt text |
|---|---|---|
| `stack-trace` | un'eccezione di Spring Boot nei log, con il primo frame del nostro codice sotto quelli del JDK | il nome dell'eccezione e la riga del primo frame in `it.padel` |
| `grafico` | il p99 giornaliero di `POST /api/prenotazioni` su 7 giorni, con un picco | la data del picco e il valore |
| `codice` | un metodo Java aperto nell'IDE | il nome della classe e quello del metodo |
| `benchmark` | l'output di JMH con 4 benchmark | quale ha lo score più alto, e lo score |
| `docker-ps` | 5 container, uno in `Restarting`, `Exited` o `unhealthy` | quale container, e lo stato |

## 3. Scarica il modello e lancia la prova

```sh
npm run prova
```

Su Windows o Linux, prima:

```sh
export CHROME="/percorso/di/chrome"
```

`prova.mjs` apre Chrome in una finestra visibile, con un profilo tutto suo in `.profilo-chrome/`, e clicca sul pulsante della pagina. Il click serve: la prima volta `LanguageModel.create()` scarica il modello e lo fa solo dopo un gesto dell'utente. Un click di Puppeteer conta come gesto vero.

Il primo download pesa circa 4 GB: a me ci sono voluti circa 11 minuti. Lo script aspetta fino a 30 minuti. Le volte dopo il modello è già nel profilo e parte subito.

Poi manda ogni screenshot al modello due volte, con due prompt diversi, e ripete tutto 3 volte: 300 prompt, circa 12 minuti. Non chiudete la finestra di Chrome finché non ha finito.

Con un numero si cambiano i giri, per esempio `node prova.mjs 1`.

### I due prompt

Il prompt generico è uguale per tutti gli screenshot:

```
Write the alt text for this screenshot. A screen reader will read it to a developer who cannot see the image.
Use one or two sentences.
```

Il prompt guidato aggiunge una frase che dipende dal tipo di screenshot, per esempio per lo stack trace:

```
It is a Java stack trace: say which exception was thrown, and the file and line of the first frame
in the application's own code (package it.padel).
```

Le cinque frasi sono in `COSA_CHIEDERE`, in `prova.mjs`. È quello che può fare un'app che sa già che tipo di immagine sta caricando l'utente.

I prompt sono in inglese perché la Prompt API l'italiano non lo supporta ancora (vedi "Da sapere").

## 4. Controlla le risposte

```sh
npm run controlla
```

Per ogni risposta cerca i due dati attesi da `screenshot/fatti.json`:

- nomi (eccezione, classe, metodo, benchmark, container, stato): la parola intera, senza badare a maiuscole e minuscole. `padel-pagamenti-2.1.0` non vale come `padel-pagamenti`
- numeri (riga, valore, score): il numero intero, anche con la virgola delle migliaia. Per lo score basta la parte intera
- data del picco: giorno e mese, in uno dei modi in cui si scrive in inglese (`November 28th`, `28 Nov`). Il solo giorno della settimana non basta

Un alt text è giusto se contiene tutti e due i dati. Il controllo non giudica se il resto della frase è vero: un alt text giusto può contenere anche un errore, e succede.

Scrive `prove/controllate.jsonl`, una riga per risposta con cosa ha trovato, e `prove/risultati.txt`.

## Come è andata

Da `prove/risultati.txt`, 30 alt text per tipo e per prompt (10 screenshot per 3 giri):

| | prompt generico | prompt guidato |
|---|---|---|
| grafico | 29 | 30 |
| codice | 8 | 17 |
| stack trace | 0 | 14 |
| `docker ps` | 0 | 10 |
| benchmark | 0 | 8 |
| **totale su 150** | **37** | **79** |

Ogni alt text ha richiesto da 1.669 a 3.935 ms, metà entro 2.274 ms (`prove/risposte.jsonl`). Chrome e modello sono in `prove/ambiente.txt`: Chrome 158.0.8127.88, `v3Nano` 2025.06.30.1229, contesto di 9.216 token.

### I grafici

Li descrive bene anche senza aiuto. `grafico-01.png`, prompt generico, primo giro:

> A bar chart displays the p99 latency for POST requests to /api/prenotazioni over the last 7 days. The highest latency of 1675 ms occurred on Saturday, November 28th.

L'unico sbagliato su 60 è del prompt generico, `grafico-10.png` al terzo giro: trova il giorno del picco ma non dice il valore.

### Gli stack trace

Con il prompt generico l'eccezione la dice quasi sempre (25 volte su 30), la riga mai. Con il prompt guidato la riga arriva 17 volte su 30. `stack-trace-04.png`, primo giro:

> **generico**: The screenshot shows a Java stack trace indicating an ArithmeticException due to division by zero. The error occurs within a Java application related to booking/reservation processes, specifically involving servlet handling.

> **guidato**: Java stack trace showing an `ArithmeticException: / by zero` thrown in `it.padel.prenotazioni.StatisticheService.occupazioneMedia(StatisticheService.java:106)`. The exception originates from the application code within the `padel` package.

Quando sbaglia la riga, a volte prende quella del frame sotto: in `stack-trace-03.png`, dove l'eccezione parte dal JDK, in tutti e tre i giri ha dato la 67 di `PrenotazioneController` invece della 77 di `RichiestaPrenotazione`. Altre volte scrive un numero che nello screenshot non c'è, come la 289 in `stack-trace-08.png`.

### Le tabelle larghe: benchmark e `docker ps`

Qui il prompt guidato aiuta meno: 8 su 30 per i benchmark, 10 su 30 per `docker ps`. Il modello capisce cosa cercare, ma a volte legge la colonna sbagliata.

`benchmark-01.png`, prompt guidato, primo giro. Il benchmark più veloce è `conArray`, con score 47576.002 ± 720.576:

> The screenshot shows JMH benchmark results. The benchmark "DisponibilitaBench.comArray" has the highest score of 720.576 ops/ms.

La riga è quella giusta, ma il numero è l'errore, e il nome ha una lettera sbagliata.

`docker-ps-04.png`, prompt guidato, primo giro. Il container in `Restarting` è `padel-gateway`:

> This screenshot shows the output of the `docker ps` command. One container, named "docker-entrypoint.s", is listed with a status of "Restarting (1) 8 seconds ago", indicating it is not running normally.

Con il prompt guidato lo stato lo trova sempre, 30 volte su 30. Il nome però qui lo prende dalla colonna `COMMAND`.

### Da un giro all'altro

Lo stesso screenshot con lo stesso prompt non dà sempre la stessa risposta. Con il prompt guidato, dei 50 screenshot 17 hanno avuto l'alt text giusto in tutti e tre i giri, 13 mai e 20 a volte (`prove/controllate.jsonl`).

## Da sapere

**L'italiano non c'è ancora.** `npm run lingue` chiede alla Prompt API le lingue: inglese, spagnolo, tedesco, francese e giapponese sono `available`, l'italiano `unavailable`, e `create()` con `it` lancia `NotSupportedError` (`prove/lingue.txt`). Se si dichiara l'inglese e si chiede di rispondere in italiano, il modello risponde in un italiano corretto, ma è fuori da quello che la API garantisce.

**Puppeteer, con i suoi argomenti di default, il modello non lo vede.** Disattiva `OptimizationHints`, il canale da cui Chrome scarica Gemini Nano, e `availability()` risponde `unavailable`. Per questo `chrome.mjs` usa `ignoreDefaultArgs: true` e passa i suoi argomenti.

**Il primo `create()` vuole un click.** Se il modello è da scaricare, la documentazione chiede che `create()` parta da un gesto dell'utente: nella vostra pagina va dietro un pulsante. Io ho usato sempre il click, senza non l'ho provato.

**È una bozza.** Il modello a volte inventa. Per `docker-ps-07.png`, dove in `Restarting` c'è `padel-kafka`, con il prompt guidato ha scritto `padel-garita` al primo giro, `pade-l-kefia` al secondo, e al terzo `padel-gateway`, "restarting for 45 minutes": nello screenshot c'è "8 seconds ago". Un alt text sbagliato è peggio di nessun alt text, perché chi non vede lo screenshot non può accorgersene.

## Cosa non ho provato

- Chrome su Windows e Linux, ChromeOS
- screenshot veri presi da progetti veri: i miei sono generati, puliti e tutti della stessa forma
- prompt in spagnolo, tedesco, francese e giapponese
- altri browser e altri modelli
- un prompt con la risposta strutturata (`responseConstraint`)

## Problemi comuni

| Problema | Soluzione |
|---|---|
| `availability()` risponde `unavailable` | Aprite `chrome://chrome-urls` nella finestra della prova, abilitate le pagine di debug, poi `chrome://on-device-internals`: sotto "Manifest Criteria" dice quale requisito manca (memoria video, disco). Se lanciate Chrome con Puppeteer per conto vostro, togliete gli argomenti di default |
| Lo script aspetta e non succede niente | È il download del modello: nella pagina vedete la percentuale. La prima volta ci vogliono minuti |
| `Chrome si è chiuso prima della fine della prova` | Qualcuno ha chiuso la finestra di Chrome, o Chrome è uscito. Rilanciate: le risposte ripartono da zero |
| `Browser was not found at the configured executablePath` | Chrome non è in `/Applications`: impostate `CHROME` |
| `EADDRINUSE` sulla porta 8123 | Un'altra prova è ancora accesa, o la porta è occupata: chiudete l'altro processo |

## Pulizia

```sh
rm -rf .profilo-chrome node_modules
```

`.profilo-chrome/` contiene i 4 GB del modello. Il Chrome che usate di solito non lo tocca: ha il suo profilo, e se usate la Prompt API lì scarica il modello per conto suo.

## Link

- Prompt API: https://developer.chrome.com/docs/ai/prompt-api
- Requisiti e stati di `availability()`: https://developer.chrome.com/docs/ai/get-started
- Le linee guida W3C sulle immagini complesse, come grafici e diagrammi: https://www.w3.org/WAI/tutorials/images/complex/
