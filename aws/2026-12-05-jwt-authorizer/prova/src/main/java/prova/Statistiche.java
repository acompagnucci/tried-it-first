package prova;

import static java.util.stream.Collectors.counting;
import static java.util.stream.Collectors.groupingBy;

import java.util.List;
import java.util.TreeMap;

/** Riassume un gruppo di richieste: gli stati HTTP e i tempi visti dal client. */
final class Statistiche {

    private Statistiche() {
    }

    static void stampa(List<Esito> esiti) {
        var stati = esiti.stream().collect(groupingBy(Esito::stato, TreeMap::new, counting()));
        var ms = esiti.stream().mapToLong(Esito::ms).sorted().toArray();
        Uscita.riga("Richieste", esiti.size());
        stati.forEach((stato, quante) -> Uscita.riga("  con risposta " + stato, quante));
        Uscita.riga("Tempo dal client, la mediana, ms", percentile(ms, 50));
        Uscita.riga("Tempo dal client, 99 su 100 entro, ms", percentile(ms, 99));
        Uscita.riga("Tempo dal client, il massimo, ms", ms[ms.length - 1]);
    }

    /** Il percentile "nearest rank": il valore che ha sotto di sé almeno p richieste su 100. */
    static long percentile(long[] ordinati, int p) {
        var posizione = (int) Math.ceil(p / 100.0 * ordinati.length) - 1;
        return ordinati[Math.max(posizione, 0)];
    }
}
