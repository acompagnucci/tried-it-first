#!/bin/sh
# Rifà la parte di ogni file di prove/ che viene da AWS: la metrica Latency di API Gateway e,
# per gli authorizer Lambda, le righe REPORT e i throttle. Le finestre sono in prove/finestre.txt.
set -eu

cd "$(dirname "$0")"
. ./comune.sh

while read -r file percorso inizio fine; do
    client=$(sed '/^Latency di API Gateway/,$d' "$file")
    {
        printf '%s\n\n' "$client"
        java_della_prova Misure latenza "$API" "$percorso" "$inizio" "$fine" < /dev/null
        case $percorso in
            lambda) java_della_prova Misure lambda "$LAMBDA" "$inizio" "$fine" < /dev/null ;;
            snapstart) java_della_prova Misure lambda "$SNAPSTART" "$inizio" "$fine" < /dev/null ;;
        esac
    } > "$file.nuovo"
    mv "$file.nuovo" "$file"
done < prove/finestre.txt
