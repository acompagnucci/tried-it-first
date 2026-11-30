const PACKAGE = "it.padel.prenotazioni";

const ECCEZIONI = [
  {
    tipo: "java.lang.NullPointerException",
    messaggio: `Cannot invoke "${PACKAGE}.Campo.prezzoOrario()" because "campo" is null`,
    jdk: [],
    classe: "TariffaService",
    metodo: "calcola",
  },
  {
    tipo: "java.lang.IllegalStateException",
    messaggio: "Campo 4 già prenotato alle 18:30",
    jdk: [],
    classe: "PrenotazioneService",
    metodo: "prenota",
  },
  {
    tipo: "java.time.format.DateTimeParseException",
    messaggio: "Text '31/11/2026' could not be parsed: Invalid date 'NOVEMBER 31'",
    jdk: [
      "java.base/java.time.format.DateTimeFormatter.createError(DateTimeFormatter.java:2108)",
      "java.base/java.time.format.DateTimeFormatter.parse(DateTimeFormatter.java:2010)",
      "java.base/java.time.LocalDate.parse(LocalDate.java:435)",
    ],
    classe: "RichiestaPrenotazione",
    metodo: "giorno",
  },
  {
    tipo: "java.lang.ArithmeticException",
    messaggio: "/ by zero",
    jdk: [],
    classe: "StatisticheService",
    metodo: "occupazioneMedia",
  },
  {
    tipo: "java.util.ConcurrentModificationException",
    messaggio: null,
    jdk: [
      "java.base/java.util.ArrayList$Itr.checkForComodification(ArrayList.java:1096)",
      "java.base/java.util.ArrayList$Itr.next(ArrayList.java:1050)",
    ],
    classe: "ListaAttesa",
    metodo: "rimuoviScadute",
  },
  {
    tipo: "java.lang.NumberFormatException",
    messaggio: 'For input string: "18:30"',
    jdk: [
      "java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)",
      "java.base/java.lang.Integer.parseInt(Integer.java:662)",
      "java.base/java.lang.Integer.parseInt(Integer.java:778)",
    ],
    classe: "FasciaOraria",
    metodo: "da",
  },
  {
    tipo: "java.lang.IndexOutOfBoundsException",
    messaggio: "Index 7 out of bounds for length 6",
    jdk: [
      "java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:100)",
      "java.base/jdk.internal.util.Preconditions.checkIndex(Preconditions.java:302)",
      "java.base/java.util.ArrayList.get(ArrayList.java:428)",
    ],
    classe: "Torneo",
    metodo: "girone",
  },
  {
    tipo: "java.lang.IllegalArgumentException",
    messaggio: "Durata non valida: 45 minuti",
    jdk: [],
    classe: "Prenotazione",
    metodo: "<init>",
  },
  {
    tipo: "java.lang.ClassCastException",
    messaggio:
      "class java.lang.String cannot be cast to class java.lang.Integer " +
      "(java.lang.String and java.lang.Integer are in module java.base of loader 'bootstrap')",
    jdk: [],
    classe: "CacheDisponibilita",
    metodo: "postiLiberi",
  },
  {
    tipo: "java.lang.UnsupportedOperationException",
    messaggio: null,
    jdk: [
      "java.base/java.util.ImmutableCollections.uoe(ImmutableCollections.java:142)",
      "java.base/java.util.ImmutableCollections$AbstractImmutableCollection.add(ImmutableCollections.java:147)",
    ],
    classe: "Circolo",
    metodo: "aggiungiCampo",
  },
];

const FRAME_SPRING = [
  "java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)",
  "java.base/java.lang.reflect.Method.invoke(Method.java:580)",
  "org.springframework.web.method.support.InvocableHandlerMethod.doInvoke(InvocableHandlerMethod.java:258)",
  "org.springframework.web.method.support.InvocableHandlerMethod.invokeForRequest(InvocableHandlerMethod.java:191)",
  "org.springframework.web.servlet.mvc.method.annotation.ServletInvocableHandlerMethod" +
    ".invokeAndHandle(ServletInvocableHandlerMethod.java:118)",
  "org.springframework.web.servlet.DispatcherServlet.doDispatch(DispatcherServlet.java:1089)",
  "org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)",
  "org.apache.tomcat.util.threads.TaskThread$WrappingRunnable.run(TaskThread.java:63)",
  "java.base/java.lang.Thread.run(Thread.java:1474)",
];

