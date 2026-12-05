# La prima richiesta in 66 ms invece di 1.671: il JWT authorizer nativo di API Gateway

Dal 17 novembre 2026 una REST API di API Gateway controlla da sola i JWT di qualsiasi identity provider OIDC: firma, issuer, audience, scadenza e scope. Prima, per un token che non veniva da Cognito, serviva un Lambda authorizer. Ho messo la stessa API dietro tre authorizer: il Lambda authorizer in Java che abbiamo scritto tutti, lo stesso con SnapStart e il JWT authorizer nativo. Ho guardato quattro cose: se rifiutano gli stessi token, il cold start della prima richiesta, 1.000 richieste da 100 utenti e un burst di 200 richieste partite insieme.

## Cosa c'è nella cartella

- `autorizzatore/`: il Lambda authorizer, Java 21 con nimbus-jose-jwt. Un solo file, `Autorizzatore.java`.
- `prova/`: il client della prova. `Chiavi` genera la chiave dell'identity provider, `Emittente` firma i token con il solo JDK, `Prova` manda le richieste, `Misure` legge le metriche di API Gateway e i log delle Lambda, `Token` stampa un token valido da usare con curl.
- `template.yaml`: l'identity provider, le due Lambda e l'API delle spedizioni con i tre authorizer.
- `deploy.sh`, `elimina.sh`: creano e cancellano lo stack e il bucket del codice.
- `prova.sh`: tutti i run, con l'output in `prove/`. `misure.sh` rifà la parte che viene da AWS, `a-freddo.sh` forza il cold start di un authorizer.
- `comune.sh`, `compila.sh`: nomi comuni, e Java e Maven lanciati in Docker.
- `controlla-emulatore.sh`, `emulatore/`: il controllo per farla girare su AWS Emulator, nell'appendice in fondo.
- `prove/`: gli output dei miei run.

## Come funziona la prova

Il JWT authorizer nativo vuole un issuer vero: un URL https pubblico con il documento di discovery OIDC (`/.well-known/openid-configuration`), da cui legge l'indirizzo delle chiavi. Per non dipendere da un identity provider esterno, l'issuer è una seconda REST API, `tried-it-first-emittente`, con due integrazioni mock: il documento di discovery e il JWKS con la chiave pubblica. La chiave privata la genera `deploy.sh` in `chiave.pem`, resta sul vostro computer, e i token li firma `Emittente` con `java.security.Signature`.

L'API delle spedizioni ha la stessa integrazione mock su quattro path, così il tempo che cambia è solo quello dell'authorizer:

| Path | Authorizer |
|---|---|
| `/lambda/spedizioni` | Lambda authorizer di tipo TOKEN, Java 21 arm64, 1.024 MB, cache dei risultati di 300 secondi |
| `/snapstart/spedizioni` | lo stesso jar, con SnapStart e l'alias `attivo` |
| `/nativo/spedizioni` | JWT authorizer nativo, scope `spedizioni:lettura` sul metodo |
| `/senza/spedizioni` | nessuno: il client lo usa per aprire le connessioni prima di misurare |

Il Lambda authorizer fa quello che fa il nativo: legge il token con o senza `Bearer`, controlla firma RS256, `iss`, `aud`, `exp` e `nbf`, e risponde 401 se il token non va, 403 se manca lo scope. Le chiavi le scarica all'avvio.

Le quattro prove:

1. **I token sbagliati**: 13 token, uno valido e dodici sbagliati in modi diversi, sui tre path.
2. **Cold start**: tre giri per authorizer. Prima di ogni giro `a-freddo.sh` cambia una variabile d'ambiente della funzione, così Lambda butta giù gli execution environment caldi; con SnapStart pubblica anche una versione nuova, con il suo snapshot. Poi una richiesta sola.
3. **Load test**: 1.000 richieste da 100 utenti, 10 alla volta, subito dopo i giri di cold start.
4. **Burst**: 200 richieste partite insieme, da cold start, ognuna con il token di un utente diverso.

