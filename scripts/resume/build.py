"""Renders resume.html to a one-page US Letter PDF, choosing the type size that fills the page.
Run with a Python that has Playwright: python build.py"""
import glob, os, pathlib, shutil
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent / 'public' / 'Mohamed_Hasim_Resume.pdf'
chrome = sorted(glob.glob(os.path.expanduser('~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome')))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=chrome[-1] if chrome else None)
    page = browser.new_page(viewport={'width': 816, 'height': 1056})
    page.goto((HERE / 'resume.html').as_uri())
    page.evaluate('document.fonts.ready')
    fits = 'document.querySelector("main").offsetHeight <= 1056 - 2 * 0.46 * 96'
    best = None
    # Largest type that still fits, then open the spacing until the page is full.
    for size in [s / 10 for s in range(95, 116)]:
        page.evaluate(f'document.documentElement.style.setProperty("--size", "{size}pt")')
        if page.evaluate(fits):
            best = size
    assert best, 'content does not fit one page'
    page.evaluate(f'document.documentElement.style.setProperty("--size", "{best}pt")')
    gap = 1.0
    for step in range(100, 221, 5):
        page.evaluate(f'document.documentElement.style.setProperty("--gap", "{step / 100}")')
        if not page.evaluate(fits):
            break
        gap = step / 100
    page.evaluate(f'document.documentElement.style.setProperty("--gap", "{gap}")')
    fill = page.evaluate('document.querySelector("main").offsetHeight / (1056 - 2 * 0.46 * 96)')
    page.pdf(path=str(OUT), prefer_css_page_size=True, print_background=True)
    browser.close()

shutil.copy(OUT, pathlib.Path.home() / 'Mohamed_Hasim_Resume_AI_Engineer.pdf')
print(f'size {best}pt, spacing {gap}, page filled {fill:.0%}')
