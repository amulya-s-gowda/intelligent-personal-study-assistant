import json
from flask import Blueprint, jsonify, request
from database.db import get_db, log_activity
from routes.helpers import fetch_document_chunks, fetch_document_or_404
from services.ai_service import (
    AIConfigurationError,
    AIProviderError,
    QA_MODE_INSTRUCTIONS,
    ask_study_assistant,
)
from services.rag_service import build_context_block, retrieve_relevant_chunks

assistant_bp = Blueprint("assistant", __name__)


@assistant_bp.route("/api/ask", methods=["POST"])
def ask_question():
    payload = request.get_json(silent=True) or {}
    doc_id = payload.get("document_id")
    question = (payload.get("question") or "").strip()
    mode = (payload.get("mode") or "standard").strip().lower()

    if not doc_id:
        return jsonify({"error": "Please select a study document first."}), 400
    if not question:
        return jsonify({"error": "Question cannot be empty."}), 400
    if len(question) > 2000:
        return jsonify({"error": "Question is too long (maximum 2000 characters)."}), 400
    if mode not in QA_MODE_INSTRUCTIONS:
        mode = "standard"

    doc, err = fetch_document_or_404(int(doc_id))
    if err:
        return err

    chunks = fetch_document_chunks(doc["id"])
    if not chunks:
        return jsonify({"error": "No processed content found for this document."}), 422

    relevant_chunks = retrieve_relevant_chunks(chunks, question, top_k=5, max_chars=7500)
    context = build_context_block(relevant_chunks)

    db = get_db()
    history_rows = db.execute(
        """
        SELECT role, message FROM chat_history
        WHERE document_id = ?
        ORDER BY id DESC
        LIMIT 6
        """,
        (doc["id"],),
    ).fetchall()
    recent_history = [dict(r) for r in reversed(history_rows)]

    try:
        answer = ask_study_assistant(
            document_name=doc["original_filename"],
            context=context,
            question=question,
            mode=mode,
            recent_history=recent_history,
        )
    except AIConfigurationError as exc:
        return jsonify({"error": exc.message, "code": "AI_NOT_CONFIGURED"}), 503
    except AIProviderError as exc:
        return jsonify({"error": exc.message}), exc.status_code

    sources = [
        {
            "chunk_index": ch["chunk_index"] + 1,
            "page_number": ch["page_number"],
            "score": ch.get("score", 0),
            "snippet": ch["content"][:160].strip() + ("..." if len(ch["content"]) > 160 else ""),
        }
        for ch in relevant_chunks
    ]

    db.execute(
        """
        INSERT INTO chat_history (student_id, document_id, role, mode, message, sources_json)
        VALUES (1, ?, 'user', ?, ?, '[]')
        """,
        (doc["id"], mode, question),
    )
    db.execute(
        """
        INSERT INTO chat_history (student_id, document_id, role, mode, message, sources_json)
        VALUES (1, ?, 'assistant', ?, ?, ?)
        """,
        (doc["id"], mode, answer, json.dumps(sources)),
    )
    log_activity(
        db,
        activity_type="chat",
        title=f"Asked AI Tutor ({mode.replace('_', ' ')})",
        details=f"{doc['original_filename']}: {question[:90]}",
        document_id=doc["id"],
    )
    db.commit()

    return (
        jsonify(
            {
                "answer": answer,
                "mode": mode,
                "document_id": doc["id"],
                "document_name": doc["original_filename"],
                "sources": sources,
            }
        ),
        200,
    )


@assistant_bp.route("/api/chat/<int:doc_id>", methods=["GET"])
def get_chat_history(doc_id: int):
    doc, err = fetch_document_or_404(doc_id)
    if err:
        return err

    db = get_db()
    rows = db.execute(
        """
        SELECT id, role, mode, message, sources_json, created_at
        FROM chat_history
        WHERE document_id = ?
        ORDER BY id ASC
        """,
        (doc["id"],),
    ).fetchall()

    messages = []
    for r in rows:
        try:
            sources = json.loads(r["sources_json"] or "[]")
        except json.JSONDecodeError:
            sources = []
        messages.append(
            {
                "id": r["id"],
                "role": r["role"],
                "mode": r["mode"],
                "message": r["message"],
                "sources": sources,
                "created_at": r["created_at"],
            }
        )

    return jsonify({"document_id": doc["id"], "messages": messages}), 200


@assistant_bp.route("/api/chat/<int:doc_id>", methods=["DELETE"])
def clear_chat_history(doc_id: int):
    doc, err = fetch_document_or_404(doc_id)
    if err:
        return err

    db = get_db()
    db.execute("DELETE FROM chat_history WHERE document_id = ?", (doc["id"],))
    db.commit()
    return jsonify({"message": "Conversation history cleared."}), 200
