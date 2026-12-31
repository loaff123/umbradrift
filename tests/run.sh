#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs >dist/core.json
python3 -B tests/reference.py >dist/oracle.json
cat dist/oracle.json
node cli.mjs --example >dist/example.json
node cli.mjs dist/example.json >dist/report.json
node cli.mjs --verify dist/report.json
node cli.mjs --csv dist/example.json >dist/spans.csv
node cli.mjs --real >dist/real.json
node cli.mjs dist/real.json >dist/centre.json
node cli.mjs --verify dist/centre.json
if [ "${BENCH:-0}" = 1 ];then
  python3 -B tests/baseline.py >dist/baseline.json
  node tests/bench.mjs >dist/bench.json
  node -e 'const {p95ms,peakMiB}=require("./dist/bench.json"),{summary,graze}=require("./dist/baseline.json");console.log({summary,graze,p95ms,peakMiB})'
fi
if [ "${BROWSER:-0}" = 1 ];then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
