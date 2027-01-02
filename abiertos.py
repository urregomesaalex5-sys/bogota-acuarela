# Baja conjuntos de datos abiertos oficiales (con su licencia) y un catálogo de los que hay.
import json,urllib.request as U,urllib.parse as Q,os,re,time
os.makedirs('sal/abiertos',exist_ok=True);R=[]
def g(u,p=None,t=90):
    if p:u+=('&' if '?' in u else '?')+Q.urlencode(p)
    for i in range(3):
        try:return U.urlopen(U.Request(u,headers={'User-Agent':'bogota-acuarela/1.0 (github.com/urregomesaalex5-sys/bogota-acuarela)'}),timeout=t).read()
        except Exception as e:x=e;time.sleep(3)
    raise x
def js(*a,**k):return json.loads(g(*a,**k))
def guarda(n,d):open('sal/abiertos/'+n,'w').write(json.dumps(d,ensure_ascii=False))
def intenta(n,f):
    try:r=f();R.append([n,'bien',r]);print('BIEN',n,r,flush=True)
    except Exception as e:R.append([n,'falla',repr(e)[:200]]);print('FALLA',n,repr(e)[:200],flush=True)
def capa(n,u):
    def f():
        m=js(u,{'f':'json'});
        if 'error' in m:raise Exception(m['error'])
        F=[];k=0
        while 1:
            d=js(u+'/query',{'where':'1=1','outFields':'*','outSR':4326,'f':'geojson' if m.get('geometryType') else 'json','resultOffset':k,'resultRecordCount':1000})
            if 'error' in d:raise Exception(d['error'])
            a=d.get('features',[]);F+=a;k+=len(a)
            if not a or len(F)>400000 or not(d.get('exceededTransferLimit') or d.get('properties',{}).get('exceededTransferLimit') or len(a)>=1000):break
        guarda(n+'.json',dict(fuente=u,nombre=m.get('name'),derechos=m.get('copyrightText'),item=m.get('serviceItemId'),campos=[c['name'] for c in m.get('fields',[])],features=F));return len(F)
    return f
def servicio(n,u):
    try:m=js(u,{'f':'json'})
    except Exception as e:print('FALLA servicio',n,e);return
    it=m.get('serviceItemId')
    if it:intenta(n+' licencia',lambda:guarda(n+'-licencia.json',{k:v for k,v in js('https://www.arcgis.com/sharing/rest/content/items/'+it,{'f':'json'}).items() if k in('title','owner','licenseInfo','accessInformation','description','modified','tags')}) or 1)
    for c in m.get('layers',[])+m.get('tables',[]):intenta(f"{n}-{c['id']} {c['name']}",capa(f"{n}-{c['id']}",u+f"/{c['id']}"))
servicio('cali-gtfs','https://services9.arcgis.com/8rJ42n9yWry0I4K4/arcgis/rest/services/GTFS/FeatureServer')
servicio('cali-paradas','https://services9.arcgis.com/8rJ42n9yWry0I4K4/arcgis/rest/services/ptosparadas/FeatureServer')
servicio('cali-rutas','https://services9.arcgis.com/8rJ42n9yWry0I4K4/arcgis/rest/services/rutas/FeatureServer')
servicio('a-rutas-sp','https://services6.arcgis.com/PtpS85InlUyG2Gqs/arcgis/rest/services/Rutas_Servicio_Publico/FeatureServer')
servicio('bga-metrolinea','https://services6.arcgis.com/KmKGWMjOsgTLFBpe/ArcGIS/rest/services/Rutas_Metrolinea/FeatureServer')
servicio('b-movilidad','https://services3.arcgis.com/oGYAc07w6wsvgUYr/ArcGIS/rest/services/Movilidad_Transito_WFL1/FeatureServer')
# datos.gov.co
def soc(i):
    def f():
        m=js(f'https://www.datos.gov.co/api/views/{i}.json');F=[];k=0
        if m.get('blobFilename') or m.get('viewType')=='blobby':
            b=g(f'https://www.datos.gov.co/api/views/{i}/files/{m["blobId"]}');open(f'sal/abiertos/gov-{i}-{re.sub("[^A-Za-z0-9._-]","_",m.get("blobFilename","a.bin"))}','wb').write(b);n=len(b)
        else:
            while 1:
                a=js(f'https://www.datos.gov.co/resource/{i}.json',{'$limit':50000,'$offset':k});F+=a;k+=len(a)
                if len(a)<50000 or k>=400000:break
            n=len(F)
        guarda(f'gov-{i}.json',dict(nombre=m.get('name'),autor=m.get('attribution'),licencia=m.get('license') or m.get('licenseId'),desc=m.get('description'),adj=[x.get('filename') for x in (m.get('metadata')or{}).get('attachments',[])],filas=F));return n
    return f
