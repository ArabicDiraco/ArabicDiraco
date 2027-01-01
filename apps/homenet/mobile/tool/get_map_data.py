import sys,os,time,pyarrow.dataset as ds,pyarrow.fs as fs,pyarrow.compute as pc,pyarrow.parquet as pq
theme,typ,cols=sys.argv[1],sys.argv[2],sys.argv[3].split(',')
f=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'),tls_ca_file_path='/root/.ccr/ca-bundle.crt')
t=time.time(); d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}/',filesystem=f,format='parquet')
b=pc.field('bbox'); x0,y0,x1,y1=54.93,24.90,55.52,25.37
flt=(pc.field('bbox','xmin')<x1)&(pc.field('bbox','xmax')>x0)&(pc.field('bbox','ymin')<y1)&(pc.field('bbox','ymax')>y0)
r=d.to_table(columns=[c for c in cols if c in d.schema.names],filter=flt); pq.write_table(r,typ+'.parquet'); print(typ,len(d.files),r.num_rows,round(time.time()-t))
