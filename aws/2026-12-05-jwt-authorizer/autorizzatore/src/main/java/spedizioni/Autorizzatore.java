package spedizioni;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayCustomAuthorizerEvent;
import com.amazonaws.services.lambda.runtime.events.IamPolicyResponseV1;
import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.KeySourceException;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.BadJOSEException;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.proc.DefaultJWTClaimsVerifier;
import com.nimbusds.jwt.proc.DefaultJWTProcessor;
import java.net.MalformedURLException;
import java.net.URI;
import java.text.ParseException;
import java.util.List;
import java.util.Set;

/**
 * Lambda authorizer di tipo TOKEN: controlla il JWT come farà il JWT authorizer nativo.
 * Token mancante o non valido: 401. Token valido senza lo scope: 403.
 */
public final class Autorizzatore
        implements RequestHandler<APIGatewayCustomAuthorizerEvent, IamPolicyResponseV1> {

    private static final String BEARER = "bearer ";
    private static final String SCOPE = System.getenv("SCOPE");
    private static final DefaultJWTProcessor<SecurityContext> PROCESSORE = processore();

    static {
        scaricaLeChiavi();
    }

    @Override
    public IamPolicyResponseV1 handleRequest(APIGatewayCustomAuthorizerEvent evento,
            Context contesto) {
        var claims = verifica(token(evento.getAuthorizationToken()));
        var regola = scope(claims).contains(SCOPE)
                ? IamPolicyResponseV1.allowStatement(evento.getMethodArn())
                : IamPolicyResponseV1.denyStatement(evento.getMethodArn());
        return IamPolicyResponseV1.builder()
                .withPrincipalId(claims.getSubject())
                .withPolicyDocument(IamPolicyResponseV1.PolicyDocument.builder()
                        .withVersion(IamPolicyResponseV1.VERSION_2012_10_17)
                        .withStatement(List.of(regola))
                        .build())
                .build();
    }

    private static DefaultJWTProcessor<SecurityContext> processore() {
        try {
            var chiavi = JWKSourceBuilder
                    .create(URI.create(System.getenv("JWKS_URI")).toURL())
                    .build();
            var processore = new DefaultJWTProcessor<>();
            processore.setJWSKeySelector(new JWSVerificationKeySelector<>(JWSAlgorithm.RS256, chiavi));
            processore.setJWTClaimsSetVerifier(new DefaultJWTClaimsVerifier<>(
                    Set.of(System.getenv("AUDIENCE")),
                    new JWTClaimsSet.Builder().issuer(System.getenv("ISSUER")).build(),
                    Set.of("sub", "exp", "iat"),
                    Set.of()));
            return processore;
        } catch (MalformedURLException e) {
            throw new IllegalStateException("JWKS_URI non valido", e);
        }
    }

    /** Scarica le chiavi all'avvio, così la prima richiesta non le deve aspettare. */
    private static void scaricaLeChiavi() {
        try {
            PROCESSORE.getJWSKeySelector().selectJWSKeys(
                    new JWSHeader(JWSAlgorithm.RS256), null);
        } catch (KeySourceException e) {
            throw new IllegalStateException("Non riesco a scaricare le chiavi", e);
        }
    }

    private static String token(String header) {
        if (header == null || header.isBlank()) {
            throw nonAutorizzato();
        }
        return header.regionMatches(true, 0, BEARER, 0, BEARER.length())
                ? header.substring(BEARER.length()).trim()
                : header.trim();
    }

    private static JWTClaimsSet verifica(String token) {
        try {
            return PROCESSORE.process(token, null);
        } catch (ParseException | BadJOSEException | JOSEException e) {
            throw nonAutorizzato();
        }
    }

    private static List<String> scope(JWTClaimsSet claims) {
        try {
            var scope = claims.getStringClaim("scope");
            return scope == null ? List.of() : List.of(scope.split(" "));
        } catch (ParseException e) {
            return List.of();
        }
    }

    /** API Gateway risponde 401 solo se l'authorizer esce con questo messaggio esatto. */
    private static RuntimeException nonAutorizzato() {
        return new IllegalStateException("Unauthorized");
    }
}
