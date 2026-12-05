#!/bin/sh
# Tutte le corse della prova, con l'output in prove/. A me ci ha messo circa 25 minuti.
set -eu

cd "$(dirname "$0")"
. ./comune.sh

GIRI_A_FREDDO=${GIRI_A_FREDDO:-3}
RICHIESTE=${RICHIESTE:-1000}
UTENTI=${UTENTI:-100}
PARALLELE=${PARALLELE:-10}
RAFFICA=${RAFFICA:-200}
ATTESA_METRICHE=240
FINESTRE=prove/finestre.txt

# La metrica Latency arriva a minuti interi: ogni corsa parte in un minuto tutto suo.
al_prossimo_minuto() {
    sleep $((61 - $(date +%s) % 60))
}

# corsa file percorso a-freddo comando...
corsa() (
    file=prove/$1
    percorso=$2
    freddo=$3
    shift 3
    if [ "$freddo" = si ] && [ "$percorso" != nativo ]; then
        ./a-freddo.sh "$percorso"
    fi
    al_prossimo_minuto
    inizio=$(date +%s)
    java_della_prova Prova "$@" >> "$file"
    fine=$(($(date +%s) + 5))
    echo "$file $percorso $inizio $fine" >> "$FINESTRE"
    echo >> "$file"
)

mkdir -p prove
rm -f prove/0*.txt "$FINESTRE"

echo "Prova 1: i token sbagliati"
java_della_prova Prova token > prove/01-token.txt

for percorso in lambda snapstart nativo; do
    echo "Prova 2 e 3: $percorso"
    giro=1
    while [ "$giro" -le "$GIRI_A_FREDDO" ]; do
        corsa "02-a-freddo-$percorso-giro-$giro.txt" "$percorso" si carico "$percorso" 1 1 1
        giro=$((giro + 1))
    done
    corsa "03-carico-$percorso.txt" "$percorso" no carico "$percorso" "$RICHIESTE" "$UTENTI" "$PARALLELE"
    echo "Prova 4: $percorso"
    corsa "04-raffica-$percorso.txt" "$percorso" si raffica "$percorso" "$RAFFICA"
done

echo "Aspetto $ATTESA_METRICHE secondi che arrivino le metriche e i log"
sleep "$ATTESA_METRICHE"
./misure.sh
echo "Fatto: i risultati sono in prove/"
