package prova;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.Optional;

/** Chiama l'API delle spedizioni e misura il tempo di ogni richiesta. */
final class Client implements AutoCloseable {

    private static final Duration ATTESA_MASSIMA = Duration.ofSeconds(30);

    private final HttpClient http = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(ATTESA_MASSIMA)
            .build();
    private final String url;

    Client(String url) {
        this.url = url;
    }

    Esito chiama(String percorso, Optional<String> authorization) {
        var richiesta = HttpRequest.newBuilder(URI.create(url + percorso))
                .timeout(ATTESA_MASSIMA)
                .GET();
        authorization.ifPresent(valore -> richiesta.header("Authorization", valore));
        var inizio = System.nanoTime();
        try {
            var risposta = http.send(richiesta.build(), BodyHandlers.discarding());
            return new Esito(risposta.statusCode(), Duration.ofNanos(System.nanoTime() - inizio).toMillis());
        } catch (IOException e) {
            throw new IllegalStateException("Richiesta non riuscita: " + percorso, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrotto", e);
        }
    }

    Esito chiama(String percorso, String token) {
        return chiama(percorso, Optional.of("Bearer " + token));
    }

    @Override
    public void close() {
        http.close();
    }
}
