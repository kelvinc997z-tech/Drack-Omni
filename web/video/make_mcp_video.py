"""Render a short explainer video (Bahasa Indonesia) on how MCP works.

Usage:  python3 video/make_mcp_video.py   -> writes video/cara-kerja-mcp.mp4
Requires: Pillow, ffmpeg.
"""
import math
import os
import shutil
import subprocess
import sys
import tempfile
from multiprocessing import Pool

from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720          # output size
S = 2                     # supersampling factor
FPS = 30
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "cara-kerja-mcp.mp4")

FONT_DIR = "/usr/share/fonts/truetype/dejavu/"
_font_cache = {}


def font(size, bold=False, mono=False):
    name = ("DejaVuSansMono" if mono else "DejaVuSans") + ("-Bold" if bold else "") + ".ttf"
    key = (name, size)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(FONT_DIR + name, size * S)
    return _font_cache[key]


# ---------- palette ----------
BG = (15, 23, 42)
BG2 = (30, 41, 59)
FG = (241, 245, 249)
MUTED = (148, 163, 184)
ORANGE = (249, 115, 22)
BLUE = (59, 130, 246)
GREEN = (34, 197, 94)
PURPLE = (168, 85, 247)
PINK = (236, 72, 153)
YELLOW = (234, 179, 8)
RED = (239, 68, 68)


# ---------- helpers ----------
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_io(x):
    x = clamp(x)
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def prog(t, start, dur):
    return ease((t - start) / dur)


def mix(c1, c2, a):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * a) for i in range(3))


def fade(c, a, bg=BG):
    return mix(bg, c, clamp(a))


def sc(v):
    return int(round(v * S))


class Canvas:
    def __init__(self):
        self.img = Image.new("RGB", (W * S, H * S), BG)
        self.d = ImageDraw.Draw(self.img)
        # subtle grid background
        for x in range(0, W, 40):
            self.d.line([(sc(x), 0), (sc(x), H * S)], fill=(20, 29, 50), width=S)
        for y in range(0, H, 40):
            self.d.line([(0, sc(y)), (W * S, sc(y))], fill=(20, 29, 50), width=S)

    def text(self, xy, s, size=28, color=FG, a=1.0, bold=False, mono=False, anchor="mm"):
        if a <= 0:
            return
        self.d.text((sc(xy[0]), sc(xy[1])), s, font=font(size, bold, mono),
                    fill=fade(color, a), anchor=anchor)

    def box(self, x, y, w, h, color, a=1.0, r=16, fill_alpha=0.18, width=3):
        if a <= 0:
            return
        self.d.rounded_rectangle([sc(x), sc(y), sc(x + w), sc(y + h)], radius=sc(r),
                                 fill=fade(mix(BG, color, fill_alpha), a),
                                 outline=fade(color, a), width=sc(width))

    def line(self, p1, p2, color, a=1.0, width=3):
        if a <= 0:
            return
        self.d.line([(sc(p1[0]), sc(p1[1])), (sc(p2[0]), sc(p2[1]))],
                    fill=fade(color, a), width=sc(width))

    def arrow(self, p1, p2, color, a=1.0, width=3, head=12, k=1.0):
        """Arrow from p1 to p2, drawn up to fraction k."""
        if a <= 0 or k <= 0:
            return
        x2 = p1[0] + (p2[0] - p1[0]) * k
        y2 = p1[1] + (p2[1] - p1[1]) * k
        self.line(p1, (x2, y2), color, a, width)
        ang = math.atan2(y2 - p1[1], x2 - p1[0])
        pts = [(x2, y2),
               (x2 - head * math.cos(ang - 0.45), y2 - head * math.sin(ang - 0.45)),
               (x2 - head * math.cos(ang + 0.45), y2 - head * math.sin(ang + 0.45))]
        self.d.polygon([(sc(px), sc(py)) for px, py in pts], fill=fade(color, a))

    def dot(self, x, y, r, color, a=1.0):
        if a <= 0:
            return
        self.d.ellipse([sc(x - r), sc(y - r), sc(x + r), sc(y + r)], fill=fade(color, a))

    def pill(self, x, y, s, color, a=1.0, size=18, mono=True):
        """Text pill centered at (x, y)."""
        if a <= 0:
            return
        f = font(size, True, mono)
        tw = f.getlength(s) / S
        pw, ph = tw + 28, size + 18
        self.box(x - pw / 2, y - ph / 2, pw, ph, color, a, r=ph / 2, fill_alpha=0.85, width=2)
        self.text((x, y), s, size, (255, 255, 255), a, bold=True, mono=mono)

    def caption(self, s, a=1.0):
        """Subtitle bar at the bottom."""
        if a <= 0:
            return
        f = font(24)
        tw = f.getlength(s) / S
        pw = tw + 48
        self.d.rounded_rectangle([sc(W / 2 - pw / 2), sc(H - 78), sc(W / 2 + pw / 2), sc(H - 28)],
                                 radius=sc(12), fill=fade((2, 6, 23), a))
        self.text((W / 2, H - 53), s, 24, FG, a)

    def title(self, s, a=1.0, sub=None):
        self.text((W / 2, 64), s, 40, FG, a, bold=True)
        if sub:
            self.text((W / 2, 108), sub, 22, MUTED, a)

    def done(self):
        return self.img.resize((W, H), Image.LANCZOS)


