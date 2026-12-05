package prova;

import static prova.Uscita.OUT;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.BrokenBarrierException;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.stream.IntStream;

/** Le richieste della prova. L'indirizzo dell'API arriva dalla variabile URL, la passa comune.sh. */
public final class Prova {

    private static final List<Percorso> CON_AUTHORIZER =
            List.of(Percorso.LAMBDA, Percorso.SNAPSTART, Percorso.NATIVO);

    private Prova() {
    }

    public static void main(String[] args) throws IOException, GeneralSecurityException {
        if (args.length == 0) {
            throw new IllegalArgumentException(
                    "uso: Prova token | carico percorso richieste utenti parallele"
                            + " | raffica percorso richieste");
        }
        var emittente = Emittente.dallAmbiente();
        try (var client = new Client(Emittente.ambiente("URL"))) {
            switch (args[0]) {
                case "token" -> token(client, emittente);
                case "carico" -> carico(client, emittente, Percorso.da(args[1]),
                        Integer.parseInt(args[2]), Integer.parseInt(args[3]), Integer.parseInt(args[4]));
                case "raffica" -> raffica(client, emittente, Percorso.da(args[1]), Integer.parseInt(args[2]));
                default -> throw new IllegalArgumentException("Prova sconosciuta: " + args[0]);
            }
        }
    }

    private static void token(Client client, Emittente emittente) {
        OUT.printf("%-48s %-8s %-10s %-8s%n", "Token", "Lambda", "SnapStart", "JWT");
        for (var caso : Caso.values()) {
            var stati = CON_AUTHORIZER.stream()
                    .map(percorso -> client.chiama(percorso.risorsa(), caso.authorization(emittente)).stato())
                    .toList();
            OUT.printf("%-48s %-8d %-10d %-8d%n",
                    caso.descrizione(), stati.get(0), stati.get(1), stati.get(2));
        }
    }

    /** Richieste da utenti diversi, con al massimo "parallele" richieste in corso insieme. */
    private static void carico(Client client, Emittente emittente, Percorso percorso,
            int richieste, int utenti, int parallele) {
        apriLeConnessioni(client, parallele);
        var token = IntStream.rangeClosed(1, utenti).mapToObj(utente -> emittente.valido("utente-" + utente))
                .toList();
        var posti = new Semaphore(parallele);
        var esiti = inParallelo(richieste, numero -> {
            posti.acquireUninterruptibly();
            try {
                return client.chiama(percorso.risorsa(), token.get(numero % utenti));
            } finally {
                posti.release();
            }
        });
        intestazione(percorso,
                "%d richieste da %d utenti, %d alla volta".formatted(richieste, utenti, parallele));
        Statistiche.stampa(esiti);
    }

    /** Tutte le richieste partono insieme, ognuna con il token di un utente diverso. */
    private static void raffica(Client client, Emittente emittente, Percorso percorso, int richieste) {
        var token = IntStream.range(0, richieste).mapToObj(utente -> emittente.valido("utente-" + utente))
                .toList();
        var via = new CyclicBarrier(richieste);
        var esiti = inParallelo(richieste, numero -> {
            via.await();
            return client.chiama(percorso.risorsa(), token.get(numero));
        });
        intestazione(percorso, "%d richieste partite insieme, da %d utenti".formatted(richieste, richieste));
        Statistiche.stampa(esiti);
    }

    /**
     * Prima della misura apre le connessioni con il percorso senza authorizer, così nessuna
     * richiesta misurata paga l'handshake TLS.
     */
    private static void apriLeConnessioni(Client client, int connessioni) {
        inParallelo(connessioni, numero -> client.chiama(Percorso.SENZA.risorsa(), Optional.empty()));
    }

    private interface Richiesta {
        Esito esegui(int numero) throws InterruptedException, BrokenBarrierException;
    }

    /** Ogni richiesta ha il suo virtual thread; i risultati tornano nell'ordine delle richieste. */
    private static List<Esito> inParallelo(int quante, Richiesta richiesta) {
        try (var esecutore = Executors.newVirtualThreadPerTaskExecutor()) {
            var future = new ArrayList<Future<Esito>>(quante);
            for (var numero = 0; numero < quante; numero++) {
                var questa = numero;
                future.add(esecutore.submit(() -> richiesta.esegui(questa)));
            }
            return future.stream().map(Prova::risultato).toList();
        }
    }

    private static Esito risultato(Future<Esito> future) {
        try {
            return future.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrotto", e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("Richiesta non riuscita", e.getCause());
        }
    }

    private static void intestazione(Percorso percorso, String descrizione) {
        OUT.printf(Locale.ITALY, "%s, %s (%s)%n", percorso.nome(), descrizione, Instant.now());
    }
}
