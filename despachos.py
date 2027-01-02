src=open('abiertos2.py').read();exec(src[:src.index("\nG='https")])
U='https://www.datos.gov.co/resource/eh75-8ah6.json'
m=js(U,{'$select':'min(fecha_despacho) as a,max(fecha_despacho) as b,count(*) as n'},t=300);print('BIEN rango',m)
b=m[0]['b'];a=b[:4]+b[4:10]
import datetime as D
f=D.date.fromisoformat(b[:10]);ini=(f-D.timedelta(182)).isoformat()
F=[];k=0
while 1:
    d=js(U,{'$select':'terminal,municipio_origen_ruta,municipio_destino_ruta,hora_despacho,tipo_despacho,sum(despachos) as n,sum(pasajeros) as p,count(distinct fecha_despacho) as d','$group':'terminal,municipio_origen_ruta,municipio_destino_ruta,hora_despacho,tipo_despacho','$where':f"fecha_despacho>='{ini}T00:00:00'",'$order':'terminal,municipio_origen_ruta,municipio_destino_ruta,hora_despacho,tipo_despacho','$limit':50000,'$offset':k},t=600);F+=d;k+=len(d);print('BIEN filas',k,flush=True)
    if len(d)<50000:break
guarda('despachos.json',dict(desde=ini,hasta=b[:10],filas=F))
w=js(U,{'$select':"date_extract_dow(fecha_despacho) as w,sum(despachos) as n,count(distinct fecha_despacho) as d",'$group':'w','$where':f"fecha_despacho>='{ini}T00:00:00'"},t=600);guarda('despachos-dia.json',w);print('BIEN dias',w)
intenta('divipola',soc('gdxc-w37w'))
