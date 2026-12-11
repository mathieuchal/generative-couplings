# Generative Couplings via Majorization–Minimization — project page

Project page for the paper *Generative Couplings via Majorization–Minimization* (MMC),
[arXiv:2612.10032](https://arxiv.org/abs/2612.10032). Code: [majorization-minimization-couplings](https://github.com/mathieuchal/majorization-minimization-couplings).

Static site, served with GitHub Pages from the root of the `main` branch; no build step. Open `index.html` locally to preview.

## Layout

- `index.html`: the page (MathJax 3 and Computer Modern web fonts from CDNs, Font Awesome bundled).
- `static/css/style.css`: styles, following the colours and boxes of the paper.
- `static/js/mmlib.js`: small numerical and drawing helpers (seeded random numbers, Hungarian algorithm).
- `static/js/figures.js`: the interactive figures, computed in the browser.
- `static/data/debias_curves.js`: precomputed curves of the attraction/repulsion figure, written by
  `tools/build_debias_curves.py` (`python tools/build_debias_curves.py`, needs NumPy and SciPy).
- `static/images/`: paper figures, the teaser animation and ImageNet samples (`samples/`: first ten seeds per class).
