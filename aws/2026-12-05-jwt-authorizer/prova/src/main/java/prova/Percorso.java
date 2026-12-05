package prova;

import java.util.Locale;

/** Le tre strade per la stessa risorsa, una per authorizer, più quella senza authorizer. */
enum Percorso {

    LAMBDA("/lambda/spedizioni", "Lambda authorizer"),
    SNAPSTART("/snapstart/spedizioni", "Lambda authorizer con SnapStart"),
    NATIVO("/nativo/spedizioni", "JWT authorizer"),
    SENZA("/senza/spedizioni", "senza authorizer");

    private final String risorsa;
    private final String nome;

    Percorso(String risorsa, String nome) {
        this.risorsa = risorsa;
        this.nome = nome;
    }

    String risorsa() {
        return risorsa;
    }

    String nome() {
        return nome;
    }

    static Percorso da(String testo) {
        return valueOf(testo.toUpperCase(Locale.ROOT));
    }
}