def scene_alpha(t, dur, fin=0.5, fout=0.5):
    return clamp(min(t / fin, (dur - t) / fout))


def captions(cv, t, items, a):
    """items: list of (start, end, text)."""
    for st, en, s in items:
        if st <= t < en:
            ca = clamp(min((t - st) / 0.3, (en - t) / 0.3))
            cv.caption(s, a * ca)


# ---------- scenes ----------
def s_intro(cv, t, dur):
    a = scene_alpha(t, dur, 0.6)
    p = prog(t, 0.2, 1.0)
    # logo: three linked nodes
    cx, cy = W / 2, 250
    for i, col in enumerate([ORANGE, BLUE, GREEN]):
        ang = -math.pi / 2 + i * 2 * math.pi / 3 + t * 0.6
        x, y = cx + 70 * math.cos(ang) * p, cy + 70 * math.sin(ang) * p
        cv.line((cx, cy), (x, y), col, a * p, 4)
        cv.dot(x, y, 20, col, a)
    cv.dot(cx, cy, 30, FG, a * p)
    cv.text((cx, cy), "MCP", 16, BG, a * p, bold=True)
    cv.text((W / 2, 410), "Cara Kerja MCP", 64, FG, a * prog(t, 0.6, 0.8), bold=True)
    cv.text((W / 2, 475), "Model Context Protocol", 30, ORANGE, a * prog(t, 1.0, 0.8))
    cv.text((W / 2, 530), "Penjelasan singkat dalam ±1 menit", 22, MUTED, a * prog(t, 1.4, 0.8))


def s_problem(cv, t, dur):
    a = scene_alpha(t, dur)
    cv.title("Masalahnya: integrasi yang berantakan", a, "Setiap aplikasi AI butuh konektor khusus ke setiap tool")
    apps = ["Chatbot", "IDE AI", "Agen", "Asisten"]
    tools = ["GitHub", "Database", "Slack", "Google Drive", "File lokal"]
    ay = [200 + i * 95 for i in range(len(apps))]
    ty = [180 + i * 85 for i in range(len(tools))]
    for i, n in enumerate(apps):
        pa = a * prog(t, 0.3 + i * 0.12, 0.5)
        cv.box(150, ay[i] - 28, 190, 56, BLUE, pa)
        cv.text((245, ay[i]), n, 22, FG, pa, bold=True)
    for j, n in enumerate(tools):
        pa = a * prog(t, 0.5 + j * 0.12, 0.5)
        cv.box(940, ty[j] - 28, 200, 56, GREEN, pa)
        cv.text((1040, ty[j]), n, 22, FG, pa, bold=True)
    # tangled lines
    k = 0
    for i in range(len(apps)):
        for j in range(len(tools)):
            pl = prog(t, 1.4 + k * 0.07, 0.4)
            col = [RED, ORANGE, YELLOW, PINK][i]
            cv.arrow((340, ay[i]), (940, ty[j]), col, a * 0.75, 2, 8, pl)
            k += 1
    pc = a * prog(t, 3.3, 0.6)
    cv.box(450, 530, 380, 64, RED, pc, fill_alpha=0.35)
    cv.text((640, 562), "4 × 5 = 20 integrasi!", 28, FG, pc, bold=True)
    captions(cv, t, [(0.4, 3.2, "Tanpa standar, tiap pasangan AI ↔ tool harus dibuat sendiri-sendiri."),
                     (3.2, dur, "Mahal, lambat, dan susah dirawat.")], a)


