package prova;

import java.io.IOException;
import java.security.GeneralSecurityException;

/** Stampa un token valido per l'utente richiesto, da usare con curl. */
public final class Token {

    private Token() {
    }

    public static void main(String[] args) throws IOException, GeneralSecurityException {
        if (args.length != 1) {
            throw new IllegalArgumentException("uso: Token utente");
        }
        Uscita.OUT.println(Emittente.dallAmbiente().valido(args[0]));
    }
}
