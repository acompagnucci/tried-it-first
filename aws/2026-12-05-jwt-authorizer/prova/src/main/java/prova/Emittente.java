package prova;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.PrivateKey;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Firma i token come farebbe l'identity provider, con il solo JDK. */
final class Emittente {

    static final String SCOPE = "spedizioni:lettura";
    private static final Duration DURATA = Duration.ofMinutes(15);
    private static final Base64.Encoder BASE64 = Base64.getUrlEncoder().withoutPadding();

    private final String issuer;
    private final String audience;
    private final PrivateKey chiave;
    private final byte[] jwks;

    Emittente(String issuer, String audience, PrivateKey chiave, byte[] jwks) {
        this.issuer = issuer;
        this.audience = audience;
        this.chiave = chiave;
        this.jwks = jwks.clone();
    }

    /** ISSUER, AUDIENCE, CHIAVE e JWKS arrivano dall'ambiente: li passa comune.sh. */
    static Emittente dallAmbiente() throws IOException, GeneralSecurityException {
        return new Emittente(ambiente("ISSUER"), ambiente("AUDIENCE"),
                Chiavi.privata(Path.of(ambiente("CHIAVE"))), Files.readAllBytes(Path.of(ambiente("JWKS"))));
    }

    static String ambiente(String nome) {
        var valore = System.getenv(nome);
        if (valore == null || valore.isBlank()) {
            throw new IllegalStateException("Manca la variabile " + nome);
        }
        return valore;
    }

    /** Il JWKS pubblicato, cioè quello che chiunque può scaricare. */
    byte[] jwks() {
        return jwks.clone();
    }

    /** I claim di un token valido; ogni token ha il suo jti, quindi due token non sono mai uguali. */
    Map<String, Object> claim(String utente) {
        var adesso = Instant.now().getEpochSecond();
        var claim = new LinkedHashMap<String, Object>();
        claim.put("iss", issuer);
        claim.put("aud", audience);
        claim.put("sub", utente);
        claim.put("scope", SCOPE);
        claim.put("iat", adesso);
        claim.put("exp", adesso + DURATA.toSeconds());
        claim.put("jti", UUID.randomUUID().toString());
        return claim;
    }

    String valido(String utente) {
        return firma(claim(utente));
    }

    String firma(Map<String, Object> claim) {
        return firma(claim, chiave);
    }

    String firma(Map<String, Object> claim, PrivateKey chiaveDiFirma) {
        var daFirmare = parte(Map.of("alg", "RS256", "typ", "JWT", "kid", Chiavi.KID)) + "." + parte(claim);
        try {
            var firma = Signature.getInstance("SHA256withRSA");
            firma.initSign(chiaveDiFirma);
            firma.update(daFirmare.getBytes(UTF_8));
            return daFirmare + "." + BASE64.encodeToString(firma.sign());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Firma non riuscita", e);
        }
    }

    /** Il vecchio attacco: alg HS256, e come segreto la chiave pubblica che chiunque scarica. */
    String hmacConLaChiavePubblica(Map<String, Object> claim) {
        var daFirmare = parte(Map.of("alg", "HS256", "typ", "JWT", "kid", Chiavi.KID)) + "." + parte(claim);
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(jwks, "HmacSHA256"));
            return daFirmare + "." + BASE64.encodeToString(mac.doFinal(daFirmare.getBytes(UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC non riuscito", e);
        }
    }

    String senzaFirma(Map<String, Object> claim) {
        return parte(Map.of("alg", "none", "typ", "JWT")) + "." + parte(claim) + ".";
    }

    static String parte(Map<String, Object> json) {
        return BASE64.encodeToString(Json.scrivi(json).getBytes(UTF_8));
    }
}
