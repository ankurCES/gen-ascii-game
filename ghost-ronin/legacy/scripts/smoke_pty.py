#!/usr/bin/env python3
"""Drive the release binary in a pty, reconstruct the screen, assert the game reaches gameplay."""
import os, pty, re, select, struct, sys, termios, time, fcntl

BIN = os.path.join(os.path.dirname(__file__), "..", "target", "release", "ghost-ronin")

def spawn(cols=140, rows=44):
    env = dict(os.environ); env.update({"GR_NO_AUDIO": "1", "GR_FPS": "1"})
    pid, fd = pty.fork()
    if pid == 0:
        os.execvpe(BIN, [BIN], env)
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
    return pid, fd

def drain(fd, secs):
    out = b""; end = time.time() + secs
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.05)
        if r:
            try: d = os.read(fd, 65536)
            except OSError: break
            if not d: break
            out += d
    return out

PAT = re.compile(r'\x1b\[([0-9;?]*)([A-Za-z])')
def screen(data, cols=140, rows=44):
    s = data.decode("utf-8", "replace")
    grid = [[" "] * cols for _ in range(rows)]
    r = c = pos = 0
    def seg(t):
        nonlocal r, c
        for ch in t:
            if ch == "\n": r += 1; c = 0
            elif ch == "\r": c = 0
            else:
                if 0 <= r < rows and 0 <= c < cols: grid[r][c] = ch
                c += 1
    for m in PAT.finditer(s):
        seg(s[pos:m.start()])
        if m.group(2) == "H":
            p = m.group(1).split(";"); r = int(p[0] or 1) - 1; c = int(p[1] or 1) - 1 if len(p) > 1 else 0
        pos = m.end()
    seg(s[pos:])
    return ["".join(row).rstrip() for row in grid]

def main():
    pid, fd = spawn()
    buf = drain(fd, 0.8)
    assert any("BEGIN THE GHOST" in l for l in screen(buf)), "title menu missing"
    os.write(fd, b"e")
    for _ in range(12):
        buf += drain(fd, 0.3); os.write(fd, b"e")
    buf += drain(fd, 0.8); os.write(fd, b"e"); buf += drain(fd, 1.0)   # card
    for _ in range(8):
        os.write(fd, b"e"); buf += drain(fd, 0.45)                     # intro lines
    buf += drain(fd, 0.5)
    rows = screen(buf)
    hud = rows[-1]
    assert "VILLAGE OF EMBERS" in hud, f"HUD missing: {hud!r}"
    assert "HP" in rows[-2] and "H50" in rows[-2] and "MERCY" not in rows[-2] and "SP" in rows[-2], f"status bar missing: {rows[-2]!r}"
    for _ in range(10):
        os.write(fd, b"d"); buf += drain(fd, 0.1)
    os.write(fd, b"j"); buf += drain(fd, 0.4)
    os.write(fd, b"\x03"); time.sleep(0.2)
    try: os.close(fd)
    except OSError: pass
    os.waitpid(pid, 0)
    print("SMOKE OK — title, prologue, level card, chapter I gameplay, movement and strike all ran")

if __name__ == "__main__":
    main()
