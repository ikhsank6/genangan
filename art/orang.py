"""Memahat tokoh dari deskripsi bentuk di orang.ts, lalu menulis berkas ringkas untuk klien.

Dijalankan oleh ekspor.ts di dalam Blender tanpa jendela. Urutannya untuk tiap tokoh:
1. tiap lapis (kulit, rambut, jaket, sepatu) dihitung sebagai medan jarak, jadi bentuk yang bersentuhan menyatu seperti tanah liat
2. medannya dijadikan jaring voxel, bagian yang tertutup lapis lain dibuang, sisanya disederhanakan
3. normal diambil dari medan jarak, jadi permukaannya tetap halus walaupun segitiganya sedikit
4. lekukan digelapkan dengan sinar pendek, dan bobot tulang dihitung dari jarak ke ruas tulang
"""
import gzip
import json
import math
import struct
import sys

import bpy
import numpy as np
import openvdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree

FAR = 0.25
# Bagian yang lebih dalam dari ini di dalam lapis lain tidak pernah terlihat, juga saat sendi menekuk.
BURIED = 0.011

source, target = sys.argv[sys.argv.index("--") + 1:]
with open(source, encoding="utf8") as f:
    people = json.load(f)


# ---------- Medan jarak ----------

def ellipse(x, z, rx, rz):
    """Jarak kira-kira ke elips; pembaginya boleh berupa larik."""
    k0 = np.sqrt((x / rx) ** 2 + (z / rz) ** 2)
    k1 = np.sqrt((x / rx ** 2) ** 2 + (z / rz ** 2) ** 2)
    return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -np.minimum(rx, rz))


def ball(o, x, y, z):
    rx, ry, rz = o["r"]
    k0 = np.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2)
    k1 = np.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2 + (z / rz ** 2) ** 2)
    return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -min(rx, ry, rz))


def strand(o, x, y, z):
    """Rantai kerucut berpenampang lonjong: lengan, jari, dan gumpalan rambut."""
    pts, radii = o["p"], o["j"]
    out = None
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        ab = b - a
        length = max(ab.length, 1e-6)
        e = ab / length
        px, py, pz = x - a.x, y - a.y, z - a.z
        t = np.clip((px * e.x + py * e.y + pz * e.z) / length, 0, 1)
        w = radii[i][0] + (radii[i + 1][0] - radii[i][0]) * t
        h = radii[i][1] + (radii[i + 1][1] - radii[i][1]) * t
        qx, qy, qz = px - ab.x * t, py - ab.y * t, pz - ab.z * t
        if o.get("n"):
            n = Vector(o["n"][i])
            s = e.cross(n)
            s = s.normalized() if s.length > 1e-4 else e.orthogonal().normalized()
            n = s.cross(e)
            u = qx * s.x + qy * s.y + qz * s.z
            v = qx * n.x + qy * n.y + qz * n.z
            l = qx * e.x + qy * e.y + qz * e.z
            m = np.minimum(w, h)
            k0 = np.sqrt((u / w) ** 2 + (v / h) ** 2 + (l / m) ** 2)
            k1 = np.sqrt((u / w ** 2) ** 2 + (v / h ** 2) ** 2 + (l / m ** 2) ** 2)
            d = np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -m)
        else:
            d = np.sqrt(qx * qx + qy * qy + qz * qz) - w
        out = d if out is None else smin(out, d, o.get("lentur", 0))
    return out


def loft(o, x, y, z):
    """Tabung lonjong yang tebalnya berubah menurut tinggi: badan, lengan baju, celana, topi."""
    rings = np.array(o["c"], np.float32)
    at = rings[:, 0]
    col = lambda i: np.interp(y.ravel(), at, rings[:, i]).astype(np.float32).reshape(y.shape)
    cx, cz, rx, rz = col(1), col(2), col(3), col(4)
    p = o.get("e", 2)
    if p == 2:
        d = ellipse(x - cx, z - cz, rx, rz)
    else:
        k = (np.abs((x - cx) / rx) ** p + np.abs((z - cz) / rz) ** p) ** (1 / p)
        d = (k - 1) * np.minimum(rx, rz)
    return smax(smax(d, at[0] - y, o["b"][0]), y - at[-1], o["b"][1])


