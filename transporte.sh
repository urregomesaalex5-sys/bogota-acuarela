set -e
mkdir -p sal
python3 abiertos2.py
tar czf sal/abiertos2.tgz -C sal abiertos; rm -r sal/abiertos; ls -lh sal