for i in ['hxy3-94yh','6xuh-6mkx','4ryc-k7fx','tjr5-nxcp','eh75-8ah6']:intenta('gov '+i,soc(i))
C={}
for q in ['rutas transporte publico','paraderos','paradas bus','rutas urbanas','rutas de transporte colectivo','sitm','gtfs','transporte publico colectivo rutas','buses urbanos','recorrido rutas bus','horarios rutas','despacho terminal transporte','rutas intermunicipales','transporte masivo','frecuencia rutas']:
    def f(q=q):
        d=js('https://api.us.socrata.com/api/catalog/v1',{'domains':'www.datos.gov.co','q':q,'limit':60})
        for r in d['results']:
            x=r['resource'];C[x['id']]=[x['name'],x.get('attribution'),r['metadata'].get('license'),x['type'],x['updatedAt'][:10],(x.get('description')or'')[:200],x.get('columns_field_name',[])[:25]]
        return len(d['results'])
    intenta('catálogo '+q,f)
guarda('catalogo-gov.json',C)
A={}
for c in ['Medellín','Cali','Barranquilla','Cartagena','Bucaramanga','Pereira','Manizales','Armenia','Ibagué','Cúcuta','Villavicencio','Santa Marta','Pasto','Popayán','Neiva','Montería','Valledupar','Tunja','Sincelejo','Palmira','Florencia Caquetá','Yopal','Riohacha','Zipaquirá','Envigado','Itagüí','Soledad','Floridablanca','Dosquebradas','Colombia']:
    def f(c=c):
        n=0
        for q in ['rutas transporte','paraderos','rutas buses','transporte público']:
            d=js('https://www.arcgis.com/sharing/rest/search',{'q':f'{q} {c} (type:"Feature Service" OR type:"Map Service" OR type:"CSV" OR type:"KML" OR type:"Shapefile")','num':60,'f':'json'})
            for r in d.get('results',[]):
                e=r.get('extent') or []
                if e and not(-80<e[0][0]<-66 and -5<e[0][1]<14):continue
                A[r['id']]=[c,r['title'],r['owner'],re.sub('<[^>]+>','',r.get('licenseInfo')or'')[:300],r.get('accessInformation'),r['type'],r.get('url'),e,(r.get('snippet')or'')[:150],r.get('numViews')];n+=1
        return n
    intenta('arcgis '+c,f)
guarda('catalogo-arcgis.json',A)
for n,u in [('med-hub','https://geomedellin-m-medellin.opendata.arcgis.com/api/search/v1/collections/all/items?q=transporte&limit=60'),('metro-hub','https://datosabiertos-metrodemedellin.opendata.arcgis.com/api/search/v1/collections/all/items?limit=100'),('mzl-hub','https://geodata-manizales-sigalcmzl.opendata.arcgis.com/api/search/v1/collections/all/items?q=ruta&limit=60')]:
    intenta(n,lambda n=n,u=u:guarda(n+'.json',js(u)) or 1)
servicio('med-movilidad','https://www.medellin.gov.co/servidormapas/rest/services/transporte/VM_Movilidad/MapServer')
guarda('resumen.json',R)