I tempi vengono da tre posti: il client, sul mio Mac a Roma; la metrica `Latency` di API Gateway, per metodo, che va da quando API Gateway riceve la richiesta a quando risponde; le righe `REPORT` delle Lambda. Ogni run parte all'inizio di un minuto, perché la metrica arriva a minuti interi.

## Requisiti

- Docker: Java 21 e Maven girano nel container `maven:3.10.0-amazoncorretto-21`, quindi sul computer non servono.
- AWS CLI v2 e jq.
- Un account AWS in cui potete creare stack CloudFormation con API Gateway, Lambda, IAM, S3 e CloudWatch Logs.

Io ho usato un Mac con Apple silicon, macOS 27.2, Docker 29.9.3, AWS CLI 2.39.5 e la regione eu-west-1 (Irlanda): a Milano, il 5 dicembre, CloudFormation non conosceva ancora la proprietà del JWT authorizer (vedi sotto). La regione si cambia con `AWS_REGION`. Su Linux e Windows non l'ho provato.

## Rifare la prova

```sh
./deploy.sh
./prova.sh
```

`deploy.sh` compila i due jar, genera la chiave se non c'è, crea il bucket del codice e lo stack `tried-it-first-jwt`. `prova.sh` fa tutti i run, aspetta 4 minuti che arrivino metriche e log e li aggiunge ai file di `prove/`. A me ci ha messo circa 25 minuti. Il numero di giri, richieste e utenti si cambia con le variabili in cima allo script (`RAFFICA=50 ./prova.sh`).

Per chiamare l'API a mano:

```sh
. ./comune.sh
token=$(java_della_prova Token utente-7)
curl -H "Authorization: Bearer $token" "$(output_dello_stack Url)/nativo/spedizioni"
```

Risponde `{"utente": "utente-7", "spedizioni": ["SP-1042", "SP-1043"]}`: il JWT authorizer passa i claim all'integrazione in `$context.authorizer.claims`.

## Risultati

Le ho fatte il 5 dicembre 2026 in eu-west-1, su un account con la concurrency di Lambda limitata a 10.

### Prova 1: i token sbagliati

I tre authorizer rispondono allo stesso modo su tutti e 13 i token (`prove/01-token.txt`):

| Token | Lambda | SnapStart | JWT |
|---|---|---|---|
| valido | 200 | 200 | 200 |
| valido, senza `Bearer` | 200 | 200 | 200 |
| nessun header `Authorization` | 401 | 401 | 401 |
| `Bearer ciao` | 401 | 401 | 401 |
| scaduto da 10 minuti | 401 | 401 | 401 |
| `nbf` tra 10 minuti | 401 | 401 | 401 |
| `aud` di un'altra API | 401 | 401 | 401 |
| `iss` di un altro identity provider | 401 | 401 | 401 |
| firmato con un'altra chiave, stesso `kid` | 401 | 401 | 401 |
| `sub` cambiato dopo la firma | 401 | 401 | 401 |
| `alg: none`, senza firma | 401 | 401 | 401 |
| `alg: HS256`, con la chiave pubblica come segreto | 401 | 401 | 401 |
| valido, ma senza lo scope | 403 | 403 | 403 |

Il penultimo è il vecchio attacco di confusione dell'algoritmo: il JWT authorizer accetta solo gli algoritmi asimmetrici che gli dite, e HS256 non è tra quelli che si possono dare.

### Prova 2: il cold start della prima richiesta

| Giro | Lambda | SnapStart | JWT |
|---|---|---|---|
| 1 | 1.671 ms (init 1.420) | 741 ms (restore 414) | 66 ms |
| 2 | 1.310 ms (init 1.067) | 913 ms (restore 568) | 63 ms |
| 3 | 1.590 ms (init 1.364) | 822 ms (restore 480) | 63 ms |

Sono i tempi dal client; tra parentesi l'Init Duration o la Restore Duration della riga `REPORT`. Dentro API Gateway la richiesta con il JWT authorizer ha preso 16, 13 e 12 ms: il resto è la rete da Roma all'Irlanda. Il JWT authorizer non ha un ambiente da far partire, quindi per lui "cold start" vuol dire solo la prima richiesta del giro.