def box(o, x, y, z):
    w, h, l = (v / 2 - o["b"] for v in o["s"])
    k = 1 + (o["l"] - 1) * np.clip(y / o["s"][1] + 0.5, 0, 1)
    qx, qy, qz = np.abs(x / k) - w, np.abs(y) - h, np.abs(z / k) - l
    out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
    return out + np.minimum(np.maximum(np.maximum(qx, qy), qz), 0) - o["b"]


def ring(o, x, y, z):
    r, h = o["j"]
    d = ellipse(x, z, *o["r"])
    return (np.sqrt((d / r) ** 2 + (y / h) ** 2) - 1) * min(r, h)


def plane(o, x, y, z):
    return y + 0 * x + 0 * z


SHAPES = {"bola": ball, "untai": strand, "tabung": loft, "kotak": box, "gelang": ring, "bidang": plane}


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def smax(a, b, k):
    return -smin(-a, -b, k)


def local_bounds(o):
    if o["t"] == "bola":
        r = np.array(o["r"])
        return -r, r
    if o["t"] == "untai":
        p, r = np.array(o["p"]), np.array(o["j"]).max(axis=1)[:, None]
        return (p - r).min(axis=0), (p + r).max(axis=0)
    if o["t"] == "tabung":
        c = np.array(o["c"])
        lo = [(c[:, 1] - c[:, 3]).min(), c[0, 0], (c[:, 2] - c[:, 4]).min()]
        return np.array(lo), np.array([(c[:, 1] + c[:, 3]).max(), c[-1, 0], (c[:, 2] + c[:, 4]).max()])
    if o["t"] == "kotak":
        s = np.array(o["s"]) / 2 * (max(1, o["l"]), 1, max(1, o["l"]))
        return -s, s
    r, h = o["j"]
    e = np.array([o["r"][0] + r, h, o["r"][1] + r])
    return -e, e


def bounds(o):
    """Kotak pembatas di ruang tokoh, sisi yang tidak dicerminkan."""
    if o["t"] == "grup":
        boxes = [sided(q) for q in o["isi"] if q["op"] == "+"]
        return np.min([b[0] for b in boxes], axis=0), np.max([b[1] for b in boxes], axis=0)
    lo, hi = local_bounds(o)
    m = np.array(o["m"]).reshape(3, 4)
    corners = np.array([[(lo, hi)[i >> k & 1][k] for k in range(3)] for i in range(8)])
    world = corners @ m[:, :3].T + m[:, 3]
    return world.min(axis=0), world.max(axis=0)


def sided(o):
    lo, hi = bounds(o)
    if o.get("dua"):
        lo, hi = np.minimum(lo, (-hi[0], lo[1], lo[2])), np.maximum(hi, (-lo[0], hi[1], hi[2]))
    return lo, hi


def value(o, xs, ys, zs):
    if o["t"] == "grup":
        return field(o["isi"], xs, ys, zs)
    m = np.array(o["m"], np.float32).reshape(3, 4)
    scale = float(np.linalg.norm(m[:, 0]))
    inv = m[:, :3].T / scale ** 2
    x, y, z = xs[:, None, None] - m[0, 3], ys[None, :, None] - m[1, 3], zs[None, None, :] - m[2, 3]
    local = [inv[i, 0] * x + inv[i, 1] * y + inv[i, 2] * z for i in range(3)]
    return SHAPES[o["t"]](o, *local) * scale


