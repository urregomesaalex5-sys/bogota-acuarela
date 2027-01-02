# Baja conjuntos de datos abiertos oficiales (con su licencia) y un catálogo de los que hay.
import concurrent.futures as CF,json,urllib.request as U,urllib.parse as Q,os,re,time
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
            if not a or len(F)>1500000 or not(d.get('exceededTransferLimit') or d.get('properties',{}).get('exceededTransferLimit') or len(a)>=1000):break
        guarda(n+'.json',dict(fuente=u,nombre=m.get('name'),derechos=m.get('copyrightText'),item=m.get('serviceItemId'),campos=[c['name'] for c in m.get('fields',[])],features=F));return len(F)
    return f
def grande(n,u,geo=True):
    def f():
        t=js(u+'/query',{'where':'1=1','returnCountOnly':'true','f':'json'})['count']
        def p(k):
            d=js(u+'/query',{'where':'1=1','outFields':'*','outSR':4326,'f':'json','returnGeometry':str(geo).lower(),'orderByFields':'OBJECTID','resultOffset':k,'resultRecordCount':2000,'geometryPrecision':5})
            if 'error' in d:raise Exception(d['error'])
            return [[*a['attributes'].values()]+([a['geometry']] if geo and a.get('geometry') else []) for a in d['features']],[*d['features'][0]['attributes']] if d['features'] else []
        paso=len(p(0)[0])
        with CF.ThreadPoolExecutor(8) as x:R=list(x.map(p,range(0,t,paso)))
        F=[a for r,_ in R for a in r];guarda(n+'.json',dict(campos=R[0][1],total=t,filas=F));return [t,len(F)]
    return f
def archivo(n,u):
    def f():
        b=g(u,t=180);open('sal/abiertos/'+n,'wb').write(b);return [len(b),b[:12].hex()]
    return f
def servicio(n,u):
    try:m=js(u,{'f':'json'})
    except Exception as e:print('FALLA servicio',n,e);return
    it=m.get('serviceItemId')
    if it:intenta(n+' licencia',lambda:guarda(n+'-licencia.json',{k:v for k,v in js('https://www.arcgis.com/sharing/rest/content/items/'+it,{'f':'json'}).items() if k in('title','owner','licenseInfo','accessInformation','description','modified','tags')}) or 1)
    for c in m.get('layers',[])+m.get('tables',[]):intenta(f"{n}-{c['id']} {c['name']}",capa(f"{n}-{c['id']}",u+f"/{c['id']}"))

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

G='https://services9.arcgis.com/8rJ42n9yWry0I4K4/arcgis/rest/services/GTFS/FeatureServer/'
intenta('cali 7',grande('cali-gtfs-7g',G+'7',False));intenta('cali 5',grande('cali-gtfs-5g',G+'5',False));intenta('cali 6',grande('cali-gtfs-6g',G+'6',False));intenta('cali 8',grande('cali-gtfs-8g',G+'8',False))
intenta('cali 1',grande('cali-gtfs-1g',G+'1',True))
for i in ['kdqx-cst3','nemj-z89t','kcdt-jbvj','5syf-tgsx','eqvs-44n3','gcrn-dac6','ehm3-4w3a','6xuh-6mkx','hxy3-94yh']:intenta('gov '+i,soc(i))
h=js('https://datosabiertos-metrodemedellin.opendata.arcgis.com/api/search/v1/collections/all/items?limit=100');guarda('metro-hub.json',h)
for f in h['features']:
    p=f['properties']
    if 'GTFS' in p['title']:intenta('metro '+p['title'],archivo('metro-'+re.sub('[^0-9A-Za-z]','_',p['title'])+'.zip','https://www.arcgis.com/sharing/rest/content/items/'+f['id']+'/data'))
    elif p.get('url') and 'utility.arcgis' in p['url']:intenta('metro '+p['title'],capa('metro-'+re.sub('[^0-9A-Za-z]','_',p['title']),p['url']))
