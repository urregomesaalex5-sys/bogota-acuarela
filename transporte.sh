set -e
mkdir -p sal
python3 barrios.py
tar czf sal/barrios.tgz -C sal abiertos; rm -r sal/abiertos