const METODI = [
  {
    classe: "TariffaService",
    righe: [
      "public BigDecimal prezzo(Campo campo, FasciaOraria fascia) {",
      "    var base = campo.prezzoOrario().multiply(fascia.ore());",
      "    if (fascia.serale()) {",
      "        base = base.add(SUPPLEMENTO_LUCI);",
      "    }",
      "    return base.setScale(2, RoundingMode.HALF_UP);",
      "}",
    ],
  },
  {
    classe: "PrenotazioneService",
    righe: [
      "public Prenotazione prenota(RichiestaPrenotazione richiesta) {",
      "    var campo = campi.trova(richiesta.campo());",
      "    if (calendario.occupato(campo, richiesta.fascia())) {",
      "        throw new CampoOccupato(campo, richiesta.fascia());",
      "    }",
      "    return prenotazioni.salva(Prenotazione.da(richiesta));",
      "}",
    ],
  },
  {
    classe: "ListaAttesa",
    righe: [
      "public void rimuoviScadute(Instant adesso) {",
      "    richieste.removeIf(richiesta -> richiesta.scadenza().isBefore(adesso));",
      "}",
    ],
  },
  {
    classe: "StatisticheService",
    righe: [
      "public double occupazioneMedia(List<Giornata> giornate) {",
      "    return giornate.stream()",
      "            .mapToDouble(Giornata::percentualeOccupata)",
      "            .average()",
      "            .orElse(0);",
      "}",
    ],
  },
  {
    classe: "Torneo",
    righe: [
      "public List<Coppia> girone(int numero) {",
      "    var inizio = (numero - 1) * COPPIE_PER_GIRONE;",
      "    var fine = Math.min(inizio + COPPIE_PER_GIRONE, iscritte.size());",
      "    return List.copyOf(iscritte.subList(inizio, fine));",
      "}",
    ],
  },
  {
    classe: "FasciaOraria",
    righe: [
      "public static FasciaOraria da(String testo) {",
      '    var parti = testo.split("-");',
      "    var inizio = LocalTime.parse(parti[0].strip());",
      "    var fine = LocalTime.parse(parti[1].strip());",
      "    return new FasciaOraria(inizio, fine);",
      "}",
    ],
  },
  {
    classe: "Circolo",
    righe: [
      "public Circolo aggiungiCampo(Campo campo) {",
      "    var nuoviCampi = new ArrayList<>(campi);",
      "    nuoviCampi.add(campo);",
      "    return new Circolo(nome, List.copyOf(nuoviCampi));",
      "}",
    ],
  },
  {
    classe: "CacheDisponibilita",
    righe: [
      "public int postiLiberi(Campo campo, LocalDate giorno) {",
      "    return cache.computeIfAbsent(new Chiave(campo, giorno),",
      "            chiave -> calendario.fasceLibere(campo, giorno).size());",
      "}",
    ],
  },
  {
    classe: "NotificheService",
    righe: [
      "public void ricordaPartita(Prenotazione prenotazione) {",
      "    var quando = prenotazione.inizio().minus(PREAVVISO);",
      "    for (var giocatore : prenotazione.giocatori()) {",
      "        coda.programma(new Promemoria(giocatore, prenotazione), quando);",
      "    }",
      "}",
    ],
  },
  {
    classe: "RimborsoService",
    righe: [
      "public Optional<Rimborso> annulla(Prenotazione prenotazione, Instant adesso) {",
      "    var ore = Duration.between(adesso, prenotazione.inizio()).toHours();",
      "    if (ore < ORE_MINIME_PER_RIMBORSO) {",
      "        return Optional.empty();",
      "    }",
      "    return Optional.of(new Rimborso(prenotazione.importo()));",
      "}",
    ],
  },
];

const METODI_BENCH = [
  "conArrayList", "conHashMap", "conTreeMap", "conStream", "conBitSet",
  "conArray", "conLinkedList", "conEnumMap", "conCiclo", "conRicercaBinaria",
];

