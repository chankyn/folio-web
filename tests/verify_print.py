"""Optional end-to-end check. Requires Playwright Chromium and pdftotext."""
from pathlib import Path
import re
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'docs'


def serve(route):
    path = root / route.request.url.split('?', 1)[0].split('/', 3)[-1]
    if path.is_file() and root in path.resolve().parents:
        route.fulfill(path=path)
    else:
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(service_workers='block')
    page.route('**/*', serve)
    page.goto('https://folio.test/index.html')
    page.wait_for_selector('#editor .folio-page-body')
    page.evaluate("""() => {
        window.print = () => {};
        const editor = document.querySelector('#editor');
        editor.innerHTML = Array.from({length: 24}, (_, i) =>
          '<div class="exam-item" style="height:165px"><p>Q' +
          String(i+1).padStart(2,'0') + '</p><p>a) Uno</p><p>b) Dos</p></div>' +
          (i === 6 ? '<div data-pagebreak="1"></div>' : '')).join('');
        editor.dispatchEvent(new Event('input',{bubbles:true}));
        document.querySelector('#pagePreview').click();
    }""")
    pages = page.locator('#editor > .folio-preview-page')
    assert pages.evaluate_all("""ps => ps.length > 2 && ps.every((p,i) =>
        !i || (p.getBoundingClientRect().top > ps[i-1].getBoundingClientRect().bottom &&
        p.getBoundingClientRect().left === ps[0].getBoundingClientRect().left))""")

    def read(selector):
        return [re.findall(r'Q\d+', s) for s in page.locator(selector + ' > article').all_text_contents()]

    expected = read('#editor')
    assert sum(expected, []) == [f'Q{i:02}' for i in range(1,25)]
    assert any(p and p[0] == 'Q08' for p in expected)
    assert read('#pagesContent') == expected
    page.evaluate("document.querySelector('#pagesPrint').click()")
    assert read('#printPages') == expected
    pdf = page.pdf(prefer_css_page_size=True, display_header_footer=False)
    text = subprocess.check_output(['pdftotext', '-layout', '-', '-'], input=pdf).decode()
    assert [re.findall(r'Q\d+', s) for s in text.split('\f')[:-1]] == expected
    print('OK', expected)
    browser.close()
