set -e
mkdir -p sal
curl -fsSL --retry 4 -o co.osm.pbf https://download.geofabrik.de/south-america/colombia-latest.osm.pbf
# relaciones de rutas con sus vías y paradas
osmium tags-filter co.osm.pbf r/route=bus,share_taxi,minibus,trolleybus,tram,subway,light_rail,train,ferry,aerialway,funicular,railway r/route_master r/public_transport n/public_transport n/highway=bus_stop n/amenity=bus_station,ferry_terminal n/aerialway=station n/railway=station,halt,tram_stop w/public_transport w/amenity=bus_station w/aerialway=gondola,cable_car -o sal/transporte.osm.pbf
ls -lh sal
python3 abiertos.py
tar czf sal/abiertos.tgz -C sal abiertos; rm -r sal/abiertos