Con SnapStart, oltre al restore, la prima invocazione dopo il restore è durata 184-189 ms invece dei 3 ms di un'invocazione calda. La mia ipotesi è che nimbus-jose-jwt riscarichi le chiavi, perché la sua cache dura 5 minuti e lo snapshot era più vecchio, e che il JIT non abbia ancora compilato niente; non l'ho misurato.

### Prova 3: 1.000 richieste da 100 utenti, 10 alla volta

| Authorizer | Latency in API Gateway, mediana | 99 su 100 entro | Massimo | Invocazioni dell'authorizer |
|---|---|---|---|---|
| Lambda | 3 ms | 80 ms | 1.464 ms | 100, 8 cold start |
| SnapStart | 3 ms | 93 ms | 1.064 ms | 100, 8 cold start |
| JWT | 2 ms | 17 ms | 264 ms | nessuna |

Con la cache di 300 secondi il Lambda authorizer parte una volta per utente: 100 invocazioni su 1.000 richieste. Le altre 900 le risolve API Gateway con la policy in cache, ed è per questo che la mediana è quasi uguale. La differenza sta nella coda: per servire 10 richieste insieme sono partiti 8 execution environment nuovi, e quelle richieste hanno aspettato il cold start. Il JWT authorizer non ha una cache dei risultati da configurare (`AuthorizerResultTtlInSeconds` non vale per il tipo `JWT`) e controlla il token a ogni richiesta, in 2 ms di mediana. La richiesta da 264 ms è una sola su 1.000, e non so cosa l'abbia rallentata.

### Prova 4: burst di 200 richieste, da 200 utenti

| Authorizer | Risposte 200 | Risposte 500 | Throttle della Lambda | Latency in API Gateway, 99 su 100 entro |
|---|---|---|---|---|
| Lambda | 10 | 190 | 190 | 1.572 ms |
| SnapStart | 10 | 190 | 190 | 1.002 ms |
| JWT | 200 | 0 | - | 3 ms |

Sono partiti 10 execution environment, il limite del mio account, e le altre 190 invocazioni dell'authorizer sono state rifiutate: API Gateway in quel caso risponde 500. Con la concurrency standard di 1.000 le 200 richieste sarebbero passate, credo con fino a 200 cold start, ma non l'ho provato. Il punto però vale per qualsiasi limite: l'authorizer consuma la stessa concurrency delle Lambda che fanno il lavoro vero. Con il JWT authorizer le 200 richieste sono passate tutte, e la più lenta è stata 3 ms dentro API Gateway. Dal client la mediana è 427 ms, perché il mio Mac apre 200 connessioni TLS insieme verso l'Irlanda.

## Quando conviene

Quando il token viene da un identity provider OIDC (Keycloak, Entra ID, Auth0, Okta, Cognito) e il controllo è quello standard: firma, issuer, audience, scadenza, scope. Esce una Lambda dall'hot path di ogni richiesta, e con lei il cold start e il posto che occupava nella concurrency dell'account. Qui 113 righe di Java e un pom sono diventate le 13 righe dell'authorizer nel template.

Il Lambda authorizer serve ancora quando la decisione dipende da altro: una lista di revoca, un database dei permessi, claim annidati o array (il JWT authorizer controlla solo claim di primo livello, stringhe, con un valore atteso), o un token che non è un JWT.

## Cose che ho trovato per strada

