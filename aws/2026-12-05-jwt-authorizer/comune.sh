#!/bin/sh

export AWS_REGION="${AWS_REGION:-eu-west-1}"
export AWS_PAGER=""

STACK=tried-it-first-jwt
IMMAGINE=maven:3.10.0-amazoncorretto-21
API=tried-it-first-spedizioni
AUDIENCE=api://spedizioni
LAMBDA=tried-it-first-autorizzatore
SNAPSTART=tried-it-first-autorizzatore-snapstart

account() (
    aws sts get-caller-identity --query Account --output text
)

bucket_del_codice() (
    echo "$STACK-codice-$(account)-$AWS_REGION"
)

output_dello_stack() (
    aws cloudformation describe-stacks --stack-name "$STACK" \
        --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
)

nel_container() {
    docker run --rm -v "$PWD:/lavoro" -v "$HOME/.m2:/root/.m2" -w /lavoro "$IMMAGINE" "$@"
}

java_della_prova() (
    classe=$1
    shift
    eval "$(aws configure export-credentials --format env)"
    docker run --rm -v "$PWD:/lavoro" -w /lavoro \
        -e AWS_REGION -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_SESSION_TOKEN \
        -e URL="$(output_dello_stack Url)" -e ISSUER="$(output_dello_stack Issuer)" \
        -e AUDIENCE="$AUDIENCE" -e CHIAVE=chiave.pem -e JWKS=jwks.json \
        "$IMMAGINE" java -cp prova/target/prova.jar "prova.$classe" "$@"
)
