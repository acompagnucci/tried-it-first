#!/bin/sh
# Fa partire da zero gli ambienti di un authorizer: cambiare la configurazione della funzione
# chiude quelli caldi. Con SnapStart serve anche una versione nuova, con il suo snapshot.
set -eu

cd "$(dirname "$0")"
. ./comune.sh

case ${1:-} in
    lambda) funzione=$LAMBDA ;;
    snapstart) funzione=$SNAPSTART ;;
    *) echo "Uso: $0 lambda|snapstart" >&2; exit 2 ;;
esac

variabili=$(aws lambda get-function-configuration --function-name "$funzione" \
    --query Environment.Variables --output json \
    | jq -c --arg giro "$(date +%s)" '{Variables: (. + {GIRO: $giro})}')
aws lambda update-function-configuration --function-name "$funzione" \
    --environment "$variabili" > /dev/null
aws lambda wait function-updated-v2 --function-name "$funzione"

if [ "$funzione" = "$SNAPSTART" ]; then
    versione=$(aws lambda publish-version --function-name "$funzione" --query Version --output text)
    aws lambda wait published-version-active --function-name "$funzione:$versione"
    aws lambda update-alias --function-name "$funzione" --name attivo \
        --function-version "$versione" > /dev/null
fi
