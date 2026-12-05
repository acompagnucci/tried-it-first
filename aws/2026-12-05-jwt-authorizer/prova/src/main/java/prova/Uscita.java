package prova;

import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** L'output della prova, sempre in UTF-8 e con i numeri all'italiana. */
final class Uscita {

    static final PrintStream OUT = new PrintStream(System.out, true, StandardCharsets.UTF_8);

    private Uscita() {
    }

    static void riga(String etichetta, long valore) {
        OUT.printf(Locale.ITALY, "%-44s %,d%n", etichetta, valore);
    }
}
