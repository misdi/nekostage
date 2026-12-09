"""NEKOSTAGE sheet slicer: chroma-key green, split blobs, save PNGs."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage

def key(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    diff = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (diff - 30.0) / 70.0, 0, 1)
    # despill: clamp green to max(r,b) where greenish
    spill = diff > 0
    g2 = np.where(spill, np.maximum(r, b) + np.clip(diff, 0, None) * 0.15, g)
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return out

def blobs(rgba, grow=10, min_frac=0.0015):
    m = rgba[..., 3] > 128
    m = ndimage.binary_opening(m, iterations=1)
    lab, n = ndimage.label(ndimage.binary_dilation(m, iterations=grow))
    h, w = m.shape
    res = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        area = (m[sl] & (lab[sl] == i)).sum()
        if area < min_frac * h * w:
            continue
        ys, xs = sl
        res.append(dict(x0=xs.start, x1=xs.stop, y0=ys.start, y1=ys.stop,
                        cx=(xs.start + xs.stop) / 2, cy=(ys.start + ys.stop) / 2, id=i))
    return res, lab

def crop(rgba, lab, bl, pad=6, maxw=700):
    h, w = rgba.shape[:2]
    x0, x1 = max(0, min(b['x0'] for b in bl) - pad), min(w, max(b['x1'] for b in bl) + pad)
    y0, y1 = max(0, min(b['y0'] for b in bl) - pad), min(h, max(b['y1'] for b in bl) + pad)
    sub = rgba[y0:y1, x0:x1].copy()
    keep = np.isin(lab[y0:y1, x0:x1], [b['id'] for b in bl])
    sub[..., 3] = np.where(keep, sub[..., 3], 0)
    im = Image.fromarray(sub, 'RGBA')
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    return im

def rows(bl, n):
    bl = sorted(bl, key=lambda b: b['cy'])
    per = len(bl) // n
    out = []
    for r in range(n):
        out += sorted(bl[r * per:(r + 1) * per], key=lambda b: b['cx'])
    return out

def columns(bl, ncol, width):
    cols = [[] for _ in range(ncol)]
    for b in bl:
        cols[min(ncol - 1, int(b['cx'] / width * ncol))].append(b)
    return cols
