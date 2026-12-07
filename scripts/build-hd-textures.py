"""Build high-resolution guitar textures for the 3D map (public/tex-hd/<id>.jpg).

The finder shows every guitar with its 512 px texture (public/tex/<id>.jpg), cropped to the photo's silhouette.
When a customer selects one, it swaps in the HD texture made here, cropped to exactly the same box so it lines up
with the 3D model.

For each catalog item: read the product page's og:image, download that photo at 1500x1500 from the shop's CDN,
find the crop that matches the existing 512 px texture (first the silhouette's bounding box, then a pixel search
that minimises the difference), and save it. An item whose crop does not match closely enough is skipped and
listed, so a wrong photo never reaches the map.

Usage (needs Pillow and numpy):  python -P scripts/build-hd-textures.py [--max-h 1536] [--only ID,ID]
Downloads are cached in data/hd-src/ (not part of the app); re-running only fetches what is missing.
"""
import argparse, io, json, re, sys, time, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / 'data' / 'catalog.json'
SRC = ROOT / 'data' / 'hd-src'
TEX = ROOT / 'public' / 'tex'
OUT = ROOT / 'public' / 'tex-hd'
UA = {'User-Agent': 'Mozilla/5.0 (instore-assistant texture builder)'}
CDN = re.compile(r'^https://cdn\.webshopapp\.com/shops/\d+/files/(\d+)/(?:[0-9x]+/)?([\w.-]+\.(?:jpe?g|png|webp))$', re.I)


def fetch(url, limit=None):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read(limit) if limit else r.read()


def gallery(page_url):
    """The product's gallery photos as (file id, CDN base, file name), og:image first."""
    html = fetch(page_url, 600_000).decode('utf-8', 'replace')
    found = []
    og = re.findall(r'<meta\s+property="og:image"\s+content="([^"]+)"', html)
    pics = re.findall(r'https://cdn\.webshopapp\.com/shops/\d+/files/\d+/(?:700x700x2/)?[\w.-]+\.(?:jpe?g|png|webp)', html, re.I)
    for u in og + [u for u in pics if '/700x700x2/' in u]:
        c = CDN.match(u)
        if c and c.group(1) not in [f[0] for f in found]:
            found.append((c.group(1), u.rsplit('/files/', 1)[0], c.group(2)))
    return found


def image_url(page_url, thumb):
    """The gallery photo that is the one the 3D model was made from (matches public/img/<id>.jpg), at 1500x1500."""
    pics = gallery(page_url)
    if not pics:
        return None
    best, err = pics[0], 1e9
    if thumb.exists() and len(pics) > 1:
        t = np.asarray(Image.open(thumb).convert('RGB').resize((96, 96), Image.BILINEAR), np.float32)
        for fid, base, name in pics[:8]:
            try:
                im = Image.open(io.BytesIO(fetch(f'{base}/files/{fid}/160x160x2/{name}'))).convert('RGB').resize((96, 96), Image.BILINEAR)
                e = float(np.abs(np.asarray(im, np.float32) - t).mean())
                if e < err:
                    best, err = (fid, base, name), e
                time.sleep(.15)
            except Exception:
                pass
    fid, base, name = best
    return f'{base}/files/{fid}/1500x1500x2/{name}'


def diff(src, box, ref):
    """Mean absolute difference between src cropped to box (resized to ref's size) and ref."""
    x0, y0, x1, y1 = box
    if x1 - x0 < 8 or y1 - y0 < 8:
        return 1e9
    c = src.crop(box).resize(ref.shape[1::-1], Image.BILINEAR)
    return float(np.abs(np.asarray(c, np.float32) - ref).mean())


