set -e
mkdir -p sal
curl -fsSL --retry 4 -o co.osm.pbf https://download.geofabrik.de/south-america/colombia-latest.osm.pbf; ls -lh co.osm.pbf
osmium fileinfo co.osm.pbf | grep -i timestamp || true
osmium tags-filter co.osm.pbf w/highway wr/building wr/natural wr/waterway wr/leisure wr/landuse wr/aeroway w/railway n/place n/amenity n/tourism wr/amenity wr/tourism wr/historic n/historic n/natural=tree,peak n/highway=crossing,traffic_signals wr/aerialway n/aerialway -o f.osm.pbf
python3 -c "
import json
for k,b in json.load(open('zonas.json')).items():print(k,','.join(map(str,[round(b[2]-.006,4),round(b[3]-.006,4),round(b[4]+.006,4),round(b[5]+.006,4)])))" > l.txt
while read k b; do osmium extract -s smart --bbox=$b f.osm.pbf -o sal/$k.osm.pbf; done < l.txt
#osmium tags-filter co.osm.pbf r/admin_level=2,4 w/highway=motorway,trunk,primary n/place=city,town w/natural=coastline w/waterway=river -o sal/colombia.osm.pbf
ls -lh sal
