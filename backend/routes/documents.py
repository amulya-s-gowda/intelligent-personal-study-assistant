from pathlib import Path
from flask import Blueprint, current_app, jsonify, request
from database.db import get_db, log_activity
from routes.helpers import fetch_document_or_404
from services.pdf_service import (
    DocumentProcessingError,
    chunk_pages,
    extract_text_from_file,
    save_uploaded_file,
    validate_upload,
)

documents_bp = Blueprint("documents", __name__)


def _serialize_document(row, include_text: bool = False) -> dict:
    data = {
        "id": row["id"],
        "original_filename": row["original_filename"],
        "file_type": row["file_type"],
        "file_size": row["file_size"],
        "page_count": row["page_count"],
        "word_count": row["word_count"],
        "char_count": row["char_count"],
        "chunk_count": row["chunk_count"],
        "created_at": row["created_at"],
    }
    if include_text:
        data["extracted_text"] = row["extracted_text"]
    else:
        preview = (row["extracted_text"] or "")[:360].strip()
        data["preview"] = preview + ("..." if len(row["extracted_text"] or "") > 360 else "")
    return data


@documents_bp.route("/api/upload", methods=["POST"])
def upload_document():
    if "file" not in request.files:
        return jsonify({"error": "No file part in the request."}), 400

    file = request.files["file"]
    original_filename = file.filename or ""

    # Determine file size safely
    file.stream.seek(0, 2)
    file_size = file.stream.tell()
    file.stream.seek(0)

    try:
        file_type = validate_upload(
            filename=original_filename,
            file_size=file_size,
            allowed_extensions=current_app.config["ALLOWED_EXTENSIONS"],
            max_size_bytes=current_app.config["MAX_CONTENT_LENGTH"],
        )
    except DocumentProcessingError as exc:
        return jsonify({"error": exc.message}), exc.status_code

    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    stored_filename = None
    dest_path = None

    try:
        stored_filename, dest_path = save_uploaded_file(file, original_filename, upload_folder)
        extracted = extract_text_from_file(dest_path, file_type)
        chunks = chunk_pages(
            extracted["pages"],
            chunk_size=current_app.config["CHUNK_SIZE"],
            chunk_overlap=current_app.config["CHUNK_OVERLAP"],
        )

        db = get_db()
        cur = db.execute(
            """
            INSERT INTO documents (
                student_id, original_filename, stored_filename, file_type,
                file_size, page_count, word_count, char_count, chunk_count, extracted_text
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                1,
                original_filename,
                stored_filename,
                file_type,
                file_size,
                extracted["page_count"],
                extracted["word_count"],
                extracted["char_count"],
                len(chunks),
                extracted["full_text"],
            ),
        )
        doc_id = cur.lastrowid

        db.executemany(
            """
            INSERT INTO document_chunks (document_id, chunk_index, page_number, content, word_count)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (doc_id, c["chunk_index"], c["page_number"], c["content"], c["word_count"])
                for c in chunks
            ],
        )

        log_activity(
            db,
            activity_type="upload",
            title=f"Uploaded {original_filename}",
            details=f"{file_type.upper()} • {extracted['page_count']} page(s) • {extracted['word_count']} words",
            document_id=doc_id,
        )
        db.commit()

        row = db.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return (
            jsonify(
                {
                    "message": "Document uploaded and processed successfully.",
                    "document": _serialize_document(row, include_text=False),
                }
            ),
            201,
        )

    except DocumentProcessingError as exc:
        if dest_path and dest_path.exists():
            dest_path.unlink(missing_ok=True)
        return jsonify({"error": exc.message}), exc.status_code
    except Exception as exc:
        if dest_path and dest_path.exists():
            dest_path.unlink(missing_ok=True)
        current_app.logger.exception("Unexpected error during upload")
        return jsonify({"error": "An unexpected error occurred while processing the document."}), 500


@documents_bp.route("/api/documents", methods=["GET"])
def list_documents():
    db = get_db()
    rows = db.execute(
        "SELECT * FROM documents ORDER BY created_at DESC, id DESC"
    ).fetchall()
    return jsonify({"documents": [_serialize_document(r) for r in rows]}), 200


@documents_bp.route("/api/documents/<int:doc_id>", methods=["GET"])
def get_document(doc_id: int):
    row, err = fetch_document_or_404(doc_id)
    if err:
        return err
    return jsonify({"document": _serialize_document(row, include_text=True)}), 200


@documents_bp.route("/api/documents/<int:doc_id>", methods=["DELETE"])
def delete_document(doc_id: int):
    row, err = fetch_document_or_404(doc_id)
    if err:
        return err

    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    file_path = (upload_folder / row["stored_filename"]).resolve()

    db = get_db()
    log_activity(
        db,
        activity_type="delete",
        title=f"Removed {row['original_filename']}",
        details="Deleted study material and associated chunks",
        document_id=None,
    )
    db.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
    db.commit()

    if upload_folder.resolve() in file_path.parents and file_path.exists():
        file_path.unlink(missing_ok=True)

    return jsonify({"message": f"'{row['original_filename']}' deleted successfully."}), 200
