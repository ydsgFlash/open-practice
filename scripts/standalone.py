"""Bundle the static quiz app and selected catalog into a portable HTML file."""
import json
import re
import sys
from pathlib import Path

site, output = map(Path, sys.argv[1:])
read = lambda name: (site / name).read_text(encoding="utf-8")
html = read("index.html")
catalog = json.loads(read("banks/catalog.json"))
banks = {r["id"]: json.loads(read(f'banks/{r["id"]}.json')) for r in catalog}
js = read("core.mjs") + "\n" + read("app.js")
js = re.sub(r"^import .*?;\n|^export ", "", js, flags=re.M)
js = js.replace("const blob=new Blob", "if (window.OfflineFiles) { OfflineFiles.exportProgress(JSON.stringify({...progress,bankId})); return; }\n  const blob=new Blob")
js += "\nconst catalog=" + json.dumps(catalog, ensure_ascii=False) + ";"
js += "\nconst banks=" + json.dumps(banks, ensure_ascii=False) + ";"
js += """
const picker=document.getElementById('bank-picker');
const bankId=new URLSearchParams(location.search).get('bank') || localStorage.getItem('portable-bank') || catalog[0].id;
const current=banks[bankId] ? bankId : catalog[0].id;
for (const entry of catalog) picker.add(new Option(entry.title,entry.id));
picker.value=current;
picker.onchange=()=>{localStorage.setItem('portable-bank',picker.value);location.hash='papers'; if (window.OfflineFiles) OfflineFiles.reopen(); else location.reload();};
startPractice(banks[current],current);
"""
html = re.sub(r'<link[^>]*(?:rel="(?:manifest|apple-touch-icon|icon)")[^>]*>', '', html)
html = re.sub(r'<script[^>]*src="mobile.mjs"[^>]*></script>', '', html)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>'+read("style.css")+'</style>')
html = html.replace('<script type="module" src="start.mjs"></script>', '<script type="module">'+re.sub(r'</script',r'<\\/script',js,flags=re.I)+'</script>')
html = re.sub(r'<footer class="site-footer">.*?</footer>', '<footer class="site-footer">离线刷题室</footer>', html, flags=re.S)
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(html,encoding="utf-8")