def s_solution(cv, t, dur):
    a = scene_alpha(t, dur)
    cv.title("Solusinya: satu protokol standar", a, "MCP itu seperti \"port USB-C\" untuk aplikasi AI")
    apps = ["Chatbot", "IDE AI", "Agen", "Asisten"]
    tools = ["GitHub", "Database", "Slack", "Google Drive", "File lokal"]
    ay = [200 + i * 95 for i in range(len(apps))]
    ty = [180 + i * 85 for i in range(len(tools))]
    hub = (640, 345)
    ph = a * prog(t, 0.3, 0.7)
    for i, n in enumerate(apps):
        pa = a * prog(t, 0.2 + i * 0.08, 0.4)
        cv.box(150, ay[i] - 28, 190, 56, BLUE, pa)
        cv.text((245, ay[i]), n, 22, FG, pa, bold=True)
        cv.arrow((340, ay[i]), (hub[0] - 95, hub[1]), BLUE, a * 0.9, 3, 10, prog(t, 1.0 + i * 0.1, 0.5))
    for j, n in enumerate(tools):
        pa = a * prog(t, 0.3 + j * 0.08, 0.4)
        cv.box(940, ty[j] - 28, 200, 56, GREEN, pa)
        cv.text((1040, ty[j]), n, 22, FG, pa, bold=True)
        cv.arrow((hub[0] + 95, hub[1]), (940, ty[j]), GREEN, a * 0.9, 3, 10, prog(t, 1.5 + j * 0.1, 0.5))
    pulse = 1 + 0.04 * math.sin(t * 5)
    r = 95 * pulse
    cv.box(hub[0] - r, hub[1] - 60 * pulse, 2 * r, 120 * pulse, ORANGE, ph, r=24, fill_alpha=0.45, width=4)
    cv.text((hub[0], hub[1] - 12), "MCP", 40, FG, ph, bold=True)
    cv.text((hub[0], hub[1] + 28), "standar terbuka", 16, FG, ph)
    pc = a * prog(t, 2.8, 0.6)
    cv.box(450, 530, 380, 64, GREEN, pc, fill_alpha=0.35)
    cv.text((640, 562), "4 + 5 = 9 integrasi", 28, FG, pc, bold=True)
    captions(cv, t, [(0.4, 2.8, "Cukup buat sekali sesuai standar MCP, langsung bisa dipakai di mana saja."),
                     (2.8, dur, "Dari N × M menjadi N + M.")], a)