def field(shapes, xs, ys, zs, start=None):
    d = start if start is not None else np.full((len(xs), len(ys), len(zs)), FAR, np.float32)
    for o in shapes:
        k = o.get("k", 0)
        sides = (1, -1) if o.get("dua") else (1,)
        if o["op"] == "x":
            # Yang disisakan adalah gabungan kedua sisi.
            keep = np.minimum.reduce([value(o, xs * s, ys, zs) for s in sides]).astype(np.float32)
            d = smax(d, keep, k)
            continue
        lo, hi = bounds(o)
        pad = k + 0.02
        for side in sides:
            pick = []
            for axis, a, b in zip((xs * side, ys, zs), lo, hi):
                inside = np.nonzero((axis > a - pad) & (axis < b + pad))[0]
                pick.append(slice(inside[0], inside[-1] + 1) if len(inside) else slice(0, 0))
            part = tuple(pick)
            if d[part].size == 0:
                continue
            v = value(o, xs[part[0]] * side, ys[part[1]], zs[part[2]]).astype(np.float32)
            d[part] = smin(d[part], v, k) if o["op"] == "+" else smax(d[part], -v, k)
    return d


def even(d, h):
    """Menyamakan kemiringan medan, supaya geseran beberapa milimeter tebalnya sama di mana-mana."""
    gx, gy, gz = np.gradient(d, h)
    return d / np.clip(np.sqrt(gx * gx + gy * gy + gz * gz), 0.25, 4)


class Grid:
    def __init__(self, layer, layers):
        h = layer["h"]
        base = layers[layer["dari"]] if "dari" in layer else None
        boxes = [sided(o) for o in (base or layer)["isi"] if o["op"] == "+"]
        lo = np.min([b[0] for b in boxes], axis=0) - 0.02 - 4 * h
        hi = np.max([b[1] for b in boxes], axis=0) + 0.02 + 4 * h
        if base:
            # Lapis tipis hanya sebesar potongannya.
            for o in layer["isi"]:
                if o["op"] == "x" and o["t"] != "bidang":
                    a, b = sided(o)
                    lo, hi = np.maximum(lo, a - 4 * h), np.minimum(hi, b + 4 * h)
        self.h, self.lo = h, lo
        axes = [np.arange(a, b, h, np.float32) for a, b in zip(lo, hi)]
        start = None
        if base:
            start = even(field(base["isi"], *axes), h) - layer["geser"]
        self.d = even(field(layer["isi"], *axes, start), h).astype(np.float32)

    def at(self, p):
        """Interpolasi tiga arah. Di luar kotaknya dianggap jauh."""
        q = (p - self.lo) / self.h
        size = np.array(self.d.shape)
        ok = np.all((q >= 0) & (q < size - 1.001), axis=1)
        out = np.full(len(p), FAR, np.float32)
        q = q[ok]
        i = q.astype(int)
        t = q - i
        total = 0
        for c in range(8):
            o = np.array([c >> 2 & 1, c >> 1 & 1, c & 1])
            w = np.prod(np.where(o, t, 1 - t), axis=1)
            j = i + o
            total = total + w * self.d[j[:, 0], j[:, 1], j[:, 2]]
        out[ok] = total
        return out

    def normal(self, p, e):
        g = np.stack([self.at(p + d) - self.at(p - d) for d in np.eye(3) * e], axis=1)
        return g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]

    def mesh(self):
        grid = openvdb.FloatGrid(FAR)
        grid.copyFromArray(self.d)
        points, tris, quads = grid.convertToPolygons(0.0, 0.0)
        faces = np.concatenate([tris, quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]).astype(np.int64)
        points = points.astype(np.float64) * self.h + self.lo
        a, b, c = (points[faces[:, i]] for i in range(3))
        if np.einsum("ij,ij->", a, np.cross(b, c)) < 0:
            faces = faces[:, ::-1]
        return points, faces


# ---------- Jaring ----------

def compact(points, faces):
    used, inverse = np.unique(faces, return_inverse=True)
    return points[used], inverse.reshape(-1, 3)


