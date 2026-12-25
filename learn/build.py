#!/usr/bin/env python3
"""Checks every piece of code on the learning site with the real compiler, then writes the site to _site/.

    learn/build.py [OUT]

Needs `blood` on the PATH and nothing else. In site/index.html:

    {{code FILE#REGION}}      the lines between `//#region REGION` and `//#end`; `//@name` at the end of a line
                              becomes data-at="name", which the animations point at
    {{code FILE@TEXT}}        the definition whose first line contains TEXT, up to its closing brace
    {{refused NAME}}          refused/NAME.blood and what the compiler says about it
    {{exercise FILE}}         an exercise as the reader gets it, and its solution
"""
import html, pathlib, re, shutil, subprocess, sys, tempfile, zipfile

HERE = pathlib.Path(__file__).resolve().parent
KEYWORDS = set("""as break catch const continue defer else enum errdefer fail fails false fn for fork from if impl in is
layer let linear loop match move mut namespace needs priv provide pub return scope service struct test trait true try
type view while""".split())
TOKEN = re.compile(r'(?P<com>//.*)|(?P<str>"(?:\\.|\$\{(?:[^{}"]|"[^"]*")*\}|[^"\\])*"|\'[^\']*\')|(?P<num>\b\d[\d_]*\w*)|(?P<word>[A-Za-z_]\w*)')


def blood(where, *args):
    r = subprocess.run(["blood", *args], cwd=where, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def need(ok, what, output=""):
    if not ok:
        sys.exit(f"build.py: {what}\n{output}")


def colour(line):
    def one(m):
        text = html.escape(m.group(), quote=False)
        kind = m.lastgroup
        if kind == "word":
            kind = "key" if text in KEYWORDS else "typ" if text[0].isupper() else None
        return f'<i class="{kind}">{text}</i>' if kind else text
    out, at = [], 0
    for m in TOKEN.finditer(line):
        out += [html.escape(line[at:m.start()], quote=False), one(m)]
        at = m.end()
    return "".join(out) + html.escape(line[at:], quote=False)


def listing(text):
    rows = []
    for line in text.strip("\n").split("\n"):
        m = re.search(r"\s*//@(\w+)$", line)
        at = f' data-at="{m[1]}"' if m else ""
        rows.append(f'<span class="ln"{at}>{colour(line[:m.start()] if m else line) or " "}</span>')
    return '<pre class="code" tabindex="0"><code>' + "".join(rows) + "</code></pre>"


def code(ref):
    if "#" in ref:
        file, region = ref.split("#")
        m = re.search(rf"^//#region {region}\n(.*?)^//#end", (HERE / file).read_text(), re.S | re.M)
    else:
        file, first = ref.split("@", 1)
        m = re.search(rf"^([^\n]*{re.escape(first)}.*?^\}})$", (HERE / file).read_text(), re.S | re.M)
    need(m, f"no such code: {ref}")
    return listing(m[1])


def refused(name):
    source = (HERE / "refused" / f"{name}.blood").read_text()
    with tempfile.TemporaryDirectory() as d:
        d = pathlib.Path(d)
        (d / "package.blood").write_text('Package { name: "refused", toolchain: "0.0.23" }\n')
        (d / "refused.blood").write_text(source)
        status, output = blood(d, "check")
    m = re.search(rf"rejected {name}: (.*?) \(refused[.:]", output)
    need(status == 1 and m and "error: 1 definition" in output or m and name == "loop_arity_mismatch",
         f"{name}: wanted exactly that refusal", output)
    line = int(re.search(r"at refused\.blood:(\d+):", output)[1])
    lines = source.rstrip("\n").split("\n")
    lines[line - 1] += " //@refused"
    said = re.sub(r"`([^`]+)`", r"<code>\1</code>", html.escape(m[1], quote=False))
    return (f'<div class="refused"><h3>What the compiler refuses</h3>{listing(chr(10).join(lines[2:]))}'
            f'<p class="said"><b>{name}</b> {said}</p></div>')


STUB = re.compile(r"^( *)//@stub ([^\n]*)\n(.*?)^ *//@end\n", re.S | re.M)


def exercise(name):
    text = (HERE / "exercises" / f"{name}.blood").read_text()
    need(STUB.search(text), f"{name}: no //@stub")
    start = STUB.sub(r"\1// Your turn.\n\1\2\n", text)
    return start, STUB.sub(r"\3", text)


def exercise_html(name):
    start, solution = exercise(name)
    body = lambda t: listing(t.split("\n", 2)[2])
    return f'{body(start)}<details><summary>Show a solution</summary>{body(solution)}</details>'


def check_code():
    for package in ("lessons", "exercises"):
        for verb in ("check", "test"):
            status, output = blood(HERE / package, verb)
            need(status == 0, f"{package}: blood {verb}", output)


def pack_exercises(out):
    """The exercises with the solutions taken out. Each has to compile, and to fail its test."""
    names = sorted(p.stem for p in (HERE / "exercises").glob("[!.]*.blood") if p.stem != "package")
    with tempfile.TemporaryDirectory() as d:
        d = pathlib.Path(d)
        shutil.copy(HERE / "exercises/package.blood", d)
        for n in names:
            (d / f"{n}.blood").write_text(exercise(n)[0])
        status, output = blood(d, "check")
        need(status == 0, "the unsolved exercises do not compile", output)
        status, output = blood(d, "test")
        need(f"passed=0 failed={len(names)} " in output, "an unsolved exercise passes", output)
        with zipfile.ZipFile(out / "blood-exercises.zip", "w", zipfile.ZIP_DEFLATED) as z:
            for p in sorted(d.glob("[!.]*.blood")):
                z.writestr(zipfile.ZipInfo(f"blood-exercises/{p.name}"), p.read_text())


def main():
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else HERE / "_site").resolve()
    if out.exists():
        need((out / "learn.js").exists() or not any(out.iterdir()), f"{out} is not a site of ours: not deleting it")
        shutil.rmtree(out)
    check_code()
    shutil.copytree(HERE / "site", out)
    pack_exercises(out)
    page = (out / "index.html").read_text()
    kinds = {"code": code, "refused": refused, "exercise": exercise_html}
    page = re.sub(r"\{\{(\w+) (.+?)\}\}", lambda m: kinds[m[1]](m[2]), page)
    # Every step of an animation has to point at a line that exists, in its own figure.
    for figure in re.findall(r'<figure class="play".*?</figure>', page, re.S):
        have = set(re.findall(r'class="ln" data-at="(\w+)"', figure))
        want = set(re.findall(r'<li data-at="(\w+)"', figure))
        need(want <= have, f"steps without a line: {want - have}")
    (out / "index.html").write_text(page)
    print(f"checked and written: {out}")


if __name__ == "__main__":
    main()
