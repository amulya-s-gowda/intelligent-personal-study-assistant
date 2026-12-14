from flask import Blueprint, jsonify, request
from database.db import get_db, log_activity
from routes.helpers import fetch_document_chunks, fetch_document_or_404
from services.ai_service import AIConfigurationError, AIProviderError
from services.summary_service import VALID_SUMMARY_TYPES, create_summary

summary_bp = Blueprint("summary", __name__)


@summary_bp.route("/api/summarize", methods=["POST"])
def summarize_document():
    payload = request.get_json(silent=True) or {}
    doc_id = payload.get("document_id")
    summary_type = (payload.get("summary_type") or "short").strip().lower()

    if not doc_id:
        return jsonify({"error": "Please select a study document first."}), 400
    if summary_type not in VALID_SUMMARY_TYPES:
        return jsonify(
            {
                "error": f"Invalid summary_type. Choose from: {', '.join(sorted(VALID_SUMMARY_TYPES))}."
            }
        ), 400

    doc, err = fetch_document_or_404(int(doc_id))
    if err:
        return err

    chunks = fetch_document_chunks(doc["id"])
    if not chunks:
        return jsonify({"error": "Document has no text chunks to summarize."}), 422

    try:
        result = create_summary(
            document_name=doc["original_filename"],
            chunks=chunks,
            summary_type=summary_type,
        )
    except AIConfigurationError as exc:
        return jsonify({"error": exc.message, "code": "AI_NOT_CONFIGURED"}), 503
    except AIProviderError as exc:
        return jsonify({"error": exc.message}), exc.status_code

    db = get_db()
    log_activity(
        db,
        activity_type="summary",
        title=f"Generated {summary_type.replace('_', ' ').title()} Summary",
        details=doc["original_filename"],
        document_id=doc["id"],
    )
    db.commit()

    return (
        jsonify(
            {
                "document_id": doc["id"],
                "document_name": doc["original_filename"],
                **result,
            }
        ),
        200,
    )
