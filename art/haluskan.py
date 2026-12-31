"""Membangun kendaraan dari deskripsi bentuk, menghaluskannya, lalu menulis berkas ringkas untuk klien.

Dijalankan oleh ekspor.ts di dalam Blender tanpa jendela. Urutannya untuk tiap bagian:
1. tiap bentuk dibuat dengan sudut membulat, rongga roda dipotong dengan boolean
2. bodi mobil dibagi halus lalu dilengkungkan
3. segitiga yang tidak pernah terlihat dari luar dibuang, sisanya disederhanakan sampai batas bagiannya
4. normal ditimbang menurut luas supaya undakan cahaya kartun jatuh rapi
"""
import gzip
import json
import math
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
WELL = "#0f1016"
SHARP = math.radians(38)

source, target = sys.argv[sys.argv.index("--") + 1:]
with open(source, encoding="utf8") as f:
    models = json.load(f)

palette: list[str] = []


def shade(color: str) -> int:
    if color not in palette:
        palette.append(color)
    return palette.index(color)


def smoothstep(a: float, b: float, v: float) -> float:
    t = min(1.0, max(0.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Part:
    """Kumpulan bentuk yang bergerak bersama. Tiap bentuk tetap kulit terpisah."""

    def __init__(self, bend: dict | None, fine: int):
        self.bend = bend
        self.fine = fine
        self.verts: list[Vector] = []
        self.faces: list[tuple[int, ...]] = []
        self.colors: list[int] = []
        self.ink: list[bool] = []
        self.small: list[bool] = []
        # Kaca tidak menutupi apa pun, jadi disimpan tanpa pemeriksaan terlihat atau tidak.
        self.panes = False

    def add(self, bm: bmesh.types.BMesh, color: str, ink: bool) -> None:
        """Warna wajah diambil dari material_index: 0 = warna bentuk, 1 = dinding rongga roda."""
        if self.bend:
            slice_for_bend(bm, self.bend)
            for v in bm.verts:
                v.co = bend_point(v.co, self.bend)
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
        base = len(self.verts)
        bm.verts.index_update()
        self.verts.extend(v.co.copy() for v in bm.verts)
        tints = (shade(color), shade(WELL))
        small = len(bm.faces) <= 48
        for f in bm.faces:
            if f.calc_area() < 1e-8:
                continue
            self.faces.append(tuple(base + v.index for v in f.verts))
            self.colors.append(tints[f.material_index])
            self.ink.append(ink and f.material_index == 0)
            self.small.append(small)
        bm.free()


# ---------- Lengkungan bodi ----------

def bend_point(p: Vector, b: dict) -> Vector:
    x, y, z = p
    # Truk dan bus: hanya kabinnya yang melengkung, baknya tetap lurus.
    if z < b.get("dari", -99):
        return p
    side = x / b["setengah"]
    over = max(0.0, abs(z) - b["mulai"]) / (b["panjang"] - b["mulai"])
    rise = min(y, b["tinggiAtap"]) - b["pinggang"]
    nx = x * (1 - b["sempit"] * over ** 2) * (1 - b["sisi"] * 0.55 * min(rise ** 2, 0.16))
    nz = z - math.copysign(b["mundur"] * abs(side) ** 2.4 * min(1.0, over) ** 1.3, z)
    crown = b["kap"] * smoothstep(0.86, 1.08, y) + (b["atap"] - b["kap"]) * smoothstep(1.4, 1.75, y)
    return Vector((nx, y - crown * min(1.3, side ** 2), nz))


def slice_for_bend(bm: bmesh.types.BMesh, b: dict) -> None:
    """Membagi bidang besar supaya bisa mengikuti lengkungan. Bentuk kecil tidak dibagi."""
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]
    hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    half = b["setengah"]
    cuts: list[tuple[int, float]] = []
    if hi[0] - lo[0] > 0.28:
        cuts += [(0, half * k / 8) for k in range(-7, 8)]
    if hi[1] - lo[1] > 0.3:
        cuts += [(1, 0.38 + k * 0.09) for k in range(26)]
    if hi[2] - lo[2] > 0.45:
        reach = b["panjang"] - b["mulai"]
        cuts += [(2, s * (b["mulai"] + reach * k / 9)) for s in (-1, 1) for k in range(9) if s * b["mulai"] >= b.get("dari", -99) - 0.01]
    for axis, at in cuts:
        if lo[axis] + 0.03 < at < hi[axis] - 0.03:
            normal = Vector((axis == 0, axis == 1, axis == 2))
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=normal * at, plane_no=normal, dist=1e-4)


