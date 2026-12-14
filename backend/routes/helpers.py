from flask import jsonify
from database.db import get_db


def fetch_document_or_404(doc_id: int):
    """Fetch a document row by ID or return (None, 404 JSON response)."""
    db = get_db()
    row = db.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
    if row is None:
        return None, (jsonify({"error": "Document not found."}), 404)
    return row, None


def fetch_document_chunks(doc_id: int) -> list[dict]:
    """Load ordered chunks for a document from SQLite."""
    db = get_db()
    rows = db.execute(
        """
        SELECT id, chunk_index, page_number, content, word_count
        FROM document_chunks
        WHERE document_id = ?
        ORDER BY chunk_index ASC
        """,
        (doc_id,),
    ).fetchall()
    return [dict(r) for r in rows]