def decimate(points, faces, limit):
    if len(faces) <= limit:
        return points, faces
    mesh = bpy.data.meshes.new("lapis")
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    obj = bpy.data.objects.new("lapis", mesh)
    bpy.context.collection.objects.link(obj)
    mod = obj.modifiers.new("ringan", "DECIMATE")
    mod.ratio = limit / len(faces)
    done = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    done.calc_loop_triangles()
    p = np.zeros(len(done.vertices) * 3, np.float32)
    done.vertices.foreach_get("co", p)
    i = np.zeros(len(done.loop_triangles) * 3, np.int32)
    done.loop_triangles.foreach_get("vertices", i)
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(mesh)
    return compact(p.reshape(-1, 3).astype(np.float64), i.reshape(-1, 3))


def rgb(color):
    return np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def smoothstep(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def paint(layer, p):
    """Warna dasar ditambah sapuan lembut, misalnya rona pipi."""
    color = np.tile(rgb(layer["w"]), (len(p), 1))
    for s in layer.get("sapu", []):
        near = np.full(len(p), FAR)
        o = s["b"]
        for side in (1, -1) if o.get("dua") else (1,):
            m = np.array(o["m"]).reshape(3, 4)
            scale = float(np.linalg.norm(m[:, 0]))
            l = (p * (side, 1, 1) - m[:, 3]) @ m[:, :3] / scale ** 2
            near = np.minimum(near, SHAPES[o["t"]](o, *l.T) * scale)
        k = (1 - smoothstep(-s["l"], s["l"], near)) * s["a"]
        color = color * (1 - k[:, None]) + rgb(s["w"]) * k[:, None]
    return color


def weights(p, segments, allowed, power):
    """Bobot turun menurut jarak ke ruas tulang, dihitung dalam satuan tebal badan di ruas itu."""
    score = {}
    for s in segments:
        if s["t"] not in allowed:
            continue
        a, b = np.array(s["a"]), np.array(s["b"])
        ab = b - a
        t = np.clip((p - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
        d = np.linalg.norm(p - a - t[:, None] * ab, axis=1) / s["r"]
        w = 1 / np.maximum(d, 0.05) ** power
        score[s["t"]] = np.maximum(score.get(s["t"], 0), w)
    bones = np.array(list(score))
    w = np.stack([score[b] for b in bones], axis=1)
    order = np.argsort(-w, axis=1)[:, :4]
    top = np.take_along_axis(w, order, axis=1)
    ids = np.pad(bones[order], ((0, 0), (0, 4 - order.shape[1])))
    top = np.pad(top, ((0, 0), (0, 4 - top.shape[1])))
    top /= top.sum(axis=1)[:, None]
    top[top < 0.02] = 0
    ids[top == 0] = 0
    top /= top.sum(axis=1)[:, None]
    q = np.rint(top * 255).astype(int)
    q[:, 0] += 255 - q.sum(axis=1)
    return ids, q


# Arah sinar di belahan bola, dipakai untuk menggelapkan lekukan.
RAYS = []
for n in range(40):
    r, a = math.sqrt((n + 0.5) / 40), n * 2.399963
    RAYS.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r)))
REACH = 0.22


def openness(points, normals, faces):
    """0 = lekukan sempit, 1 = terbuka."""
    tree = BVHTree.FromPolygons([tuple(p) for p in points], [tuple(f) for f in faces.tolist()], all_triangles=True)
    out = np.ones(len(points))
    for i, (p, n) in enumerate(zip(points, normals)):
        n = Vector(n)
        side = n.orthogonal().normalized()
        up = n.cross(side)
        start = Vector(p) + n * 0.003
        lost = 0.0
        for x, y, z in RAYS:
            far = tree.ray_cast(start, side * x + up * y + n * z, REACH)[3]
            if far is not None:
                lost += 1 - far / REACH
        out[i] = 1 - lost / len(RAYS)
    return out