# ---------- Bentuk ----------

def box(o: dict, part: Part) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    w, h, l = o["s"]
    for v in bm.verts:
        k = o["k"] if v.co.y > 0 else 1
        v.co = Vector((v.co.x * w * k, v.co.y * h, v.co.z * l * k))
    thin = min(w, h, l)
    if thin >= 0.035:
        size = min(0.32 * thin, 0.05)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=size, offset_type="OFFSET", segments=4 if part.fine and thin > 0.07 else 2, profile=0.5, affect="EDGES")
    pitch, yaw, roll = o["r"]
    turn = Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(pitch, 4, "X") @ Matrix.Rotation(roll, 4, "Z")
    bm.transform(Matrix.Translation(o["c"]) @ turn)
    return bm


def lathe(rings: list[tuple[float, float]], seg: int, place) -> bmesh.types.BMesh:
    """Benda putar. `rings` berisi (jari-jari, posisi di sumbu); `place` menaruh titiknya."""
    bm = bmesh.new()
    loops = []
    for r, t in rings:
        if r < 1e-5:
            loops.append([bm.verts.new(place(0.0, 0.0, t))] * seg)
        else:
            loops.append([bm.verts.new(place(math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r, t)) for i in range(seg)])
    for a, b in zip(loops, loops[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            corners = list(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(corners) > 2:
                bm.faces.new(corners)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def around(axis: str, c) -> object:
    x, y, z = c
    if axis == "y":
        return lambda p, q, t: (x + q, y + t, z + p)
    if axis == "x":
        return lambda p, q, t: (x + t, y + p, z + q)
    return lambda p, q, t: (x + p, y + q, z + t)


def sides(r: float, fine: int) -> int:
    n = 48 if r > 0.25 else 32 if r > 0.09 else 18 if r > 0.035 else 10 if r > 0.012 else 6
    return n if fine else max(5, round(n * 0.7))


def cylinder(o: dict, part: Part) -> bmesh.types.BMesh:
    r0, r1, h = o["r0"], o["r1"], o["l"] / 2
    edge = min(0.18 * min(r0 or 1, r1 or 1), 0.3 * h, 0.025)
    rings = [(0.0, -h), (max(0.0, r0 - edge), -h), (r0, -h + edge), (r1, h - edge), (max(0.0, r1 - edge), h), (0.0, h)]
    if h < 0.02:
        rings = [(0.0, -h), (r0, -h), (r1, h), (0.0, h)]
    return lathe(rings, sides(max(r0, r1), part.fine), around(o["a"], o["c"]))


def ball(o: dict, part: Part) -> bmesh.types.BMesh:
    cx, cy, cz = o["c"]
    rx, ry, rz = o["r"]
    size = max(rx, ry, rz)
    rows = 18 if size > 0.15 else 12
    rings = [(math.cos((j / rows - 0.5) * math.pi), math.sin((j / rows - 0.5) * math.pi)) for j in range(rows + 1)]
    return lathe(rings, sides(size, part.fine), lambda p, q, t: (cx + q * rx, cy + t * ry, cz + p * rz))


def rod(o: dict, part: Part) -> bmesh.types.BMesh:
    a, b = Vector(o["a"]), Vector(o["b"])
    axis = (b - a).normalized()
    side = Vector((0, 1, 0)).cross(axis)
    side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
    up = axis.cross(side)
    r0, r1, length = o["r0"], o["r1"], (b - a).length
    place = lambda p, q, t: a + side * p + up * q + axis * t
    rings = [(0.0, 0.0), (r0, 0.0)]
    if part.bend and length > 0.4:
        rings += [(r0 + (r1 - r0) * k, length * k) for k in (0.33, 0.67)]
    rings += [(r1, length), (0.0, length)]
    # Ujung batang tebal dibulatkan.
    if r1 > 0.03 and length > 4 * r1:
        rings[0:2] = [(0.0, -0.45 * r0), (0.7 * r0, -0.28 * r0), (r0, 0.0)]
        rings[-2:] = [(r1, length), (0.7 * r1, length + 0.28 * r1), (0.0, length + 0.45 * r1)]
    return lathe(rings, sides(max(r0, r1), part.fine), place)


def rounded(points: list[Vector], corners: list[int], cap: float) -> list[Vector]:
    """Mengganti tiap sudut dengan lengkung pendek. `corners` = jumlah titik per sudut, sama untuk semua cincin."""
    n = len(points)
    out = []
    for i, p in enumerate(points):
        if corners[i] < 2:
            out.append(p)
            continue
        a, b = points[i - 1] - p, points[(i + 1) % n] - p
        t = min(0.44 * a.length, 0.44 * b.length, cap)
        start, end = p + a.normalized() * t, p + b.normalized() * t
        for k in range(corners[i]):
            u = k / (corners[i] - 1)
            out.append(start * (1 - u) ** 2 + p * 2 * u * (1 - u) + end * u ** 2)
    return out


def inward(points: list[Vector], depth: float) -> list[Vector]:
    n = len(points)
    out = []
    for i, p in enumerate(points):
        e1, e2 = (p - points[i - 1]).normalized(), (points[(i + 1) % n] - p).normalized()
        d = Vector((-e1.y - e2.y, e1.x + e2.x))
        out.append(p + d.normalized() * depth if d.length > 1e-3 else p.copy())
    return out


def panel(o: dict, part: Part) -> bmesh.types.BMesh:
    """Siluet samping yang ditebalkan. Tepinya seperempat elips, sudut siluetnya dibulatkan."""
    opt = o["o"]
    pts = [Vector((z, y)) for z, y in o["p"]]
    pts = [p for i, p in enumerate(pts) if (p - pts[i - 1]).length > 1e-4]
    area = sum(a.x * b.y - b.x * a.y for a, b in zip(pts, pts[1:] + pts[:1]))
    if area < 0:
        pts.reverse()
    n = len(pts)
    wide = o["l"]
    decal = wide <= 0.02
    cap = opt.get("bulat", 0.05)
    corners = []
    for i, p in enumerate(pts):
        a, b = p - pts[i - 1], pts[(i + 1) % n] - p
        turn = abs(a.angle_signed(b, 0.0))
        steps = 1 + math.ceil(turn / math.radians(9 if part.fine else 20))
        corners.append(min(12, steps) if cap > 0 and turn > math.radians(14) and min(a.length, b.length) > 0.03 and not decal else 1)
    half = wide / 2
    mid = half * o["f"]
    rounds = 0 if decal else 8 if opt.get("kulit") and part.fine else 5 if part.fine or wide > 1 else 2
    rings = []
    if rounds == 0:
        rings.append((half, rounded(pts, corners, cap)))
    else:
        for j in range(rounds + 1):
            q = j / rounds * math.pi / 2
            rings.append((mid + (half - mid) * math.sin(q), rounded(inward(pts, o["i"] * (1 - math.cos(q))), corners, cap)))
    bm = bmesh.new()
    cx = o["x"]
    lanes = [[bm.verts.new((cx - x, p.y, p.x)) for p in ring] for x, ring in reversed(rings)]
    lanes += [[bm.verts.new((cx + x, p.y, p.x)) for p in ring] for x, ring in rings]
    m = len(lanes[0])
    for a, b in zip(lanes, lanes[1:]):
        for i in range(m):
            j = (i + 1) % m
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(lanes[0])
    bm.faces.new(lanes[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if opt.get("rongga"):
        bm = carve(bm, opt["rongga"], part.fine)
    return bm


def mesh_object(bm: bmesh.types.BMesh) -> bpy.types.Object:
    mesh = bpy.data.meshes.new("m")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("m", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def evaluated(obj: bpy.types.Object) -> bpy.types.Mesh:
    return obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()


def discard(*objects: bpy.types.Object) -> None:
    for o in objects:
        mesh = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(mesh)


def carve(bm: bmesh.types.BMesh, wells: list, fine: int) -> bmesh.types.BMesh:
    """Memotong rongga roda menembus bodi. Dinding rongganya ditandai supaya berwarna gelap."""
    body = mesh_object(bm)
    cutters = []
    for z, y, r in wells:
        cutter = mesh_object(lathe([(0.0, -1.5), (r, -1.5), (r, 1.5), (0.0, 1.5)], 56 if fine else 28, around("x", (0, y, z))))
        cutters.append(cutter)
        mod = body.modifiers.new("rongga", "BOOLEAN")
        mod.operation, mod.solver, mod.object = "DIFFERENCE", "EXACT", cutter
    out = bmesh.new()
    out.from_mesh(evaluated(body))
    discard(body, *cutters)
    for f in out.faces:
        f.material_index = 0
        for z, y, r in wells:
            if abs(f.normal.x) < 0.3 and all(abs(math.hypot(v.co.z - z, v.co.y - y) - r) < 0.02 for v in f.verts):
                f.material_index = 1
    # Hanya tutup bagian atas rongga. Lingkaran utuh menonjol sampai ke bawah permukaan jalan.
    for z, y, r in wells:
        ring = [out.verts.new((0, y + math.sin(i * math.pi / 12) * r, z + math.cos(i * math.pi / 12) * r)) for i in range(13)]
        for loop in (ring, [out.verts.new(v.co) for v in reversed(ring)]):
            out.faces.new(loop).material_index = 1
    return out


def lip(o: dict, part: Part) -> bmesh.types.BMesh:
    """Bibir rongga roda: potongan cincin berpenampang bulat, terbuka di bawah ambang."""
    r0, r1, y = o["r0"], o["r1"], o["y"]
    start = math.asin(max(-1.0, (o["ambang"] - y) / r1))
    n = 40 if part.fine else 16
    sign = math.copysign(1, o["x"])
    width = o["l"]
    # Penampang dari tepi dalam ke tepi luar: (jari-jari, keluar dari bodi).
    cross = [(r0, -width), (r0, width * 0.42), (r0 + (r1 - r0) * 0.3, width * 0.62), (r1 - (r1 - r0) * 0.2, width * 0.4), (r1, -width * 0.2)]
    bm = bmesh.new()
    rows = []
    for i in range(n + 1):
        a = start + (math.pi - 2 * start) * i / n
        rows.append([bm.verts.new((o["x"] + sign * out, y + math.sin(a) * r, o["z"] + math.cos(a) * r)) for r, out in cross])
    for a, b in zip(rows, rows[1:]):
        for i in range(len(cross) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    outward = sum((f.normal.x * sign * f.calc_area() for f in bm.faces))
    if outward < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def pane(o: dict, part: Part) -> bmesh.types.BMesh:
    a, b, c, d = (Vector(p) for p in o["p"])
    normal = (c - a).cross(d - b).normalized()
    nu, nv = (14, 8) if part.fine and o["cembung"] else (4, 4)
    bm = bmesh.new()
    grid = []
    for j in range(nv + 1):
        v = j / nv
        row = []
        for i in range(nu + 1):
            u = i / nu
            p = (a.lerp(b, u)).lerp(d.lerp(c, u), v)
            row.append(bm.verts.new(p + normal * o["cembung"] * 16 * u * (1 - u) * v * (1 - v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    return bm


def wheel(o: dict, part: Part) -> None:
    x, y, z = o["c"]
    r, w, kind = o["r"], o["l"] / 2, o["jenis"]
    fine = part.fine
    place = around("x", o["c"])
    seg = 64 if fine else 24
    inner = 0.68 if kind == "mobil" else 0.76
    tyre = [(r * inner, -w * 0.86), (r * (inner + 0.08), -w), (r * 0.9, -w), (r * 0.975, -w * 0.78), (r, -w * 0.4), (r, w * 0.4), (r * 0.975, w * 0.78), (r * 0.9, w), (r * (inner + 0.08), w), (r * inner, w * 0.86)]
    if kind != "mobil":
        tyre = [(r * inner, -w * 0.6), (r * 0.86, -w), (r * 0.95, -w * 0.82), (r, 0.0), (r * 0.95, w * 0.82), (r * 0.86, w), (r * inner, w * 0.6)]
    straight(part, lathe(tyre, seg, place), "#17181d", True)
    rim = o["w"]
    if kind == "mobil":
        dish = "#2b2e38" if o["n"] else rim
        for s in (-1, 1):
            straight(part, lathe([(r * 0.7, s * w * 0.9), (r * 0.62, s * w * 0.94), (r * 0.58, s * w * 0.6), (0.0, s * w * 0.55)], seg, place), dish, False)
            straight(part, lathe([(r * 0.71, s * w * 0.84), (r * 0.7, s * w * 1.0), (r * 0.63, s * w * 1.0), (r * 0.62, s * w * 0.8)], seg, place), rim, False)
            straight(part, lathe([(r * 0.2, s * w * 0.5), (r * 0.19, s * w * 0.98), (r * 0.13, s * w * 1.04), (0.0, s * w * 1.04)], 10, place), rim if o["n"] else "#5d636e", False)
            if fine:
                straight(part, lathe([(r * 0.13, s * w * 1.05), (r * 0.1, s * w * 1.08), (0, s * w * 1.08)], 20, place), "#464d5a", False)
                for i in range(5):
                    angle = (i + 0.5) * TAU / 5
                    u, v = r * 0.158 * math.sin(angle), r * 0.158 * math.cos(angle)
                    straight(part, rod({"a": Vector(place(u, v, s * w * 0.92)), "b": Vector(place(u, v, s * w * 1.09)), "r0": 0.011, "r1": 0.009}, part), "#676b75", False)
            for i in range(o["n"]):
                for offset in (-0.095, 0.095) if fine else (0,):
                    spoke(part, place, i / o["n"] * TAU + offset, r * 0.14, r * 0.66, s * w * 0.98, s * w * 0.6, r * 0.055, r * 0.049, rim)
        return
    straight(part, lathe([(r * 0.77, -w * 0.62), (r * 0.68, -w * 0.5), (r * 0.68, w * 0.5), (r * 0.77, w * 0.62)], seg, place), rim, False)
    straight(part, lathe([(0.0, -w * 0.95), (r * 0.16, -w * 0.95), (r * 0.2, -w * 0.5), (r * 0.2, w * 0.5), (r * 0.16, w * 0.95), (0.0, w * 0.95)], 12, place), "#8b9298" if rim == "#c9ced2" else rim, False)
    for i in range(o["n"]):
        a = i / o["n"] * TAU
        if kind == "palang":
            spoke(part, place, a, r * 0.14, r * 0.71, w * 0.42, -w * 0.42, r * 0.075, r * 0.055, rim)
        else:
            t = 0.012 if i % 2 else -0.012
            p, q = Vector(place(math.cos(a) * r * 0.14, math.sin(a) * r * 0.14, t)), Vector(place(math.cos(a + 0.24) * r * 0.7, math.sin(a + 0.24) * r * 0.7, 0))
            straight(part, rod({"a": p, "b": q, "r0": 0.004, "r1": 0.0035}, part), "#dfe3e6", False)


def straight(part: Part, bm: bmesh.types.BMesh, color: str, ink: bool) -> None:
    """Roda tidak ikut dilengkungkan."""
    bend, part.bend = part.bend, None
    part.add(bm, color, ink)
    part.bend = bend


def spoke(part: Part, place, a: float, r0: float, r1: float, front: float, back: float, w0: float, w1: float, color: str) -> None:
    """Palang pelek yang melebar ke tepi, sisi depannya sedikit menyempit."""
    bm = bmesh.new()
    c, s = math.cos(a), math.sin(a)
    at = lambda r, across, t: bm.verts.new(place(c * r - s * across, s * r + c * across, t))
    quads = []
    for r, w in ((r0, w0), (r1, w1)):
        quads.append([at(r, -w, back), at(r, -w * 0.72, front), at(r, w * 0.72, front), at(r, w, back)])
    for i in range(3):
        bm.faces.new((quads[0][i], quads[0][i + 1], quads[1][i + 1], quads[1][i]))
    bm.faces.new((quads[0][3], quads[0][0], quads[1][0], quads[1][3]))
    bm.faces.new(quads[0])
    bm.faces.new(quads[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    straight(part, bm, color, False)


SHAPES = {"kotak": box, "silinder": cylinder, "bola": ball, "batang": rod, "panel": panel, "lengkung": lip, "kaca": pane}


def inked(o: dict) -> bool:
    """Detail setipis stiker tidak diberi garis tepi: garisnya lebih tebal daripada bendanya."""
    if o["t"] == "kotak":
        return min(o["s"]) >= 0.03 and max(o["s"]) >= 0.09
    if o["t"] == "panel":
        return o["l"] > 0.025
    if o["t"] == "silinder":
        return o["l"] > 0.03
    if o["t"] == "batang":
        return max(o["r0"], o["r1"]) > 0.0055
    return o["t"] != "kaca"


# ---------- Penyelesaian ----------

DIRECTIONS = []
for i in range(56):
    h = 1 - 2 * (i + 0.5) / 56
    q = i * 2.399963
    DIRECTIONS.append(Vector((math.cos(q) * math.sqrt(1 - h * h), h, math.sin(q) * math.sqrt(1 - h * h))))


def visible(part: Part) -> list[bool]:
    """Wajah dipertahankan kalau ada sinar dari permukaannya yang lolos keluar tanpa menabrak bagian lain."""
    tree = BVHTree.FromPolygons(part.verts, part.faces, all_triangles=True)
    keep = []
    for f in part.faces:
        a, b, c = (part.verts[i] for i in f)
        n = (b - a).cross(c - a)
        area = n.length / 2
        n.normalize()
        mid = (a + b + c) / 3
        spots = [mid] if area < 4e-4 else [mid, mid.lerp(a, 0.75), mid.lerp(b, 0.75), mid.lerp(c, 0.75)]
        seen = False
        for s in spots:
            for d in DIRECTIONS:
                if d.dot(n) > 0.08 and tree.ray_cast(s + n * 4e-4, d, 12)[0] is None:
                    seen = True
                    break
            if seen:
                break
        keep.append(seen)
    return keep


def lighten(part: Part, limit: int) -> None:
    """Membuang wajah tersembunyi, lalu menggabungkan segitiga di bidang yang hampir rata sampai jumlahnya mendekati `limit`.

    Benda kecil seperti pelat nomor dan gagang pintu tidak disentuh, karena bentuknya langsung rusak.
    """
    keep = range(len(part.faces)) if part.panes else [i for i, seen in enumerate(visible(part)) if seen]
    whole = [i for i in keep if part.small[i]]
    big = [i for i in keep if not part.small[i]]
    ratio = max(0.2, (limit - len(whole)) / max(1, len(big)))
    if ratio >= 1:
        whole, big = list(keep), []
    faces, colors, ink = ([row[i] for i in whole] for row in (part.faces, part.colors, part.ink))
    if big:
        mesh = bpy.data.meshes.new("ringan")
        mesh.from_pydata(part.verts, [], [part.faces[i] for i in big])
        # Warna dan garis tepi dititipkan di material_index, yang ikut terbawa saat wajah digabung.
        mesh.polygons.foreach_set("material_index", [part.colors[i] * 2 + part.ink[i] for i in big])
        obj = bpy.data.objects.new("ringan", mesh)
        bpy.context.collection.objects.link(obj)
        mod = obj.modifiers.new("ringan", "DECIMATE")
        mod.ratio = ratio
        done = evaluated(obj)
        done.calc_loop_triangles()
        base = len(part.verts)
        part.verts.extend(v.co.copy() for v in done.vertices)
        for t in done.loop_triangles:
            mark = done.polygons[t.polygon_index].material_index
            faces.append(tuple(base + v for v in t.vertices))
            colors.append(mark // 2)
            ink.append(bool(mark % 2))
        discard(obj)
    part.faces, part.colors, part.ink = faces, colors, ink


def finish(part: Part, limit: int) -> dict:
    """Meringankan bagian, menghitung normal, lalu menyusun titik unik. Segitiga bergaris tepi ditaruh di depan."""
    was = len(part.faces)
    lighten(part, limit)
    mesh = bpy.data.meshes.new("akhir")
    mesh.from_pydata(part.verts, [], part.faces)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=SHARP)
    obj = bpy.data.objects.new("akhir", mesh)
    bpy.context.collection.objects.link(obj)
    mod = obj.modifiers.new("normal", "WEIGHTED_NORMAL")
    mod.keep_sharp, mod.weight = True, 60
    done = evaluated(obj)
    count = len(part.faces)
    assert len(done.polygons) == count, "jumlah wajah berubah"
    corner = np.zeros(count * 9, np.float32)
    done.corner_normals.foreach_get("vector", corner)
    corner = corner.reshape(-1, 3)
    # Arah kulit garis tepi: satu per titik, supaya garisnya tidak pecah di sudut tajam.
    skin = np.zeros(len(part.verts) * 3, np.float32)
    done.vertex_normals.foreach_get("vector", skin)
    skin = skin.reshape(-1, 3)
    discard(obj)

    index = np.array(part.faces, np.int64)
    points = np.array([tuple(v) for v in part.verts], np.float32)
    order = np.array([i for i in range(count) if part.ink[i]] + [i for i in range(count) if not part.ink[i]], np.int64)
    ink = sum(part.ink)
    corners = index[order].reshape(-1)
    where = (order[:, None] * 3 + np.arange(3)).reshape(-1)
    scale = float(np.abs(points[corners]).max()) / 32767
    rows = np.concatenate([
        np.rint(points[corners] / scale).astype(np.int32),
        np.rint(corner[where] * 127).astype(np.int32),
        np.rint(skin[corners] * 127).astype(np.int32),
        np.repeat(np.array(part.colors, np.int32)[order], 3)[:, None],
    ], axis=1)
    unique, inverse = np.unique(rows, axis=0, return_inverse=True)
    assert len(unique) < 65536
    return {"rows": unique, "index": inverse.reshape(-1).astype(np.uint16), "ink": ink * 3, "scale": scale, "was": was}


def build(shapes: list[dict], bend: dict | None, fine: int, limit: int, panes: bool) -> dict:
    part = Part(bend, fine)
    part.panes = panes
    for o in shapes:
        if o["t"] == "roda":
            wheel(o, part)
        else:
            part.add(SHAPES[o["t"]](o, part), o["w"], inked(o))
    return finish(part, limit)


header: dict = {"warna": palette, "model": {}}
body = bytearray()
for name, model in models.items():
    parts = {}
    note = []
    for key, shapes in model["bagian"].items():
        out = build(shapes, model.get("lekuk"), model["rinci"], model.get("batas", {}).get(key, 65535), key == "kaca")
        rows, index = out["rows"], out["index"]
        at = len(body)
        body += rows[:, 0:3].astype("<i2").tobytes()
        body += index.astype("<u2").tobytes()
        body += rows[:, 3:6].astype("i1").tobytes() + rows[:, 6:9].astype("i1").tobytes() + rows[:, 9].astype("u1").tobytes()
        body += b"\0" * (-len(body) % 4)
        parts[key] = {"dari": at, "titik": len(rows), "sudut": len(index), "tinta": out["ink"], "skala": out["scale"]}
        note.append(f"{key} {len(index) // 3}/{out['was']} (garis {out['ink'] // 3})")
    header["model"][name] = {"data": model["data"], "bagian": parts}
    print(f"{name}: " + ", ".join(note))

assert len(palette) < 256
text = json.dumps(header, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
with open(target, "wb") as f:
    f.write(gzip.compress(struct.pack("<I", len(text)) + text + bytes(body), 9, mtime=0))
print(f"{len(models)} model, {len(body) // 1024} KB, terkompres {len(open(target, 'rb').read()) // 1024} KB")
