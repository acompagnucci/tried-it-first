#!/bin/sh
# Controlla se la prova può girare su AWS Emulator: un authorizer Lambda java21 e il JWT
# authorizer nativo, su un'API con risposte fisse. Il risultato va anche in prove/emulatore.txt.
set -eu

cd "$(dirname "$0")"
. ./comune.sh

EMULATORE=aws-emulator
PORTA=9297
CARTELLA="$HOME/.aws/emulator/$PORTA"
ATTESA_MASSIMA=30
# La AWS CLI installata potrebbe non conoscere ancora --jwt-configuration: uso l'ultima in Docker.
CLI=amazon/aws-cli:latest
REGIONE_EMULATORE=us-east-1

sull_emulatore() (
    docker run --rm --network "container:$EMULATORE" -e AWS_PAGER= \
        -v "$HOME/.aws/emulator:$HOME/.aws/emulator" -v "$PWD:/lavoro" -w /lavoro \
        -e AWS_CONFIG_FILE="$CARTELLA/config" \
        -e AWS_SHARED_CREDENTIALS_FILE="$CARTELLA/emulator_credentials" \
        "$CLI" "$@"
)

solo_errore() (
    sed -n 's/.*when calling the [A-Za-z]* operation\( ([^)]*)\)\{0,1\}: \(.*\)/\2/p'
)

avvia() {
    case "$(uname -m)" in
        arm64 | aarch64) architettura=aarch64 ;;
        *) architettura=x86_64 ;;
    esac
    docker build --quiet --pull --build-arg ARCHITETTURA="$architettura" -t "$EMULATORE" emulatore \
        > /dev/null
    mkdir -p "$HOME/.aws/emulator"
    docker run --detach --rm --name "$EMULATORE" -p "127.0.0.1:$PORTA:$PORTA" \
        -e HOME="$HOME" -v "$HOME/.aws/emulator:$HOME/.aws/emulator" \
        "$EMULATORE" -p "$PORTA" --telemetry off > /dev/null
    trap 'docker stop "$EMULATORE" > /dev/null' EXIT
    for _ in $(seq "$ATTESA_MASSIMA"); do
        if curl -sf --cacert "$CARTELLA/ca.pem" "https://127.0.0.1:$PORTA/__admin/health" > /dev/null; then
            return
        fi
        sleep 1
    done
    echo "L'emulatore non risponde dopo $ATTESA_MASSIMA secondi: docker logs $EMULATORE" >&2
    exit 1
}

# chiama api percorso [header]: stampa lo stato HTTP della GET
chiama() (
    api=$1
    percorso=$2
    shift 2
    curl -s -o /dev/null -w '%{http_code}' --cacert "$CARTELLA/ca.pem" \
        -H "Host: $api.execute-api.$REGIONE_EMULATORE.amazonaws.com" "$@" "https://127.0.0.1:$PORTA$percorso"
)

nuova_api() (
    sull_emulatore apigateway create-rest-api --name "$1" --query id --output text
)

radice() (
    sull_emulatore apigateway get-resources --rest-api-id "$1" --query 'items[0].id' --output text
)

risorsa() (
    sull_emulatore apigateway create-resource --rest-api-id "$1" --parent-id "$2" --path-part "$3" \
        --query id --output text
)

# risposta_fissa api risorsa json [opzioni di put-method]
risposta_fissa() (
    api=$1
    risorsa=$2
    risposta=$3
    shift 3
    sull_emulatore apigateway put-method --rest-api-id "$api" --resource-id "$risorsa" \
        --http-method GET "$@" > /dev/null
    sull_emulatore apigateway put-integration --rest-api-id "$api" --resource-id "$risorsa" \
        --http-method GET --type MOCK \
        --request-templates '{"application/json": "{\"statusCode\": 200}"}' > /dev/null
    sull_emulatore apigateway put-method-response --rest-api-id "$api" --resource-id "$risorsa" \
        --http-method GET --status-code 200 > /dev/null
    sull_emulatore apigateway put-integration-response --rest-api-id "$api" --resource-id "$risorsa" \
        --http-method GET --status-code 200 \
        --response-templates "{\"application/json\": $(printf '%s' "$risposta" | jq -Rs .)}" > /dev/null
)