def person(name, spec):
    layers = {l["n"]: l for l in spec["lapis"]}
    grids = {n: Grid(l, layers) for n, l in layers.items() if "isi" in l}
    P, N, C, J, W, S, note = [], [], [], [], [], [], []
    inked, plain = [], []
    # Lapis yang bergerak sendiri, seperti alis, tidak meninggalkan bayangan tetap di kulit.
    casting = []
    base = 0
    for key, l in layers.items():
        if "jaring" in l:
            p = np.array(l["jaring"]["p"], np.float64).reshape(-1, 3)
            f = np.array(l["jaring"]["i"], np.int64).reshape(-1, 3)
            n = np.array(l["jaring"]["n"], np.float64).reshape(-1, 3)
            color = np.array([rgb(c) for c in l["jaring"]["w"]])
        else:
            grid = grids[key]
            p, f = grid.mesh()
            hidden = np.zeros(len(p), bool)
            for other, g in grids.items():
                if other != key and other not in l.get("lihat", []):
                    hidden |= g.at(p) < -BURIED
            f = f[~hidden[f].all(axis=1)]
            assert len(f), f"lapis {key} tertutup seluruhnya"
            p, f = compact(p, f)
            was = len(f)
            p, f = decimate(p, f, l["b"])
            n = grid.normal(p, grid.h * l.get("lunak", 1.2))
            color = paint(l, p)
            note.append(f"{key} {len(f)}/{was}")
        ids, w = weights(p, spec["ruas"], set(l["t"]), l.get("pangkat", 6))
        P.append(p)
        N.append(n)
        C.append(color)
        S.append(ids)
        W.append(w)
        J.append(np.full(len(p), l.get("j", 0)))
        (inked if l["g"] else plain).append(f + base)
        if not l.get("gerak"):
            casting.append(f + base)
        base += len(p)
    points, normals, color = np.concatenate(P), np.concatenate(N), np.concatenate(C)
    ink = sum(len(f) for f in inked)
    faces = np.concatenate(inked + plain)
    kind = np.concatenate(J)
    # Bayangan lekukan condong ke merah tua, bukan abu-abu, supaya kulit dan kain tetap hidup.
    light = smoothstep(0.25, 0.95, openness(points, normals, np.concatenate(casting)))[:, None]
    light = np.where(kind[:, None] == 2, 1, light)
    # Rongga mata yang sempit tetap menerima cahaya pantul dari pipi.
    light = np.where(kind[:, None] == 1, 0.45 + 0.55 * light, light)
    # Kain cukup diteduhkan: bayangan pekat di jaring yang jarang terlihat seperti noda.
    light = np.where(kind[:, None] >= 3, 0.5 + 0.5 * light, light)
    color = color * (np.array([0.62, 0.46, 0.52]) * (1 - light) + light)
    assert len(points) < 65536
    scale = float(np.abs(points).max()) / 32767
    body = np.rint(points / scale).astype("<i2").tobytes() + faces.astype("<u2").tobytes()
    body += np.rint(normals * 127).astype("i1").tobytes() + np.rint(np.clip(color, 0, 1) * 255).astype("u1").tobytes() + kind.astype("u1").tobytes()
    body += np.concatenate(S).astype("u1").tobytes() + np.concatenate(W).astype("u1").tobytes()
    print(f"{name}: {len(faces)} segitiga, {ink} bergaris tepi, {len(points)} titik. " + ", ".join(note))
    return {"titik": len(points), "sudut": len(faces) * 3, "tinta": ink * 3, "skala": scale, "data": spec["data"]}, body


header, body = {}, bytearray()
for name, spec in people.items():
    head, data = person(name, spec)
    head["dari"] = len(body)
    body += data + b"\0" * (-len(data) % 4)
    header[name] = head
text = json.dumps(header, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
packed = gzip.compress(struct.pack("<I", len(text)) + text + bytes(body), 9, mtime=0)
with open(target, "wb") as f:
    f.write(packed)
print(f"{len(people)} tokoh, {len(body) // 1024} KB, terkompres {len(packed) // 1024} KB")