def align(src, ref):
    """Find the crop of src that reproduces ref (the existing texture)."""
    a = np.asarray(src, np.float32)
    bg = np.median(np.concatenate([a[:8, :8].reshape(-1, 3), a[:8, -8:].reshape(-1, 3), a[-8:, :8].reshape(-1, 3), a[-8:, -8:].reshape(-1, 3)]), 0)
    mask = np.abs(a - bg).max(2) > 22
    ys, xs = np.nonzero(mask)
    if not len(xs):
        return None, 1e9
    box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    # keep the texture's aspect ratio around the box centre as a second starting point
    asp = ref.shape[1] / ref.shape[0]
    cx, h = (box[0] + box[2]) / 2, box[3] - box[1]
    cands = [box, [int(cx - h * asp / 2), box[1], int(cx + h * asp / 2), box[3]]]
    best, err = None, 1e9
    for b in cands:
        e = diff(src, b, ref)
        if e < err:
            best, err = list(b), e
    W, H = src.size
    for step in (16, 8, 4, 2, 1):            # coordinate descent on the four edges
        moved = True
        while moved:
            moved = False
            for i in range(4):
                for d in (-step, step):
                    b = best.copy()
                    b[i] += d
                    if b[0] < -W // 4 or b[1] < -H // 4 or b[2] > W * 5 // 4 or b[3] > H * 5 // 4:
                        continue
                    e = diff(src, b, ref)
                    if e < err - 1e-3:
                        best, err, moved = b, e, True
    return best, err


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--max-h', type=int, default=1536)
    ap.add_argument('--only', default='')
    ap.add_argument('--max-err', type=float, default=14.0)
    a = ap.parse_args()
    items = json.loads(CAT.read_text(encoding='utf-8'))['items']
    if a.only:
        keep = set(a.only.split(','))
        items = [i for i in items if str(i['id']) in keep]
    SRC.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    urls_f = SRC / 'urls.json'
    urls = json.loads(urls_f.read_text()) if urls_f.exists() else {}
    done, skipped = 0, []
    for n, it in enumerate(items, 1):
        iid = str(it['id'])
        try:
            ref_p = TEX / f'{iid}.jpg'
            if not ref_p.exists():
                skipped.append((iid, 'no 512 px texture'))
                continue
            raw = SRC / f'{iid}.jpg'
            if not raw.exists():
                if iid not in urls:
                    if not str(it.get('url', '')).startswith('https://www.musicminds.ie/'):
                        skipped.append((iid, 'no product page'))
                        continue
                    urls[iid] = image_url(it['url'], ROOT / 'public' / 'img' / f'{iid}.jpg')
                    urls_f.write_text(json.dumps(urls, indent=0))
                    time.sleep(.3)
                if not urls[iid]:
                    skipped.append((iid, 'no photo on page'))
                    continue
                data = fetch(urls[iid])
                Image.open(io.BytesIO(data)).verify()
                raw.write_bytes(data)
                time.sleep(.3)
            src = Image.open(raw).convert('RGB')
            ref = np.asarray(Image.open(ref_p).convert('RGB'), np.float32)
            box, err = align(src, ref)
            if box is None or err > a.max_err:
                skipped.append((iid, f'crop does not match the texture (diff {err:.1f})'))
                continue
            crop = src.crop(box)
            h = min(a.max_h, crop.height)
            w = max(1, round(h * ref.shape[1] / ref.shape[0]))
            if h <= ref.shape[0] * 1.15:
                skipped.append((iid, f'photo is not sharper than the texture ({crop.height} px)'))
                continue
            crop.resize((w, h), Image.LANCZOS).save(OUT / f'{iid}.jpg', quality=84, optimize=True, progressive=True)
            done += 1
            print(f'[{n}/{len(items)}] {iid} {w}x{h} diff {err:.1f}')
        except Exception as e:  # keep going: one bad page must not stop the batch
            skipped.append((iid, f'{type(e).__name__}: {e}'))
    ids = sorted(int(f.stem) for f in OUT.glob('*.jpg') if f.stem.isdigit())
    (OUT / 'index.json').write_text(json.dumps(ids))   # the app only asks for HD textures listed here
    print(f'\n{done} HD textures written to {OUT.relative_to(ROOT)}; {len(skipped)} skipped')
    for iid, why in skipped:
        print(f'  {iid}: {why}')


if __name__ == '__main__':
    sys.exit(main())
