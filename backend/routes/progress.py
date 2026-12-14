from flask import Blueprint, jsonify
from database.db import get_db

progress_bp = Blueprint("progress", __name__)


@progress_bp.route("/api/progress", methods=["GET"])
def get_progress():
    db = get_db()

    docs_count = db.execute("SELECT COUNT(*) AS cnt FROM documents").fetchone()["cnt"]
    quiz_stats = db.execute(
        """
        SELECT COUNT(*) AS total_quizzes,
               COALESCE(ROUND(AVG(score_percentage), 1), 0) AS avg_score,
               COALESCE(MAX(score_percentage), 0) AS best_score
        FROM quiz_attempts
        """
    ).fetchone()

    chat_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM chat_history WHERE role = 'user'"
    ).fetchone()["cnt"]

    summary_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM learning_activities WHERE activity_type = 'summary'"
    ).fetchone()["cnt"]

    recent_quizzes_rows = db.execute(
        """
        SELECT qa.id, qa.document_id, d.original_filename AS document_name,
               qa.question_type, qa.difficulty, qa.total_questions,
               qa.correct_count, qa.score_percentage, qa.feedback, qa.created_at
        FROM quiz_attempts qa
        LEFT JOIN documents d ON qa.document_id = d.id
        ORDER BY qa.created_at DESC, qa.id DESC
        LIMIT 12
        """
    ).fetchall()

    activities_rows = db.execute(
        """
        SELECT la.id, la.activity_type, la.title, la.details, la.document_id,
               d.original_filename AS document_name, la.created_at
        FROM learning_activities la
        LEFT JOIN documents d ON la.document_id = d.id
        ORDER BY la.created_at DESC, la.id DESC
        LIMIT 20
        """
    ).fetchall()

    activity_breakdown_rows = db.execute(
        """
        SELECT activity_type, COUNT(*) AS count
        FROM learning_activities
        WHERE activity_type != 'delete'
        GROUP BY activity_type
        """
    ).fetchall()

    return (
        jsonify(
            {
                "stats": {
                    "documents_uploaded": docs_count,
                    "quizzes_completed": quiz_stats["total_quizzes"],
                    "average_quiz_score": quiz_stats["avg_score"],
                    "best_quiz_score": quiz_stats["best_score"],
                    "questions_asked": chat_count,
                    "summaries_generated": summary_count,
                },
                "recent_quizzes": [dict(r) for r in recent_quizzes_rows],
                "recent_activities": [dict(r) for r in activities_rows],
                "activity_breakdown": [dict(r) for r in activity_breakdown_rows],
            }
        ),
        200,
    )