for n,u in [('pei-sitp','https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/Sistema_Integrado_de_Transporte_P%C3%BAblico/FeatureServer'),('ctg-acuatico','https://services5.arcgis.com/NH8goQnevWdS65Vx/arcgis/rest/services/F_MV_Rutas_Transporte_Acuatico/FeatureServer')]:servicio(n,u)
D={
'villavicencio-a.pdf':'https://appback.villavicencio.gov.co/download/1671','villavicencio-b.pdf':'https://appback.villavicencio.gov.co/download/128267','villavicencio-c.pdf':'https://appback.villavicencio.gov.co/download/111066','villavicencio-d.pdf':'https://appback.villavicencio.gov.co/download/2842','villavicencio-e.pdf':'https://appback.villavicencio.gov.co/download/2525',
'zipaquira.pdf':'https://zipaquiracundinamarca.micolombiadigital.gov.co/sites/zipaquiracundinamarca/content/files/002310/115464_decreto-027-del-16-de-febrero-de-2026-copy.pdf',
'tunja.pdf':'https://alcaldiatunja.micolombiadigital.gov.co/sites/alcaldiatunja/content/files/002497/124842_decreto_no_0086_de_28abr2026.pdf',
'yopal.pdf':'https://yopalcasanare.micolombiadigital.gov.co/sites/yopalcasanare/content/files/000656/32793_decreto-090-por-el-cual-se-adopta-mediante-los-instrumentos.pdf',
'palmira.pdf':'https://palmira.gov.co/wp-content/uploads/2024/11/Resolucion-2024-230.13.3.44-del-281028-Modificacion-Trazados-Rutas-Piloto-SITP-etg.pdf','palmira-b.pdf':'https://palmira.gov.co/wp-content/uploads/2025/06/2025-06-04CircularRutasTransportePublicoTerrestreMunicipalIntermunicipaObraVersalles-etg.pdf',
'santamarta-2019.html':'https://www.santamarta.gov.co/sala-prensa/noticias/alcaldia-de-santa-marta-ordena-modificacion-en-6-rutas-de-buses-urbanos','santamarta-2020a.html':'https://www.santamarta.gov.co/sala-prensa/noticias/alcaldesa-exige-empresas-de-transporte-publico-colectivo-que-cumplan-con-sus','santamarta-2020b.html':'https://www.santamarta.gov.co/sala-prensa/noticias/rehabilitadas-otras-cuatro-rutas-de-transporte-publico-colectivo-en-santa-marta','santamarta-setp.html':'https://setpsantamarta.gov.co/infraestructura-y-operaciones/operaciones/','santamarta-inf2019.pdf':'https://setpsantamarta.gov.co/wp-content/uploads/Informe-de-Gestio%CC%81n-2019.pdf',
'popayan-datos.html':'https://movilidadfutura.gov.co/datos-abiertos/','popayan-oper.html':'https://movilidadfutura.gov.co/procesos/operaciones/','popayan-sig.json':'https://sig.popayan.gov.co/serverwa/rest/services/Hosted?f=json',
'neiva-datos.html':'https://www.setpneiva.gov.co/transparencia/datos-abiertos/seccion-datos-abiertos','neiva-est.html':'https://www.setpneiva.gov.co/dependencias/infraestructura-operaciones/estudios-e-investigaciones','neiva-oper.html':'https://www.setpneiva.gov.co/dependencias/infraestructura-operaciones',
'pasto-rutas.pdf':'https://avante.gov.co/wp-content/uploads/2023/11/05_pdf_rutas.pdf','pasto-rutas.html':'https://web.avante.gov.co/rutas/',
'valledupar.html':'https://siva.gov.co/','armenia-plan.pdf':'https://www.armenia.gov.co/wp-content/uploads/2024/02/1Plan_de_Movilidad_Sostenible_y_Segura.pdf',
'cucuta-ide.html':'https://ide.cucuta.gov.co/ideep_datos_abiertos/','megabus.html':'https://megabus.gov.co/rutas/','manizales-sig.json':'https://sig.manizales.gov.co/wadmzl/rest/services/MOVILIDAD?f=json','med-carpetas.json':'https://www.medellin.gov.co/servidormapas/rest/services?f=json',
'med-licencia.html':'https://geomedellin-m-medellin.opendata.arcgis.com/datasets/rutas-de-transporte-p%C3%BAblico/about'}
with CF.ThreadPoolExecutor(6) as x:list(x.map(lambda a:intenta(*a),[(n,archivo('doc-'+n,u)) for n,u in D.items()]))
guarda('resumen.json',R)
