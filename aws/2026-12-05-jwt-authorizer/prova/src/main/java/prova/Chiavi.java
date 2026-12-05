package prova;

import java.io.IOException;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/** Genera la chiave RSA dell'emittente: la privata resta qui, la pubblica va nel JWKS. */
public final class Chiavi {

    static final String KID = "spedizioni-1";
    private static final int BIT = 2048;
    private static final int CARATTERI_PER_RIGA = 64;
    private static final String INIZIO = "-----BEGIN PRIVATE KEY-----";
    private static final String FINE = "-----END PRIVATE KEY-----";

    private Chiavi() {
    }

    public static void main(String[] args) throws IOException, GeneralSecurityException {
        if (args.length != 2) {
            throw new IllegalArgumentException("uso: Chiavi chiave.pem jwks.json");
        }
        var coppia = nuovaCoppia();
        var base64 = Base64.getMimeEncoder(CARATTERI_PER_RIGA, "\n".getBytes(StandardCharsets.US_ASCII))
                .encodeToString(coppia.getPrivate().getEncoded());
        var pem = INIZIO + "\n" + base64 + "\n" + FINE + "\n";
        Files.writeString(Path.of(args[0]), pem);
        Files.writeString(Path.of(args[1]), jwks((RSAPublicKey) coppia.getPublic()) + "\n");
    }

    static KeyPair nuovaCoppia() throws GeneralSecurityException {
        var generatore = KeyPairGenerator.getInstance("RSA");
        generatore.initialize(BIT);
        return generatore.generateKeyPair();
    }

    static PrivateKey privata(Path pem) throws IOException, GeneralSecurityException {
        var base64 = Files.readString(pem).replace(INIZIO, "").replace(FINE, "").replaceAll("\\s", "");
        return KeyFactory.getInstance("RSA")
                .generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(base64)));
    }

    private static String jwks(RSAPublicKey pubblica) {
        return Json.scrivi(Map.of("keys", List.of(Map.of(
                "kty", "RSA",
                "kid", KID,
                "use", "sig",
                "alg", "RS256",
                "n", base64Url(pubblica.getModulus()),
                "e", base64Url(pubblica.getPublicExponent())))));
    }

    /** I numeri del JWK sono senza segno: il byte a zero che BigInteger mette davanti va tolto. */
    private static String base64Url(BigInteger numero) {
        var byteDelNumero = numero.toByteArray();
        if (byteDelNumero.length > 1 && byteDelNumero[0] == 0) {
            byteDelNumero = Arrays.copyOfRange(byteDelNumero, 1, byteDelNumero.length);
        }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(byteDelNumero);
    }
}