def s_arch(cv, t, dur):
    a = scene_alpha(t, dur)
    cv.title("Arsitektur: Host, Client, Server", a)
    # Host big box containing LLM + clients
    ph = a * prog(t, 0.2, 0.6)
    cv.box(60, 150, 470, 400, BLUE, ph, r=20, fill_alpha=0.10)
    cv.text((295, 180), "HOST  (mis. Claude Desktop, IDE)", 20, BLUE, ph, bold=True)
    pl = a * prog(t, 0.6, 0.5)
    cv.box(100, 220, 170, 290, PURPLE, pl, fill_alpha=0.3)
    cv.text((185, 340), "LLM", 30, FG, pl, bold=True)
    cv.text((185, 380), "(model AI)", 16, MUTED, pl)
    clients_y = [250, 345, 440]
    servers = [("Server GitHub", "repo, issue, PR"), ("Server Database", "query SQL"), ("Server File", "baca/tulis file")]
    for i, cy in enumerate(clients_y):
        pc = a * prog(t, 1.0 + i * 0.15, 0.5)
        cv.box(320, cy - 32, 170, 64, ORANGE, pc, fill_alpha=0.3)
        cv.text((405, cy), f"MCP Client {i + 1}", 18, FG, pc, bold=True)
        cv.line((270, cy), (320, cy), MUTED, pc, 2)
        ps = a * prog(t, 1.8 + i * 0.2, 0.5)
        cv.box(760, cy - 40, 230, 80, GREEN, ps, fill_alpha=0.3)
        cv.text((875, cy - 12), servers[i][0], 20, FG, ps, bold=True)
        cv.text((875, cy + 16), servers[i][1], 15, MUTED, ps)
        pa = prog(t, 2.3 + i * 0.2, 0.5)
        cv.arrow((490, cy - 8), (760, cy - 8), ORANGE, a, 3, 10, pa)
        cv.arrow((760, cy + 8), (490, cy + 8), GREEN, a, 3, 10, pa)
        cv.text((625, cy - 24), "JSON-RPC", 13, MUTED, a * pa, mono=True)
        # data sources
        pd = a * prog(t, 3.0 + i * 0.15, 0.5)
        cv.line((990, cy), (1040, cy), MUTED, pd, 2)
        cv.box(1040, cy - 26, 170, 52, MUTED, pd, fill_alpha=0.15, width=2)
        cv.text((1125, cy), ["GitHub API", "PostgreSQL", "Disk lokal"][i], 17, FG, pd)
    captions(cv, t, [(0.3, 1.8, "Host = aplikasi AI yang kamu pakai. Di dalamnya ada LLM."),
                     (1.8, 3.4, "Host membuat satu MCP Client untuk tiap MCP Server (koneksi 1:1)."),
                     (3.4, dur, "Server menjembatani ke sumber data atau layanan sebenarnya.")], a)


def s_primitives(cv, t, dur):
    a = scene_alpha(t, dur)
    cv.title("Apa yang ditawarkan sebuah MCP Server?", a, "Tiga \"primitif\" utama")
    cards = [
        ("Tools", "Aksi yang bisa dipanggil AI", ["kirim_email()", "buat_issue()", "query_db()"], ORANGE,
         "dikendalikan model"),
        ("Resources", "Data/konteks untuk dibaca", ["file://laporan.pdf", "db://tabel/users", "log terbaru"], BLUE,
         "dikendalikan aplikasi"),
        ("Prompts", "Template siap pakai", ["/ringkas-pr", "/review-kode", "/buat-laporan"], PURPLE,
         "dipilih pengguna"),
    ]
    for i, (name, desc, ex, col, who) in enumerate(cards):
        x = 110 + i * 365
        p = a * prog(t, 0.4 + i * 0.5, 0.6)
        dy = (1 - p) * 30
        cv.box(x, 160 + dy, 330, 380, col, p, r=20, fill_alpha=0.15)
        cv.text((x + 165, 210 + dy), name, 36, col, p, bold=True)
        cv.text((x + 165, 255 + dy), desc, 18, FG, p)
        for k, e in enumerate(ex):
            pe = a * prog(t, 1.0 + i * 0.5 + k * 0.15, 0.4)
            cv.box(x + 35, 295 + k * 62 + dy, 260, 46, col, pe, r=10, fill_alpha=0.3, width=2)
            cv.text((x + 165, 318 + k * 62 + dy), e, 17, FG, pe, mono=True)
        cv.text((x + 165, 505 + dy), who, 16, MUTED, p)
    captions(cv, t, [(0.4, 2.0, "Tools: fungsi yang bisa dijalankan AI, misalnya kirim email."),
                     (2.0, 3.4, "Resources: data yang bisa dibaca sebagai konteks."),
                     (3.4, dur, "Prompts: template instruksi yang bisa dipilih pengguna.")], a)


