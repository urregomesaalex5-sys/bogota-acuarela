mkdir -p sal
A=https://servicios.siur.com.co/buscarutas/api
for u in "lineas_en_servicio.php" "buses_proximos_a_llegar.php?parada=500800" "buses.php?linea=T31" "paradas_con_buses_proximos_a_llegar.php?latitud=3.4516&longitud=-76.532&radio=300"; do echo "BIEN ## $u"; curl -sS -m 30 -D h.txt "$A/$u" | head -c 900 | sed 's/^/BIEN /'; echo; grep -iE "^HTTP|access-control|cache|content-type" h.txt | sed 's/^/BIEN /'; done
echo "BIEN ## pagina"; curl -sSL -m 30 https://servicios.siur.com.co/buscarutas/ | grep -iE "t[eé]rmino|condicion|uso|licen|copyright|©|derechos" | head -10 | cut -c1-400 | sed 's/^/BIEN /'
curl -sS -m 30 https://servicios.siur.com.co/robots.txt | head -8 | sed 's/^/BIEN robots /'
date > sal/prueba.txt
