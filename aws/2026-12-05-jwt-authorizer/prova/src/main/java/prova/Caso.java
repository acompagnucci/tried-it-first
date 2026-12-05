package prova;

import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.Optional;
import java.util.function.Function;

/** I token della prova 1: uno valido e i modi in cui un token può essere sbagliato. */
enum Caso {

    VALIDO("token valido", emittente -> bearer(emittente.valido("utente-1"))),
    SENZA_BEARER("token valido, senza \"Bearer\"", emittente ->
            Optional.of(emittente.valido("utente-1"))),
    SENZA_HEADER("nessun header Authorization", emittente -> Optional.empty()),
    NON_UN_JWT("\"Bearer ciao\"", emittente -> Optional.of("Bearer ciao")),
    SCADUTO("scaduto da 10 minuti", emittente -> {
        var claim = emittente.claim("utente-1");
        var adesso = Instant.now().getEpochSecond();
        claim.put("iat", adesso - Caso.DIECI_MINUTI - Caso.QUINDICI_MINUTI);
        claim.put("exp", adesso - Caso.DIECI_MINUTI);
        return bearer(emittente.firma(claim));
    }),
    NON_ANCORA_VALIDO("nbf tra 10 minuti", emittente -> {
        var claim = emittente.claim("utente-1");
        claim.put("nbf", Instant.now().getEpochSecond() + Caso.DIECI_MINUTI);
        return bearer(emittente.firma(claim));
    }),
    AUDIENCE_SBAGLIATA("aud di un'altra API", emittente -> {
        var claim = emittente.claim("utente-1");
        claim.put("aud", "api://fatture");
        return bearer(emittente.firma(claim));
    }),
    ISSUER_SBAGLIATO("iss di un altro identity provider", emittente -> {
        var claim = emittente.claim("utente-1");
        claim.put("iss", "https://login.example.com");
        return bearer(emittente.firma(claim));
    }),
    ALTRA_CHIAVE("firmato con un'altra chiave, stesso kid", emittente -> {
        try {
            return bearer(emittente.firma(emittente.claim("utente-1"), Chiavi.nuovaCoppia().getPrivate()));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }),
    PAYLOAD_CAMBIATO("sub cambiato dopo la firma", emittente -> {
        var parti = emittente.valido("utente-1").split("\\.");
        var claim = emittente.claim("admin");
        return bearer(parti[0] + "." + Emittente.parte(claim) + "." + parti[2]);
    }),
    ALG_NONE("alg none, senza firma", emittente ->
            bearer(emittente.senzaFirma(emittente.claim("utente-1")))),
    HS256("alg HS256 con la chiave pubblica come segreto", emittente ->
            bearer(emittente.hmacConLaChiavePubblica(emittente.claim("utente-1")))),
    SENZA_SCOPE("valido, ma senza lo scope", emittente -> {
        var claim = emittente.claim("utente-1");
        claim.remove("scope");
        return bearer(emittente.firma(claim));
    });

    /** Qualificate con Caso. nelle costanti qui sopra: dichiarate dopo, non si leggono per nome semplice. */
    // Le costanti dell'enum le vedono solo qualificate: sono dichiarate dopo di loro.
    private static final long DIECI_MINUTI = 600;
    private static final long QUINDICI_MINUTI = 900;

    private final String descrizione;
    private final Function<Emittente, Optional<String>> authorization;

    Caso(String descrizione, Function<Emittente, Optional<String>> authorization) {
        this.descrizione = descrizione;
        this.authorization = authorization;
    }

    String descrizione() {
        return descrizione;
    }

    Optional<String> authorization(Emittente emittente) {
        return authorization.apply(emittente);
    }

    private static Optional<String> bearer(String token) {
        return Optional.of("Bearer " + token);
    }
}