def s_flow(cv, t, dur):
    a = scene_alpha(t, dur)
    cv.title("Alurnya, langkah demi langkah", a)
    lanes = [("Pengguna", 140, PINK), ("Host + LLM", 400, PURPLE), ("MCP Client", 660, ORANGE),
             ("MCP Server", 920, GREEN), ("API Cuaca", 1150, MUTED)]
    top, bot = 140, 600
    for name, x, col in lanes:
        cv.box(x - 85, top - 20, 170, 46, col, a, r=12, fill_alpha=0.35, width=2)
        cv.text((x, top + 3), name, 18, FG, a, bold=True)
        for y in range(top + 40, bot, 14):
            cv.line((x, y), (x, y + 6), (51, 65, 85), a, 2)
    X = {n: x for n, x, _ in lanes}
    # (start, from, to, label, color, caption)
    steps = [
        (0.5, "MCP Client", "MCP Server", "1. initialize", ORANGE, "1. Saat aplikasi dibuka, client & server berkenalan (handshake + kemampuan)."),
        (2.6, "MCP Client", "MCP Server", "2. tools/list", ORANGE, "2. Client menanyakan daftar tool yang tersedia."),
        (4.4, "MCP Server", "MCP Client", "[get_weather, ...]", GREEN, "   Server membalas: ada tool get_weather(kota)."),
        (6.2, "Pengguna", "Host + LLM", "3. \"Cuaca Jakarta?\"", PINK, "3. Pengguna bertanya. LLM melihat daftar tool & memilih get_weather."),
        (8.4, "Host + LLM", "MCP Client", "pakai get_weather", PURPLE, "   (Biasanya pengguna diminta izin dulu sebelum tool dijalankan.)"),
        (10.2, "MCP Client", "MCP Server", "4. tools/call", ORANGE, "4. Client mengirim permintaan tools/call ke server."),
        (12.0, "MCP Server", "API Cuaca", "GET /weather", GREEN, "   Server menjalankan aksinya ke layanan sebenarnya."),
        (13.6, "API Cuaca", "MCP Server", "31°C, cerah", MUTED, "   Hasilnya dikembalikan..."),
        (15.0, "MCP Server", "MCP Client", "5. result", GREEN, "5. ...ke client, lalu diteruskan ke LLM sebagai konteks."),
        (16.6, "MCP Client", "Host + LLM", "hasil tool", ORANGE, ""),
        (18.0, "Host + LLM", "Pengguna", "\"Jakarta 31°C, cerah ☀\"", PURPLE, "6. LLM menyusun jawaban akhir untuk pengguna."),
    ]
    row_h = 40
    for idx, (st, f, to, label, col, _) in enumerate(steps):
        y = 200 + idx * row_h
        k = prog(t, st, 0.8)
        if k <= 0:
            continue
        x1, x2 = X[f], X[to]
        cv.arrow((x1, y), (x2, y), col, a, 3, 10, k)
        cv.text(((x1 + x2) / 2, y - 12), label, 14, FG, a * k, bold=True, mono=True)
        if k < 1:  # travelling packet
            cv.dot(x1 + (x2 - x1) * k, y, 7, (255, 255, 255), a)
    captions(cv, t, [(st, (steps[i + 1][0] if i + 1 < len(steps) else dur), c)
                     for i, (st, _, _, _, _, c) in enumerate(steps) if c], a)


