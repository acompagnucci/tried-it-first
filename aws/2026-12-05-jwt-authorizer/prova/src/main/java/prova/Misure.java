package prova;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import software.amazon.awssdk.services.cloudwatch.CloudWatchClient;
import software.amazon.awssdk.services.cloudwatch.model.Datapoint;
import software.amazon.awssdk.services.cloudwatch.model.Dimension;
import software.amazon.awssdk.services.cloudwatch.model.GetMetricStatisticsRequest;
import software.amazon.awssdk.services.cloudwatch.model.Statistic;
import software.amazon.awssdk.services.cloudwatchlogs.CloudWatchLogsClient;
import software.amazon.awssdk.services.cloudwatchlogs.model.FilteredLogEvent;

/**
 * Quello che si vede dal lato di AWS in una finestra di tempo: la metrica Latency di API Gateway
 * per un percorso, e le righe REPORT di una Lambda.
 */
public final class Misure {

    private static final String STAGE = "prova";
    private static final String RIGA_REPORT = "REPORT ";
    private static final Pattern DURATA = Pattern.compile("\\tDuration: ([\\d.]+) ms");
    private static final Pattern FATTURATA = Pattern.compile("\\tBilled Duration: (\\d+) ms");
    private static final Pattern INIT = Pattern.compile("\\tInit Duration: ([\\d.]+) ms");
    private static final Pattern RESTORE = Pattern.compile("\\tRestore Duration: ([\\d.]+) ms");
    private static final Pattern RESTORE_FATTURATO = Pattern.compile("\\tBilled Restore Duration: (\\d+) ms");

    private Misure() {
    }

    public static void main(String[] args) {
        if (args.length < 1) {
            throw new IllegalArgumentException(
                    "uso: Misure latenza api percorso inizio fine | Misure lambda funzione inizio fine");
        }
        switch (args[0]) {
            case "latenza" -> latenza(args[1], Percorso.da(args[2]), istante(args[3]), istante(args[4]));
            case "lambda" -> lambda(args[1], istante(args[2]), istante(args[3]));
            default -> throw new IllegalArgumentException("Misura sconosciuta: " + args[0]);
        }
    }

    private static void latenza(String api, Percorso percorso, Instant inizio, Instant fine) {
        var dimensioni = dimensioni(api, percorso);
        try (var cloudWatch = CloudWatchClient.create()) {
            var conteggio = punto(cloudWatch, "AWS/ApiGateway", "Latency", dimensioni, inizio, fine,
                    richiesta -> richiesta.statistics(Statistic.SAMPLE_COUNT, Statistic.MAXIMUM));
            var percentili = punto(cloudWatch, "AWS/ApiGateway", "Latency", dimensioni, inizio, fine,
                    richiesta -> richiesta.extendedStatistics("p50", "p99"));
            if (conteggio.isEmpty() || percentili.isEmpty()) {
                throw new IllegalStateException("Nessun dato di Latency per " + percorso.risorsa()
                        + ": la metrica arriva con qualche minuto di ritardo");
            }
            Uscita.riga("Latency di API Gateway, richieste", conteggio.get().sampleCount().longValue());
            Uscita.riga("Latency di API Gateway, la mediana, ms",
                    Math.round(percentili.get().extendedStatistics().get("p50")));
            Uscita.riga("Latency di API Gateway, 99 su 100 entro, ms",
                    Math.round(percentili.get().extendedStatistics().get("p99")));
            Uscita.riga("Latency di API Gateway, il massimo, ms", Math.round(conteggio.get().maximum()));
        }
    }

    private static long throttle(String funzione, Instant inizio, Instant fine) {
        var dimensioni = List.of(Dimension.builder().name("FunctionName").value(funzione).build());
        try (var cloudWatch = CloudWatchClient.create()) {
            return punto(cloudWatch, "AWS/Lambda", "Throttles", dimensioni, inizio, fine,
                    richiesta -> richiesta.statistics(Statistic.SUM))
                    .map(datapoint -> datapoint.sum().longValue())
                    .orElse(0L);
        }
    }

    /**
     * Le metriche arrivano a minuti interi: la finestra va dall'inizio del primo minuto alla fine
     * dell'ultimo, ed è un punto solo.
     */
    private static Optional<Datapoint> punto(CloudWatchClient cloudWatch, String namespace, String metrica,
            List<Dimension> dimensioni, Instant inizio, Instant fine,
            Consumer<GetMetricStatisticsRequest.Builder> statistiche) {
        var da = inizio.truncatedTo(ChronoUnit.MINUTES);
        var a = fine.truncatedTo(ChronoUnit.MINUTES).plus(Duration.ofMinutes(1));
        var punti = cloudWatch.getMetricStatistics(richiesta -> statistiche.accept(richiesta
                .namespace(namespace).metricName(metrica).dimensions(dimensioni)
                .startTime(da).endTime(a).period((int) Duration.between(da, a).toSeconds()))).datapoints();
        if (punti.size() > 1) {
            throw new IllegalStateException("Atteso al massimo un punto, arrivati " + punti.size());
        }
        return punti.stream().findFirst();
    }

    private static List<Dimension> dimensioni(String api, Percorso percorso) {
        return List.of(
                Dimension.builder().name("ApiName").value(api).build(),
                Dimension.builder().name("Method").value("GET").build(),
                Dimension.builder().name("Resource").value(percorso.risorsa()).build(),
                Dimension.builder().name("Stage").value(STAGE).build());
    }

    private static void lambda(String funzione, Instant inizio, Instant fine) {
        try (var logs = CloudWatchLogsClient.create()) {
            var righe = logs.filterLogEventsPaginator(richiesta -> richiesta
                            .logGroupName("/aws/lambda/" + funzione)
                            .startTime(inizio.toEpochMilli())
                            .endTime(fine.toEpochMilli())
                            .filterPattern("REPORT"))
                    .events().stream()
                    .map(FilteredLogEvent::message)
                    .filter(riga -> riga.startsWith(RIGA_REPORT))
                    .toList();
            Uscita.riga("Invocazioni dell'authorizer", righe.size());
            Uscita.riga("  rifiutate per il limite (throttle)", throttle(funzione, inizio, fine));
            if (righe.isEmpty()) {
                return;
            }
            var durate = valori(righe, DURATA);
            var init = valori(righe, INIT);
            var restore = valori(righe, RESTORE);
            Uscita.riga("  cold start", init.length + restore.length);
            stampaIlMassimo("  Init Duration, il massimo, ms", init);
            stampaIlMassimo("  Restore Duration, il massimo, ms", restore);
            Uscita.riga("Duration, la mediana, ms", Statistiche.percentile(durate, 50));
            Uscita.riga("Duration, il massimo, ms", durate[durate.length - 1]);
            Uscita.riga("Durata fatturata in tutto, ms",
                    somma(righe, FATTURATA) + somma(righe, RESTORE_FATTURATO));
        }
    }

    private static void stampaIlMassimo(String etichetta, long[] ordinati) {
        if (ordinati.length > 0) {
            Uscita.riga(etichetta, ordinati[ordinati.length - 1]);
        }
    }

    private static long[] valori(List<String> righe, Pattern pattern) {
        return righe.stream()
                .map(pattern::matcher)
                .filter(Matcher::find)
                .mapToLong(trovato -> Math.round(Double.parseDouble(trovato.group(1))))
                .sorted()
                .toArray();
    }

    private static long somma(List<String> righe, Pattern pattern) {
        return Arrays.stream(valori(righe, pattern)).sum();
    }

    private static Instant istante(String secondi) {
        return Instant.ofEpochSecond(Long.parseLong(secondi));
    }
}
