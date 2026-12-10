from app.services.docs_export import md_to_html, md_to_pdf


def test_md_to_html():
    html = md_to_html("Doc", "# Head\n\n**bold** and `code`\n\n```sh\necho hi\n```")
    assert "<h1>Doc</h1>" in html
    assert "<h1>Head</h1>" in html
    assert "<strong>bold</strong>" in html
    assert "<code>code</code>" in html
    assert "<pre><code>echo hi" in html


def test_md_to_pdf():
    pdf = md_to_pdf("Doc", "line one\nline two")
    assert pdf.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf
    assert b"line one" in pdf