def s_jsonrpc(cv, t, dur):
    a = scene_alpha(t, dur)
    cv.title("Di balik layar: pesan JSON-RPC 2.0", a)
    req = ['{', '  "jsonrpc": "2.0",', '  "id": 7,', '  "method": "tools/call",', '  "params": {',
           '    "name": "get_weather",', '    "arguments": {', '      "kota": "Jakarta"', '    }', '  }', '}']
    res = ['{', '  "jsonrpc": "2.0",', '  "id": 7,', '  "result": {', '    "content": [{', '      "type": "text",',
           '      "text": "31°C, cerah"', '    }]', '  }', '}']
    for col_i, (lines, x, col, head) in enumerate([(req, 90, ORANGE, "Request  (Client → Server)"),
                                                    (res, 670, GREEN, "Response  (Server → Client)")]):
        p = a * prog(t, 0.3 + col_i * 1.6, 0.6)
        cv.box(x, 140, 520, 420, col, p, r=16, fill_alpha=0.08)
        cv.text((x + 260, 168), head, 20, col, p, bold=True)
        for i, ln in enumerate(lines):
            pl = a * prog(t, 0.5 + col_i * 1.6 + i * 0.08, 0.3)
            hl = ("tools/call" in ln or "get_weather" in ln or "31°C" in ln)
            cv.text((x + 30, 205 + i * 31), ln, 19, YELLOW if hl else FG, pl, mono=True, anchor="lm")
    captions(cv, t, [(0.3, 1.9, "Semua komunikasi memakai format JSON-RPC 2.0."),
                     (1.9, 3.6, "Setiap request punya id, dan response membalas dengan id yang sama."),
                     (3.6, dur, "Transport: stdio untuk server lokal, Streamable HTTP untuk server remote.")], a)


def s_outro(cv, t, dur):
    a = scene_alpha(t, dur, 0.5, 0.8)
    cv.title("Ringkasnya", a)
    pts = [
        (ORANGE, "MCP = standar terbuka untuk menghubungkan AI ke data & tool"),
        (BLUE, "Host → Client → Server, berbicara lewat JSON-RPC"),
        (GREEN, "Server menyediakan Tools, Resources, dan Prompts"),
        (PURPLE, "Buat sekali, bisa dipakai di banyak aplikasi AI"),
    ]
    for i, (col, s) in enumerate(pts):
        p = a * prog(t, 0.4 + i * 0.45, 0.5)
        x = 230 - (1 - p) * 40
        cv.dot(x, 200 + i * 80, 12, col, p)
        cv.text((x + 30, 200 + i * 80), s, 27, FG, p, anchor="lm")
    pe = a * prog(t, 2.6, 0.7)
    cv.text((W / 2, 560), "Pelajari lebih lanjut: modelcontextprotocol.io", 24, ORANGE, pe, bold=True)


SCENES = [
    (s_intro, 3.5),
    (s_problem, 6.0),
    (s_solution, 5.5),
    (s_arch, 6.0),
    (s_primitives, 5.5),
    (s_flow, 21.0),
    (s_jsonrpc, 6.5),
    (s_outro, 5.5),
]


def render_frame(args):
    n, path = args
    t = n / FPS
    acc = 0.0
    for fn, dur in SCENES:
        if t < acc + dur:
            cv = Canvas()
            fn(cv, t - acc, dur)
            # progress bar
            total = sum(d for _, d in SCENES)
            cv.d.rectangle([0, H * S - sc(5), int(W * S * t / total), H * S], fill=ORANGE)
            cv.done().save(os.path.join(path, f"f{n:05d}.png"), compress_level=1)
            return
        acc += dur


def main():
    total = sum(d for _, d in SCENES)
    nframes = int(total * FPS)
    tmp = tempfile.mkdtemp(prefix="mcpvid_")
    try:
        with Pool() as pool:
            for i, _ in enumerate(pool.imap_unordered(render_frame, [(n, tmp) for n in range(nframes)], chunksize=8)):
                if i % 150 == 0:
                    print(f"{i}/{nframes}", file=sys.stderr, flush=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS),
                        "-i", os.path.join(tmp, "f%05d.png"),
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20",
                        "-movflags", "+faststart", OUT], check=True)
        print("wrote", OUT)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--preview":
        # render one still per scene for quick checks
        outdir = sys.argv[2]
        os.makedirs(outdir, exist_ok=True)
        acc = 0.0
        for fn, dur in SCENES:
            cv = Canvas()
            fn(cv, dur - 0.9, dur)
            cv.done().save(os.path.join(outdir, f"{fn.__name__}.png"))
            acc += dur
    else:
        main()
