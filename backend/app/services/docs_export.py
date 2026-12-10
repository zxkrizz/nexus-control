import re


def md_to_html(title: str, content: str) -> str:
    lines = content.splitlines()
    out: list[str] = [f"<h1>{title}</h1>"]
    in_code = False
    for line in lines:
        if line.startswith("```"):
            in_code = not in_code
            out.append("<pre><code>" if in_code else "</code></pre>")
            continue
        if in_code:
            out.append(line.replace("&", "&amp;").replace("<", "&lt;"))
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", line)
        if m:
            level = len(m.group(1))
            out.append(f"<h{level}>{m.group(2)}</h{level}>")
            continue
        escaped = line.replace("&", "&amp;").replace("<", "&lt;")
        escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped)
        escaped = re.sub(r"`(.+?)`", r"<code>\1</code>", escaped)
        out.append(f"<p>{escaped}</p>" if line.strip() else "")
    return "<!doctype html><html><head><meta charset='utf-8'><title>" + title + "</title></head><body>" + "".join(out) + "</body></html>"


def md_to_pdf(title: str, content: str) -> bytes:
    text_lines = [title] + [l for l in content.splitlines() if l.strip()]
    # Minimal single-page-per-chunk PDF: place text lines with simple escaping.
    chunks: list[list[str]] = []
    current: list[str] = []
    y = 780
    for line in text_lines:
        if y < 60:
            chunks.append(current)
            current = []
            y = 780
        safe = line.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")
        current.append(f"BT /F1 11 Tf 1 0 0 1 56 {y} Tm ({safe[:110]}) Tj ET")
        y -= 16
    if current:
        chunks.append(current)

    pages: list[bytes] = []
    offsets: list[int] = []
    pdf = bytearray()
    pdf += b"%PDF-1.4\n"
    obj_count = 2 + 2 * len(chunks)  # catalog, pages, then per page (page + content)
    # Build objects sequentially
    bodies: list[bytes] = []
    # 1: catalog, 2: pages tree
    kids = " ".join(f"{3 + i * 2} 0 R" for i in range(len(chunks)))
    bodies.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    bodies.append(f"<< /Type /Pages /Kids [{kids}] /Count {len(chunks)} >>".encode())
    for i, lines in enumerate(chunks):
        stream = "\n".join(lines).encode()
        bodies.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents {4 + i * 2 + 1} 0 R /Resources << /Font << /F1 {obj_count} 0 R >> >> >>".encode()
        )
        bodies.append(f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream")
    bodies.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")

    for i, body in enumerate(bodies):
        offsets.append(len(pdf))
        pdf += f"{i + 1} 0 obj\n".encode() + body + b"\nendobj\n"
    xref_pos = len(pdf)
    pdf += f"xref\n0 {len(bodies) + 1}\n".encode()
    pdf += b"0000000000 65535 f \n"
    for off in offsets:
        pdf += f"{off:010d} 00000 n \n".encode()
    pdf += f"trailer\n<< /Size {len(bodies) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF".encode()
    return bytes(pdf)
