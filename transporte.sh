set -e
mkdir -p sal
python3 despachos.py
tar czf sal/despachos.tgz -C sal abiertos; rm -r sal/abiertos
