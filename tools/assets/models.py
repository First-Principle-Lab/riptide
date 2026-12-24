"""Downloads the photoscanned plants and rocks (CC0, polyhaven.com) into .tools/ph/<id>/ as glTF with 2K maps.
tools/blender/scan.py turns them into leaf atlases, tree cards and light rocks. Run with any Python 3:  python3 tools/assets/models.py [id ...]"""
import sys, os, json, re, hashlib, urllib.request, concurrent.futures as cf
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = ROOT + '/.tools/ph'
IDS = ['jacaranda_tree', 'island_tree_01', 'island_tree_02', 'tree_small_02', 'searsia_burchellii', 'searsia_lucida', 'pachira_aquatica_01', 'fern_02', 'anthurium_botany_01', 'grass_medium_01', 'grass_medium_02', 'shrub_02',
       'periwinkle_plant', 'boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'coast_rocks_05', 'coast_land_rocks_02', 'rock_face_02', 'coastal_cliff_02', 'coastal_cliff_04', 'namaqualand_cliff_01', 'mountainside']
UA = {'User-Agent': 'asset-fetch/1.0'}
def get(url, t=60): return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=t).read()
def one(job):
    url, path, md5 = job
    if os.path.exists(path): return 0
    for k in range(4):
        try:
            d = get(url, 120)
            if md5 and hashlib.md5(d).hexdigest() != md5: raise OSError('checksum ' + path)
            os.makedirs(os.path.dirname(path), exist_ok=True); open(path + '.part', 'wb').write(d); os.replace(path + '.part', path); return len(d)
        except Exception as e: err = e
    raise err
def main(ids):
    jobs = []
    for i in ids:
        q = json.loads(get(f'https://api.polyhaven.com/files/{i}'))['gltf']['2k']['gltf']; d = f'{OUT}/{i}'; jobs.append((q['url'], f'{d}/{i}.gltf', q.get('md5')))
        for n, v in q['include'].items():
            if not re.fullmatch(r'(textures/)?[\w.-]+', n) or '..' in n: raise SystemExit('odd file name ' + n)
            jobs.append((v['url'], f'{d}/{n}', v.get('md5')))
    with cf.ThreadPoolExecutor(8) as ex: print('fetched %.0f MB' % (sum(ex.map(one, jobs)) / 1e6))
if __name__ == '__main__': main(sys.argv[1:] or IDS)
