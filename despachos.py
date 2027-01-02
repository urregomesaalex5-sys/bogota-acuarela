src=open('abiertos2.py').read();exec(src[:src.index("\nG='https")])
X='https://www.datos.gov.co/resource/eh75-8ah6.json'
m=js(X,{'$select':'date_trunc_ym(fecha_despacho) as m,count(*) as n','$group':'m','$order':'m'},t=600);print('BIEN meses',[(x['m'][:7],x['n']) for x in m if int(x['n'])>5000],flush=True)
b=[x['m'] for x in m if int(x['n'])>15000][-7:];ini=b[0][:10];y,z=int(b[-1][:4]),int(b[-1][5:7]);fin=f'{y+z//12}-{z%12+1:02}-01';print('BIEN',ini,fin)
DO=f"fecha_despacho>='{ini}T00:00:00' and fecha_despacho<'{fin}T00:00:00'"
F=[];k=0
while 1:
    d=js(X,{'$select':'terminal,municipio_origen_ruta,municipio_destino_ruta,hora_despacho,tipo_despacho,sum(despachos) as n,sum(pasajeros) as p,count(distinct fecha_despacho) as d','$group':'terminal,municipio_origen_ruta,municipio_destino_ruta,hora_despacho,tipo_despacho','$where':DO,'$order':'terminal,municipio_origen_ruta,municipio_destino_ruta,hora_despacho,tipo_despacho','$limit':50000,'$offset':k},t=600);F+=d;k+=len(d);print('BIEN filas',k,flush=True)
    if len(d)<50000:break
guarda('despachos.json',dict(desde=ini,hasta=fin,filas=F))
w=js(X,{'$select':"date_extract_dow(fecha_despacho) as w,sum(despachos) as n,count(distinct fecha_despacho) as d",'$group':'w','$where':DO},t=600);guarda('despachos-dia.json',w);print('BIEN dias',w)
intenta('divipola',soc('gdxc-w37w'))
