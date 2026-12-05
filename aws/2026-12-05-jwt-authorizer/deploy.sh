#!/bin/sh
set -eu

cd "$(dirname "$0")"
. ./comune.sh

./compila.sh
if [ ! -f chiave.pem ]; then
    nel_container java -cp prova/target/prova.jar prova.Chiavi chiave.pem jwks.json
fi
codice=$(bucket_del_codice)
echo "Account $(account), regione $AWS_REGION"
if ! aws s3api head-bucket --bucket "$codice" 2> /dev/null; then
    aws s3 mb "s3://$codice"
fi
aws cloudformation package --template-file template.yaml \
    --s3-bucket "$codice" --output-template-file pacchetto.yaml > /dev/null
aws cloudformation deploy --stack-name "$STACK" --template-file pacchetto.yaml \
    --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND \
    --parameter-overrides "Jwks=$(cat jwks.json)" "Audience=$AUDIENCE"
echo "API: $(output_dello_stack Url)"