- **In eu-south-1, Milano, CloudFormation non conosce ancora `JwtConfiguration`.** Il 5 dicembre lo schema di `AWS::ApiGateway::Authorizer` in eu-south-1 non aveva la proprietà; in eu-west-1 e us-east-1 sì. Si vede con `aws cloudformation describe-type --type RESOURCE --type-name AWS::ApiGateway::Authorizer --query Schema`.
- `sam validate --lint` (SAM CLI 1.174.1) segnala `E3002` su `JwtConfiguration`, perché cfn-lint non conosce ancora la proprietà. CloudFormation in eu-west-1 il template lo accetta.
- La AWS CLI 2.39.5 non ha `--jwt-configuration` in `create-authorizer`, e `get-authorizers` mostra `jwtConfiguration: null` anche se c'è. La 2.43.3 li conosce.
- Il JWT authorizer trova le chiavi solo dal documento di discovery: l'issuer deve essere un URL https pubblico, e deve coincidere con il claim `iss` carattere per carattere.
- Un Lambda authorizer di tipo TOKEN fa rispondere 401 solo se esce con un errore il cui messaggio è esattamente `Unauthorized`; una policy `Deny` dà 403.
- Con SnapStart, nei log oltre alla riga `REPORT` c'è una riga `RESTORE_REPORT` per ogni restore: chi conta le invocazioni dalle righe che contengono `REPORT` ne trova di più.
- Nel primo giro di cold start del Lambda authorizer la metrica `Latency` di quel minuto conta 14 richieste, mentre i log della Lambda ne hanno una sola. Sembrano le 13 richieste della prova 1 sul path `/lambda`, finite pochi secondi prima; per questo nella prova 2 uso il tempo dal client.
- Per la metrica `Latency` per metodo basta attivare `MetricsEnabled` nello stage. Non serve il ruolo CloudWatch a livello di account, che invece servirebbe per gli access log.

## Costi

Si pagano le chiamate alla REST API, le invocazioni e la durata delle Lambda authorizer, la cache degli snapshot SnapStart e i log. Il 5 dicembre nel listino di API Gateway non c'era una voce per il JWT authorizer.

Per farsi un'idea, in eu-west-1, dai numeri della prova 3: le 100 invocazioni del Lambda authorizer hanno avuto 10.134 ms fatturati a 1 GB, cioè circa 16 centesimi di dollaro per milione di richieste all'API, mentre la REST API costa 3 dollari e 50 per milione. Con SnapStart la durata fatturata è stata 4.424 ms, ma la cache dello snapshot costa circa 4 dollari al mese per ogni versione attiva da 1 GB. Il costo dipende molto da quante richieste trovano la policy in cache: qui erano 9 su 10.

## Pulizia

```sh
./elimina.sh
```

Cancella lo stack, con API, Lambda, versioni e log, e il bucket del codice. In locale restano `chiave.pem` e `jwks.json`, l'immagine Docker di Maven e le dipendenze scaricate in `~/.m2`.

## Appendice: in locale con AWS Emulator

Per ora questa prova in locale non gira. Il 5 dicembre ho provato con [AWS Emulator](https://docs.aws.amazon.com/emulator) 1.0.1046 e si ferma su due cose:

- **Il Lambda authorizer in Java.** L'emulatore crea una funzione `java21`, ma quando la chiami risponde `The runtime java21 is not supported by this emulator, which runs the Python and node runtimes.`
- **Il JWT authorizer.** L'emulatore lo accetta e lo crea, ma ogni richiesta che passa da lui riceve 500, con il token valido e senza header. La stessa integrazione mock senza authorizer risponde 200. Al posto di leggere il documento di discovery, l'emulatore mette come `jwksUri` l'issuer seguito da `/.well-known/jwks.json`.

Per vedere se con una versione più nuova le cose sono cambiate:

```sh
./controlla-emulatore.sh
```

Lo script costruisce l'immagine dell'emulatore con l'ultima versione (il `Dockerfile` in `emulatore/` è quello della documentazione di AWS) e la avvia sulla porta 9297. Per i comandi usa l'immagine `amazon/aws-cli`, perché una CLI installata da qualche settimana non conosce ancora `--jwt-configuration`. Crea un Lambda authorizer `java21` e lo invoca, poi crea l'identity provider e l'API con il JWT authorizer, come nel template, e la chiama con un token valido, senza token e senza authorizer. Alla fine ferma l'emulatore, e con lui sparisce tutto quello che ci aveva creato. Il risultato lo scrive anche in `prove/emulatore.txt`; il mio è quello sopra.

Sull'emulatore le API si chiamano su `https://127.0.0.1:9297/<stage>/...` con l'header `Host: <id>.execute-api.us-east-1.amazonaws.com`. Le immagini `aws-emulator` e `amazon/aws-cli` restano in Docker, e si tolgono con `docker image rm`.