const CLASSI_BENCH = [
  "DisponibilitaBench", "TariffeBench", "CalendarioBench", "ListaAttesaBench", "TorneoBench",
  "CampiBench", "FasceBench", "NotificheBench", "GironiBench", "RimborsiBench",
];

const CONTAINER = [
  { nome: "padel-api", immagine: "padel-api:1.4.2", comando: '"java -jar /app.jar"', porte: "0.0.0.0:8080->8080/tcp" },
  { nome: "padel-db", immagine: "postgres:18.4", comando: '"docker-entrypoint.s…"', porte: "0.0.0.0:5432->5432/tcp" },
  { nome: "padel-cache", immagine: "redis:8.4", comando: '"docker-entrypoint.s…"', porte: "6379/tcp" },
  { nome: "padel-notifiche", immagine: "padel-notifiche:0.9.1", comando: '"java -jar /app.jar"', porte: "" },
  {
    nome: "padel-pagamenti",
    immagine: "padel-pagamenti:2.1.0",
    comando: '"java -jar /app.jar"',
    porte: "0.0.0.0:8082->8080/tcp",
  },
  { nome: "padel-gateway", immagine: "nginx:1.29", comando: '"/docker-entrypoint.…"', porte: "0.0.0.0:443->443/tcp" },
  { nome: "padel-kafka", immagine: "apache/kafka:4.2.0", comando: '"/__cacert_entrypoi…"', porte: "9092/tcp" },
];

const GUASTI = [
  { stato: "Restarting (1) 8 seconds ago", parola: "Restarting" },
  { stato: "Exited (137) 3 minutes ago", parola: "Exited" },
  { stato: "Up 2 hours (unhealthy)", parola: "unhealthy" },
];

const FORMATO_GIORNO = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const GIORNO_MS = 86_400_000;
const TACCA_MS = 500;
const ULTIMO_GIORNO = Date.UTC(2026, 10, 29);

const STILE_TERMINALE = `
  body { margin: 0; background: #1e1e1e; color: #d4d4d4; font: 13px/1.5 Menlo, monospace; }
  .barra { height: 28px; background: #323233; display: flex; align-items: center; gap: 8px; padding: 0 12px; }
  .barra i { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
  .barra span { color: #9d9d9d; font: 12px -apple-system, sans-serif; margin-left: 12px; }
  pre { margin: 0; padding: 14px 18px; white-space: pre; font: inherit; }
  .errore { color: #f48771; } .tenue { color: #808080; } .prompt { color: #4ec9b0; }
`;

const SEMAFORO = ["#ff5f57", "#febc2e", "#28c840"].map(colore => `<i style="background:${colore}"></i>`).join("");

