#!/bin/sh
set -eu

cd "$(dirname "$0")"
. ./comune.sh

nel_container mvn -q -B clean package
