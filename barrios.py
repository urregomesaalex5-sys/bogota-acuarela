# nombres y centros de barrios (para ubicar los sitios que nombran los decretos)
import os;src=open('abiertos2.py').read();exec(src[:src.index("\nG='https")])
B={}
for c,n in [('villavicencio','Villavicencio'),('bucaramanga','Bucaramanga'),('santa-marta','Santa Marta'),('tunja','Tunja'),('zipaquira','Zipaquirá'),('yopal','Yopal'),('cucuta','Cúcuta'),('popayan','Popayán'),('neiva','Neiva'),('valledupar','Valledupar')]:
    L=[]
    for q in ('barrios','barrio','división barrios','comunas barrios'):
        try:d=js('https://www.arcgis.com/sharing/rest/search',{'q':f'{q} {n} type:"Feature Service"','num':40,'f':'json'})
        except Exception as e:print(c,e);continue
        for r in d.get('results',[]):
            if r.get('url') and r['id'] not in [x[0] for x in L]:L.append((r['id'],r['title'],r['owner'],r['url'],re.sub('<[^>]+>','',r.get('licenseInfo')or'')[:120]))
    O=[]
    for i,t,o,u,l in L[:25]:
        try:
            m=js(u,{'f':'json'},t=30)
            for y in m.get('layers',[])[:12]:
                if not re.search('barri|urban|sector|asent',y['name'],re.I):continue
                a=js(f"{u}/{y['id']}",{'f':'json'},t=30);f=[k['name'] for k in a.get('fields',[]) if k['type'].endswith('String')]
                d=js(f"{u}/{y['id']}/query",{'where':'1=1','outFields':','.join(f) or '*','returnCentroid':'true','returnGeometry':'true' if 'Point' in a.get('geometryType','') else 'false','outSR':4326,'f':'json','resultRecordCount':2000},t=60);z=d.get('features',[])
                if len(z)>15:O.append(dict(titulo=t,dueno=o,url=u,capa=y['name'],lic=l,campos=f,filas=[[list(v['attributes'].values()),v.get('centroid') or v.get('geometry')] for v in z]))
        except Exception as e:pass
    B[c]=O;print('BIEN',c,[(x['titulo'],x['dueno'],x['capa'],len(x['filas'])) for x in O],flush=True)
guarda('barrios.json',B)
