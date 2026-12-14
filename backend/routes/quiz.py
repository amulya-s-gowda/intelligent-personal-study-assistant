import json
from flask import Blueprint, jsonify, request
from database.db import get_db, log_activity
from routes.helpers import fetch_document_chunks, fetch_document_or_404
from services.ai_service import AIConfigurationError, AIProviderError
from services.quiz_service import (
    VALID_DIFFICULTIES,
    VALID_QUESTION_TYPES,
    create_practice_quiz,
    evaluate_quiz_submission,
)

quiz_bp = Blueprint("quiz", __name__)


@quiz_bp.route("/api/generate-questions", methods=["POST"])
def generate_questions():
    payload = request.get_json(silent=True) or {}
    doc_id = payload.get("document_id")
    question_type = (payload.get("question_type") or "mcq").strip().lower()
    difficulty = (payload.get("difficulty") or "medium").strip().lower()
    num_questions = payload.get("num_questions", 5)

    if not doc_id:
        return jsonify({"error": "Please select a study document first."}), 400
    if question_type not in VALID_QUESTION_TYPES:
        return jsonify({"error": "Invalid question_type."}), 400
    if difficulty not in VALID_DIFFICULTIES:
        return jsonify({"error": "Invalid difficulty level."}), 400

    try:
        num_questions = int(num_questions)
        if num_questions < 1 or num_questions > 15:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "num_questions must be between 1 and 15."}), 400

    doc, err = fetch_document_or_404(int(doc_id))
    if err:
        return err

    chunks = fetch_document_chunks(doc["id"])
    if not chunks:
        return jsonify({"error": "Document has no text chunks for question generation."}), 422

    try:
        questions = create_practice_quiz(
            document_name=doc["original_filename"],
            chunks=chunks,
            question_type=question_type,
            difficulty=difficulty,
            num_questions=num_questions,
        )
    except AIConfigurationError as exc:
        return jsonify({"error": exc.message, "code": "AI_NOT_CONFIGURED"}), 503
    except AIProviderError as exc:
        return jsonify({"error": exc.message}), exc.status_code

    return (
        jsonify(
            {
                "document_id": doc["id"],
                "document_name": doc["original_filename"],
                "question_type": question_type,
                "difficulty": difficulty,
                "questions": questions,
            }
        ),
        200,
    )


@quiz_bp.route("/api/submit-quiz", methods=["POST"])
def submit_quiz():
    payload = request.get_json(silent=True) or {}
    doc_id = payload.get("document_id")
    question_type = (payload.get("question_type") or "mcq").strip().lower()
    difficulty = (payload.get("difficulty") or "medium").strip().lower()
    questions = payload.get("questions")

    if not doc_id:
        return jsonify({"error": "document_id is required."}), 400
    if not isinstance(questions, list) or len(questions) == 0:
        return jsonify({"error": "Submitted questions list cannot be empty."}), 400

    doc, err = fetch_document_or_404(int(doc_id))
    if err:
        return err

    result = evaluate_quiz_submission(question_type, questions)

    db = get_db()
    cur = db.execute(
        """
        INSERT INTO quiz_attempts (
            student_id, document_id, question_type, difficulty,
            total_questions, correct_count, score_percentage, feedback
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            doc["id"],
            question_type,
            difficulty,
            result["total_questions"],
            result["correct_count"],
            result["score_percentage"],
            result["feedback"],
        ),
    )
    attempt_id = cur.lastrowid

    db.executemany(
        """
        INSERT INTO quiz_questions (
            attempt_id, question_index, question_text, options_json,
            correct_answer, user_answer, is_correct, explanation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                attempt_id,
                gq["question_index"],
                gq["question"],
                json.dumps(gq.get("options", [])),
                gq["correct_answer"],
                gq["user_answer"],
                1 if gq["is_correct"] else 0,
                gq["explanation"],
            )
            for gq in result["graded_questions"]
        ],
    )

    log_activity(
        db,
        activity_type="quiz",
        title=f"Completed {question_type.upper()} Quiz ({result['score_percentage']}%)",
        details=f"{doc['original_filename']} • {difficulty.title()} • {result['correct_count']}/{result['total_questions']}",
        document_id=doc["id"],
    )
    db.commit()

    return (
        jsonify(
            {
                "attempt_id": attempt_id,
                "document_id": doc["id"],
                "document_name": doc["original_filename"],
                **result,
            }
        ),
        201,
    )