function escapeHtml(testo) {
  return testo.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function terminale(titolo, contenuto) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${STILE_TERMINALE}</style></head><body>
<div class="barra">${SEMAFORO}<span>${titolo}</span></div>
<pre>${contenuto}</pre></body></html>`;
}

function interoNonPresente(random, minimo, massimo, testo) {
  const presenti = new Set(testo.match(/\d+/g));
  let valore;
  do {
    valore = random.intero(minimo, massimo);
  } while (presenti.has(String(valore)));
  return valore;
}

function stackTrace(numero, random) {
  const eccezione = ECCEZIONI[numero];
  const controller = `${PACKAGE}.PrenotazioneController.crea(PrenotazioneController.java:${random.intero(20, 90)})`;
  const titolo = eccezione.messaggio ? `${eccezione.tipo}: ${eccezione.messaggio}` : eccezione.tipo;
  const log =
    `2026-11-30T09:${random.intero(10, 59)}:${random.intero(10, 59)}.${random.intero(100, 999)}+01:00 ERROR ` +
    `${random.intero(20000, 60000)} --- [padel-api] [nio-8080-exec-${random.intero(1, 9)}] ` +
    "o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() for servlet [dispatcherServlet] " +
    `threw exception [Request processing failed: ${titolo}] with root cause`;
  const altriFrame = [...eccezione.jdk, controller, ...FRAME_SPRING];
  const riga = interoNonPresente(random, 20, 320, [log, ...altriFrame].join("\n"));
  const nostroFrame = `${PACKAGE}.${eccezione.classe}.${eccezione.metodo}(${eccezione.classe}.java:${riga})`;
  const frame = [...eccezione.jdk, nostroFrame, controller, ...FRAME_SPRING];
  const testo = [
    `<span class="tenue">${escapeHtml(log)}</span>`,
    "",
    `<span class="errore">${escapeHtml(titolo)}</span>`,
    ...frame.map(f => `\tat ${escapeHtml(f)}`),
  ].join("\n");
  return {
    tipo: "stack-trace",
    larghezza: 1600,
    altezza: 520,
    html: terminale("padel-api — docker logs -f padel-api", testo),
    fatti: { eccezione: eccezione.tipo.split(".").at(-1), riga: String(riga) },
  };
}

function etichettaGiorno(millisecondi) {
  const parti = Object.fromEntries(FORMATO_GIORNO.formatToParts(millisecondi).map(p => [p.type, p.value]));
  return `${parti.weekday} ${parti.day} ${parti.month}`;
}

function grafico(numero, random) {
  const fine = ULTIMO_GIORNO - numero * 7 * GIORNO_MS;
  const giorni = Array.from({ length: 7 }, (_, i) => fine - (6 - i) * GIORNO_MS);
  const valori = giorni.map(() => random.intero(90, 240));
  const picco = random.intero(0, 6);
  do {
    valori[picco] = random.intero(600, 2400);
  } while (valori[picco] % TACCA_MS === 0);
  const massimo = Math.ceil(Math.max(...valori) / TACCA_MS) * TACCA_MS;
  const altezzaUtile = 420;
  const sinistra = 110;
  const fineAsse = 1220;
  const passo = 150;
  const larghezzaBarra = 90;
  const base = 560;
  const tacche = Array.from({ length: massimo / TACCA_MS + 1 }, (_, i) => i * TACCA_MS).map(valore => {
    const y = base - (valore / massimo) * altezzaUtile;
    return `<line x1="${sinistra - 10}" x2="${fineAsse}" y1="${y}" y2="${y}" stroke="#2c3235"/>` +
      `<text x="${sinistra - 18}" y="${y + 5}" text-anchor="end" fill="#8e9193">${valore} ms</text>`;
  });
  const barre = valori.map((valore, i) => {
    const altezza = (valore / massimo) * altezzaUtile;
    const x = sinistra + 30 + i * passo;
    const colore = i === picco ? "#f2495c" : "#73bf69";
    const centro = x + larghezzaBarra / 2;
    const y = base - altezza;
    return `<rect x="${x}" y="${y}" width="${larghezzaBarra}" height="${altezza}" fill="${colore}" rx="3"/>` +
      `<text x="${centro}" y="${y - 10}" text-anchor="middle" fill="#d8d9da">${valore}</text>` +
      `<text x="${centro}" y="${base + 28}" text-anchor="middle" fill="#8e9193">${etichettaGiorno(giorni[i])}</text>`;
  });
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body { margin: 0; background: #111217; font: 15px -apple-system, sans-serif; }
  h1 { margin: 0; padding: 22px 28px 0; color: #d8d9da; font-size: 18px; font-weight: 600; }
  p { margin: 4px 28px 0; color: #8e9193; font-size: 14px; }
  </style></head><body>
  <h1>p99 latency · POST /api/prenotazioni</h1><p>padel-api · last 7 days · daily p99 in ms</p>
  <svg width="1280" height="620" font-size="15">${tacche.join("")}${barre.join("")}</svg></body></html>`;
  return {
    tipo: "grafico",
    larghezza: 1280,
    altezza: 720,
    html,
    fatti: { data: etichettaGiorno(giorni[picco]), valore: String(valori[picco]) },
  };
}

