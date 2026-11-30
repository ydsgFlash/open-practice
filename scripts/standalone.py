"""Bundle the web app and its built-in library into one offline document."""
import json
import re
import sys
from pathlib import Path

site, output = map(Path, sys.argv[1:])
read = lambda name: (site / name).read_text(encoding="utf-8")
html = read("index.html")
catalog = json.loads(read("banks/catalog.json"))
banks = {r["id"]: json.loads(read(f'banks/{r["id"]}.json')) for r in catalog}
bundle = json.dumps({"catalog": catalog, "banks": banks}, ensure_ascii=False)
js = "globalThis.openPracticeBundle=" + bundle + ";\n"
for name in ("core.mjs", "banks.mjs", "materials.mjs", "bank-editor.mjs", "docx.mjs", "question-import.mjs", "words.mjs", "exam.mjs", "review.mjs", "backup.mjs", "app.js", "start.mjs"):
    js += re.sub(r"^import .*?;\n|^export ", "", read(name), flags=re.M) + "\n"
html = re.sub(r'<link[^>]*(?:rel="(?:manifest|apple-touch-icon|icon)")[^>]*>', '', html)
html = re.sub(r'<script[^>]*src="mobile.mjs"[^>]*></script>', '', html)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>'+read("style.css")+'</style>')
js = re.sub(r'</script',r'<\\/script',js,flags=re.I)
html = html.replace('<script type="module" src="start.mjs"></script>', '<script type="module">'+js+'</script>')
html = re.sub(r'^[ \t]*<footer class="site-footer">.*?</footer>', '', html, flags=re.S|re.M)
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(html,encoding="utf-8")
