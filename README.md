# cappuccino.pet

Static site for Cappuccino, a dog health and lifestyle magazine.

- This folder is the live site (Cloudflare Pages publishes it as-is). Drafts go in `_private/`.
- The generator lives outside this folder in `Cappuccino/_build/` (run `python3 _build/build.py` from `Cappuccino/`, it writes into this folder).

Articles stay `noindex` with a draft banner until `vet_reviewed=True`.