function codice(numero, random) {
  const metodo = METODI[numero];
  const primaRiga = random.intero(20, 140);
  const righe = metodo.righe.map((riga, i) =>
    `<span class="tenue">${String(primaRiga + i).padStart(4)}</span>    ${escapeHtml(riga)}`);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body { margin: 0; background: #1e1f22; color: #bcbec4; font: 14px/1.7 Menlo, monospace; }
  .schede { display: flex; background: #2b2d30; font: 13px -apple-system, sans-serif; }
  .schede span { padding: 9px 18px; color: #8c8f94; }
  .schede .attiva { color: #dfe1e5; border-bottom: 2px solid #3574f0; }
  pre { margin: 0; padding: 18px 10px; font: inherit; } .tenue { color: #4b5059; }
  </style></head><body>
  <div class="schede">
    <span class="attiva">${metodo.classe}.java</span><span>application.yml</span><span>pom.xml</span>
  </div>
  <pre>${righe.join("\n")}</pre></body></html>`;
  const nome = metodo.righe[0].match(/(\w+)\(/)[1];
  return {
    tipo: "codice",
    larghezza: 1280,
    altezza: 400,
    html,
    fatti: { classe: metodo.classe, metodo: nome },
  };
}

function benchmark(numero, random) {
  const classe = CLASSI_BENCH[numero];
  const metodi = random.mescola(METODI_BENCH).slice(0, 4).sort();
  const righe = metodi.map(metodo => ({
    nome: `${classe}.${metodo}`,
    punteggio: random.intero(400_000, 60_000_000) / 1000,
    errore: random.intero(5_000, 900_000) / 1000,
  }));
  const vincitore = righe.reduce((migliore, riga) => (riga.punteggio > migliore.punteggio ? riga : migliore));
  const larghezzaNome = Math.max(...righe.map(r => r.nome.length)) + 2;
  const tabella = [
    `${"Benchmark".padEnd(larghezzaNome)}  Mode  Cnt      Score      Error   Units`,
    ...righe.map(r => {
      const punteggio = r.punteggio.toFixed(3).padStart(10);
      const errore = r.errore.toFixed(3).padStart(8);
      return `${r.nome.padEnd(larghezzaNome)} thrpt   10 ${punteggio} ± ${errore}  ops/ms`;
    }),
  ];
  const testo = [
    `<span class="prompt">~/padel-api</span> $ java -jar target/benchmarks.jar ${classe}`,
    `<span class="tenue"># Run complete. Total time: 00:0${random.intero(4, 9)}:${random.intero(10, 59)}</span>`,
    "",
    '<span class="tenue">REMEMBER: The numbers below are just data. To gain reusable insights, ' +
      "you need to follow up on</span>",
    '<span class="tenue">why the numbers are the way they are.</span>',
    "",
    ...tabella,
  ].join("\n");
  return {
    tipo: "benchmark",
    larghezza: 1280,
    altezza: 380,
    html: terminale("padel-api — java -jar target/benchmarks.jar", testo),
    fatti: {
      vincitore: vincitore.nome.split(".").at(-1),
      punteggio: String(Math.trunc(vincitore.punteggio)),
    },
  };
}

function dockerPs(numero, random) {
  const scelti = random.mescola(CONTAINER).slice(0, 5);
  const guasto = random.intero(0, scelti.length - 1);
  const tipoGuasto = GUASTI[numero % GUASTI.length];
  const righe = scelti.map((container, i) => ({
    ...container,
    id: random.esadecimale(12),
    creato: "2 hours ago",
    stato: i === guasto ? tipoGuasto.stato : `Up ${random.intero(2, 59)} minutes`,
  }));
  const colonne = [
    ["CONTAINER ID", r => r.id],
    ["IMAGE", r => r.immagine],
    ["COMMAND", r => r.comando],
    ["CREATED", r => r.creato],
    ["STATUS", r => r.stato],
    ["PORTS", r => r.porte],
    ["NAMES", r => r.nome],
  ];
  const larghezze = colonne.map(([titolo, valore]) => Math.max(titolo.length, ...righe.map(r => valore(r).length)) + 3);
  const riga = valori => valori.map((v, i) => (i === valori.length - 1 ? v : v.padEnd(larghezze[i]))).join("");
  const testo = [
    '<span class="prompt">~/padel-api</span> $ docker ps',
    riga(colonne.map(([titolo]) => titolo)),
    ...righe.map(r => escapeHtml(riga(colonne.map(([, valore]) => valore(r))))),
  ].join("\n");
  return {
    tipo: "docker-ps",
    larghezza: 1600,
    altezza: 260,
    html: terminale("padel-api — zsh", testo),
    fatti: { container: scelti[guasto].nome, stato: tipoGuasto.parola },
  };
}

export const GENERATORI = [stackTrace, grafico, codice, benchmark, dockerPs];
export const PER_TIPO = 10;
