"""Scratch wrapper around scripts/verify_demo_catalog.py --live (Wave 1 gate).

The script itself is not changed. This wrapper only:
  1. waits at least 1.05 s between requests to the same host (brief: max 1 request/s per store);
  2. turns an HTTP 200 reply that is not JSON into a 520 reply, so the unmodified
     live_price_issues() reports "product page gone (HTTP 520)" for that reading instead of crashing,
     and prints the URL so the cause can be reported.
"""
import sys
import time
from urllib.parse import urlparse

import httpx

sys.path.insert(0, "scripts")
sys.argv = ["verify_demo_catalog.py", "--live"] + sys.argv[1:]  # extra args (e.g. --only 824-1048) pass through

_last: dict[str, float] = {}
_orig_get = httpx.Client.get


def _get(self, url, *a, **kw):
    host = urlparse(str(url)).netloc
    wait = 1.05 - (time.monotonic() - _last.get(host, 0.0))
    if wait > 0:
        time.sleep(wait)
    try:
        resp = _orig_get(self, url, *a, **kw)
    finally:
        _last[host] = time.monotonic()
    if resp.status_code == 200:
        try:
            resp.json()["product"]["variants"]
        except Exception:
            print(f"NON-JSON 200: {url} -> {resp.url} ({resp.headers.get('content-type')})", file=sys.stderr)
            return httpx.Response(520, request=resp.request)
    return resp


httpx.Client.get = _get

import verify_demo_catalog  # noqa: E402

sys.exit(verify_demo_catalog.main())
