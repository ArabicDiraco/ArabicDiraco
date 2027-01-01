import pyarrow.parquet as pq,shapely,struct,json,collections,math,sys
from shapely import wkb
from shapely.geometry import box
from shapely.ops import unary_union,linemerge
X0,Y0,X1,Y1=54.98,24.94,55.48,25.34
B=box(X0,Y0,X1,Y1); K=math.cos(math.radians(25.14))
def rd(n): return pq.read_table(n+'.parquet').to_pylist()
def q(x,y): return (round((x-X0)/(X1-X0)*65535),round((Y1-y)/(Y1-Y0)*65535))
NX,NY=25,22
cells=collections.defaultdict(bytearray); stat=collections.Counter()
def squares(g,extra=0):
    a,b,c,d=g.bounds; w=(X1-X0)/NX; h=(Y1-Y0)/NY
    for i in range(max(0,int((a-X0)/w)),min(NX-1,int((c-X0)/w))+1):
        for j in range(max(0,int((Y1-d)/h)),min(NY-1,int((Y1-b)/h))+1):
            yield j*NX+i,g.intersection(box(X0+i*w-extra,Y1-(j+1)*h-extra,X0+(i+1)*w+extra,Y1-j*h+extra))
def put(cell,layer,coords,hole=0):
    pts=[]
    for x,y in coords:
        p=q(min(max(x,X0),X1),min(max(y,Y0),Y1))
        if not pts or p!=pts[-1]: pts.append(p)
    if len(pts)<2: return
    out=cells[cell]; out.extend(struct.pack('<BBH',layer,hole,len(pts))); [out.extend(struct.pack('<HH',*p)) for p in pts]
    stat[layer]+=len(pts)
def polys(g):
    if g.is_empty: return
    if g.geom_type=='Polygon': yield g
    elif hasattr(g,'geoms'):
        for h in g.geoms: yield from polys(h)
def area(layer,gs,tol,least):
    u=unary_union([shapely.make_valid(g) for g in gs]).intersection(B).simplify(tol)
    for p in polys(u):
        if p.area<least: continue
        # rings of one polygon: the holes are marked with the second byte
        for cell,part in squares(p,6e-5):
            for t in polys(part):
                put(cell,layer,list(t.exterior.coords)[:-1])
                for h in t.interiors:
                    if shapely.Polygon(h).area>least: put(cell,layer,list(h.coords)[:-1],1)
w=rd('water'); print(collections.Counter((r['subtype'],r['class']) for r in w).most_common(14))
G=lambda r:wkb.loads(r['geometry'])
area(0,[G(r) for r in w if 'olygon' in G(r).geom_type and r['class'] not in('swimming_pool','fountain') ],3e-5,1.2e-7)
lu=rd('land_use'); print(collections.Counter((r['subtype'],r['class']) for r in lu).most_common(25))
la=rd('land')
area(1,[G(r) for r in lu if r['subtype'] in('park','golf','recreation','horticulture') and 'olygon' in G(r).geom_type and r['class'] not in('pitch','playground','track','bunker')]+[G(r) for r in la if r['class'] in('grass','wood','forest','grassland','scrub') and 'olygon' in G(r).geom_type and G(r).area>2e-7],3e-5,2.5e-7)
R={'motorway':2,'trunk':2,'primary':3,'secondary':4,'tertiary':5,'residential':6,'unclassified':6,'living_street':6}
by=collections.defaultdict(list)
for r in rd('segment'):
    if r['subtype']=='road' and r['class'] in R: by[R[r['class']]].append(G(r))
for l in sorted(by,reverse=True):
    g=linemerge(by[l]); 
    for s in (g.geoms if hasattr(g,'geoms') else [g]):
        s=s.intersection(B).simplify(4.5e-5 if l==6 else 3e-5)
        for t in (s.geoms if hasattr(s,'geoms') else [s]):
            if t.is_empty or t.geom_type!='LineString' or (l==6 and t.length<6e-4): continue
            for cell,part in squares(t):
                for u in (part.geoms if hasattr(part,'geoms') else [part]):
                    if u.geom_type=='LineString' and not u.is_empty: put(cell,l,u.coords)
out=bytearray()
for k in sorted(cells): out+=struct.pack('<HHI',k,0,len(cells[k]))+cells[k]
open(sys.argv[1]+'/dubai.bin','wb').write(out); print(len(out),dict(stat))
d=rd('division'); print(collections.Counter((r['subtype'],r['class']) for r in d))
pl=[]
for r in d:
    n=r['names'] or {}; c=dict(n.get('common') or []); p=G(r)
    if not B.contains(p): continue
    pl.append((r['subtype'],c.get('en') or n.get('primary'),c.get('ar') or '',round(p.y,5),round(p.x,5)))
order={'locality':0,'macrohood':1,'neighborhood':2,'microhood':3}; seen={}
for sub,en,ar,la,lo in sorted(pl,key=lambda p:(order.get(p[0],4),p[1] or '')):
    if not en or len(en)>34: continue
    k=en.lower()
    if k in seen: seen[k][1]=seen[k][1] or ar; continue
    seen[k]=[en,ar,la,lo,0 if sub=='locality' or sub=='macrohood' else 1]
json.dump(list(seen.values()),open(sys.argv[1]+'/places.json','w'),ensure_ascii=False,separators=(',',':')); print(len(seen))
