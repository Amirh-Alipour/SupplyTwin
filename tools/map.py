"""Generate compact SVG paths from Natural Earth 1:10m GeoJSON layers."""
import json, sys
from pathlib import Path
from shapely.geometry import shape, box
frame = box(6.5, 43.9, 13.5, 46.2)
def paths(g):
    if g.is_empty:
        return
    if hasattr(g,'geoms'):
        for part in g.geoms:
            yield from paths(part)
    elif g.geom_type in ('Polygon','LineString'):
        line = g.exterior if g.geom_type == 'Polygon' else g
        yield 'M' + ' '.join(f'{(x-6.55)*130:.1f},{(46.15-y)*182:.1f}' for x,y in line.coords)
layers = {}
for layer in ['admin_0_countries','roads','rivers_lake_centerlines','lakes']:
    features = json.loads((Path(sys.argv[1])/f'ne_10m_{layer}.geojson').read_text())['features']
    parts = []
    for f in features:
        geom = f['geometry']
        if not geom: continue
        coord = geom['coordinates']
        while coord and isinstance(coord[0],list): coord = coord[0]
        if not coord: continue
        if layer != 'admin_0_countries' and not (-5 < coord[0] < 25 and 35 < coord[1] < 55): continue
        geom = shape(geom)
        if frame.intersects(geom):
            parts.extend(paths(geom.intersection(frame).simplify(.004)))
    layers[layer] = ''.join(parts)
Path('data/map.js').write_text('const geography = '+json.dumps(layers)+';\n')