lambda_java() (
    ruolo=$(sull_emulatore iam create-role --role-name tried-it-first-autorizzatore \
        --query Role.Arn --output text --assume-role-policy-document '{"Version": "2012-10-17",
            "Statement": [{"Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"},
            "Action": "sts:AssumeRole"}]}')
    sull_emulatore s3 mb s3://tried-it-first-codice > /dev/null
    sull_emulatore s3 cp --quiet autorizzatore/target/autorizzatore.jar \
        s3://tried-it-first-codice/autorizzatore.jar
    sull_emulatore lambda create-function --function-name tried-it-first-autorizzatore --runtime java21 \
        --role "$ruolo" --handler spedizioni.Autorizzatore::handleRequest \
        --code S3Bucket=tried-it-first-codice,S3Key=autorizzatore.jar > /dev/null
    sull_emulatore lambda wait function-active-v2 --function-name tried-it-first-autorizzatore
    echo "Lambda authorizer java21 con autorizzatore.jar, invocato:"
    if errore=$(sull_emulatore lambda invoke --function-name tried-it-first-autorizzatore \
        --cli-binary-format raw-in-base64-out --payload '{"type": "TOKEN", "authorizationToken": "ciao"}' \
        /dev/null 2>&1 > /dev/null); then
        echo "  risponde"
    else
        echo "  $(echo "$errore" | solo_errore)"
    fi
)

jwt_nativo() (
    emittente=$(nuova_api tried-it-first-emittente)
    well_known=$(risorsa "$emittente" "$(radice "$emittente")" .well-known)
    issuer="https://$emittente.execute-api.$REGIONE_EMULATORE.amazonaws.com/idp"
    risposta_fissa "$emittente" "$(risorsa "$emittente" "$well_known" openid-configuration)" \
        "{\"issuer\": \"$issuer\", \"jwks_uri\": \"$issuer/.well-known/jwks.json\"}" --authorization-type NONE
    risposta_fissa "$emittente" "$(risorsa "$emittente" "$well_known" jwks.json)" "$(cat jwks.json)" \
        --authorization-type NONE
    sull_emulatore apigateway create-deployment --rest-api-id "$emittente" --stage-name idp > /dev/null

    api=$(nuova_api tried-it-first-spedizioni)
    radice_api=$(radice "$api")
    nativo=$(sull_emulatore apigateway create-authorizer --rest-api-id "$api" --name nativo --type JWT \
        --identity-source method.request.header.Authorization --query id --output text \
        --jwt-configuration "{\"issuers\": [{\"issuer\": \"$issuer\", \"audiences\": [\"$AUDIENCE\"]}],
            \"defaultAlgorithms\": [\"RS256\"]}")
    risposta_fissa "$api" "$(risorsa "$api" "$radice_api" nativo)" '{"spedizioni": ["SP-1042"]}' \
        --authorization-type JWT --authorizer-id "$nativo" --authorization-scopes spedizioni:lettura
    risposta_fissa "$api" "$(risorsa "$api" "$radice_api" senza)" '{"spedizioni": ["SP-1042"]}' \
        --authorization-type NONE
    sull_emulatore apigateway create-deployment --rest-api-id "$api" --stage-name prova > /dev/null

    token=$(docker run --rm -v "$PWD:/lavoro" -w /lavoro -e ISSUER="$issuer" -e AUDIENCE="$AUDIENCE" \
        -e CHIAVE=chiave.pem -e JWKS=jwks.json "$IMMAGINE" \
        java -cp prova/target/prova.jar prova.Token utente-1)
    echo "JWT authorizer nativo, su un'API con risposta fissa:"
    echo "  token valido: $(chiama "$api" /prova/nativo -H "Authorization: Bearer $token")"
    echo "  nessun header Authorization: $(chiama "$api" /prova/nativo)"
    echo "  stessa risposta senza authorizer: $(chiama "$api" /prova/senza)"
)

if [ ! -f autorizzatore/target/autorizzatore.jar ] || [ ! -f prova/target/prova.jar ]; then
    ./compila.sh
fi
if [ ! -f chiave.pem ]; then
    nel_container java -cp prova/target/prova.jar prova.Chiavi chiave.pem jwks.json
fi
avvia
mkdir -p prove
{
    docker exec "$EMULATORE" aws-emulator --version | head -1
    lambda_java
    jwt_nativo
} | tee prove/emulatore.txt
