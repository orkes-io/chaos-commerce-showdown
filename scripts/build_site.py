#!/usr/bin/env python3
"""Build the hosted storefronts for a given base path, the way .github/workflows/pages.yml does.

GitHub Pages serves the stores under /<repo>/<store>/. orkes.io serves a copy of the site
under /demos/chaos-commerce/<store>/ from prebuilt files in the marketing site, and this
builds those files. Each store's frontend comes from runs/<run>/ with
deploy/patches/<store>-frontend.patch applied, pointed at its Lambda function URL. The
URLs are read from Terraform outputs and never written to the repo.

usage: build_site.py --base /demos/chaos-commerce [--out .state/site] [--noindex] [store ...]
       (no stores = every store in deploy/stores.json)

- GitHub-Pages-only files (.nojekyll, 404.html) are dropped.
- Relative src/href values in each store's index.html become absolute (<base>/<store>/...),
  because orkes.io also serves /demos/chaos-commerce/<store> without a trailing slash.
- --noindex adds <meta name="robots" content="noindex"> after the charset tag. The orkes.io
  copies of the stores carry it; the landing page is the only page meant for search.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PAGES_ONLY = (".nojekyll", "404.html")
ATTR = re.compile(r'\b(src|href)="([^"]*)"')
KEEP = re.compile(r"^(?:/|#|[a-zA-Z][a-zA-Z0-9+.-]*:)")  # absolute paths, fragments, http:, data:, mailto: ...
CHARSET = re.compile(r'^([ \t]*)<meta charset="[^"]*"\s*(/?)>[ \t]*$', re.I | re.M)


def absolutize(html: str, prefix: str) -> str:
    def fix(m):
        attr, val = m.group(1), m.group(2)
        if not val or KEEP.match(val):
            return m.group(0)
        return f'{attr}="{prefix}{val[2:] if val.startswith("./") else val}"'
    return ATTR.sub(fix, html)


def add_noindex(html: str) -> str:
    if 'name="robots"' in html:
        return html
    m = CHARSET.search(html)
    if not m:
        return html.replace("</head>", '<meta name="robots" content="noindex">\n</head>', 1)
    tag = f'{m.group(1)}<meta name="robots" content="noindex"{" />" if m.group(2) else ">"}'
    return html[:m.end()] + "\n" + tag + html[m.end():]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True, help="URL path the site is served under, e.g. /demos/chaos-commerce")
    ap.add_argument("--out", default=str(REPO / ".state" / "site"))
    ap.add_argument("--noindex", action="store_true", help="add a robots noindex tag to each store's index.html")
    ap.add_argument("stores", nargs="*")
    a = ap.parse_args()
    base = "/" + a.base.strip("/")
    stores = json.loads((REPO / "deploy" / "stores.json").read_text())
    unknown = set(a.stores) - set(stores)
    if unknown:
        sys.exit(f"not in deploy/stores.json: {', '.join(sorted(unknown))}")
    urls = json.loads(subprocess.run(["terraform", f"-chdir={REPO / 'infra'}", "output", "-json", "function_urls"],
                                     capture_output=True, text=True, check=True).stdout)
    out, work = Path(a.out), REPO / ".state" / "site-build"
    for store in a.stores or sorted(stores):
        cfg = stores[store]
        src, dst = REPO / cfg["frontend_dir"], work / store
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(src, dst, ignore=shutil.ignore_patterns("node_modules", "dist", ".git"))
        patch = REPO / "deploy" / "patches" / f"{store}-frontend.patch"
        if patch.exists():
            subprocess.run(["git", "apply", f"--directory={dst.relative_to(REPO)}", str(patch)], cwd=REPO, check=True)
        prefix = f"{base}/{store}/"
        env = {**os.environ, cfg["frontend_api_env"]: urls[store].rstrip("/"), "BASE_PATH": prefix}
        subprocess.run(cfg["frontend_build"], shell=True, cwd=dst, env=env, check=True)
        target = out / store
        if target.exists():
            shutil.rmtree(target)
        shutil.copytree(dst / cfg["frontend_dist"], target)
        for name in PAGES_ONLY:
            (target / name).unlink(missing_ok=True)
        index = target / "index.html"
        html = absolutize(index.read_text(), prefix)
        index.write_text(add_noindex(html) if a.noindex else html)
        print(f"{store}: built for {prefix} -> {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
