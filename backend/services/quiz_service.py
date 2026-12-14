import re
from services.ai_service import AIProviderError, generate_practice_questions_raw
from services.rag_service import build_context_block, _select_representative_chunks

VALID_QUESTION_TYPES = {"mcq", "short_answer", "long_answer", "fill_in_blanks"}
VALID_DIFFICULTIES = {"easy", "medium", "hard"}


def validate_questions(raw_questions: list[dict], question_type: str) -> list[dict]:
    """Validate and normalize AI-generated questions before sending to frontend."""
    validated: list[dict] = []

    for idx, item in enumerate(raw_questions):
        if not isinstance(item, dict):
            continue

        question_text = str(item.get("question", "")).strip()
        correct_answer = str(item.get("correct_answer", "")).strip()
        explanation = str(item.get("explanation", "")).strip()

        if not question_text or not correct_answer:
            continue

        if question_type == "mcq":
            raw_options = item.get("options") or []
            if not isinstance(raw_options, list):
                continue
            options = [str(opt).strip() for opt in raw_options if str(opt).strip()]
            # Deduplicate while preserving order
            seen = set()
            unique_options = []
            for opt in options:
                if opt not in seen:
                    seen.add(opt)
                    unique_options.append(opt)
            options = unique_options

            if len(options) < 2:
                continue

            # Ensure correct_answer matches one of the options
            if correct_answer not in options:
                # Handle letter-based answers like "A", "B", "Option A", etc.
                letter_match = re.match(r"^(?:option\s*)?([A-Da-d])(?:[.):\s]|$)", correct_answer)
                matched = False
                if letter_match:
                    letter_idx = ord(letter_match.group(1).upper()) - ord("A")
                    if 0 <= letter_idx < len(options):
                        correct_answer = options[letter_idx]
                        matched = True
                if not matched:
                    # Try case-insensitive partial match
                    for opt in options:
                        if opt.lower() == correct_answer.lower():
                            correct_answer = opt
                            matched = True
                            break
                if not matched:
                    continue

            validated.append(
                {
                    "question_index": len(validated),
                    "question": question_text,
                    "options": options[:4],
                    "correct_answer": correct_answer,
                    "explanation": explanation or "Based on the uploaded study material.",
                }
            )
        else:
            if question_type == "fill_in_blanks" and "_____" not in question_text:
                question_text = f"{question_text} (Fill in: _____)"

            validated.append(
                {
                    "question_index": len(validated),
                    "question": question_text,
                    "options": [],
                    "correct_answer": correct_answer,
                    "explanation": explanation or "Review the corresponding section in your notes.",
                }
            )

    if not validated:
        raise AIProviderError(
            "Generated questions failed validation. Please try again.", 502
        )

    return validated


def create_practice_quiz(
    document_name: str,
    chunks: list[dict],
    question_type: str,
    difficulty: str,
    num_questions: int,
) -> list[dict]:
    """Generate and validate a set of practice questions from the document."""
    if question_type not in VALID_QUESTION_TYPES:
        question_type = "mcq"
    if difficulty not in VALID_DIFFICULTIES:
        difficulty = "medium"
    num_questions = max(1, min(int(num_questions), 15))

    selected_chunks = _select_representative_chunks(chunks, top_k=8, max_chars=9500)
    context = build_context_block(selected_chunks)

    raw = generate_practice_questions_raw(
        document_name=document_name,
        context=context,
        question_type=question_type,
        difficulty=difficulty,
        num_questions=num_questions,
    )
    return validate_questions(raw, question_type)


def _normalize_text(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", s.lower())).strip()


def evaluate_quiz_submission(question_type: str, questions: list[dict]) -> dict:
    """
    Grade submitted answers and compute score + feedback.
    - MCQ & Fill-in-the-blanks: deterministic normalized comparison.
    - Short/Long answer: keyword overlap & self-assessment support so students receive
      meaningful automated feedback alongside the model answer.
    """
    total = len(questions)
    correct_points = 0.0
    graded_questions = []

    for idx, q in enumerate(questions):
        user_ans = str(q.get("user_answer", "")).strip()
        correct_ans = str(q.get("correct_answer", "")).strip()
        is_correct = False

        if question_type == "mcq":
            is_correct = user_ans == correct_ans
            if is_correct:
                correct_points += 1.0
        elif question_type == "fill_in_blanks":
            norm_user = _normalize_text(user_ans)
            norm_correct = _normalize_text(correct_ans)
            is_correct = bool(norm_user and (norm_user == norm_correct or norm_correct in norm_user))
            if is_correct:
                correct_points += 1.0
        else:
            # Short/long answer: check meaningful keyword overlap against model answer
            if user_ans:
                model_words = {w for w in _normalize_text(correct_ans).split() if len(w) > 3}
                user_words = set(_normalize_text(user_ans).split())
                if model_words:
                    overlap = len(model_words & user_words) / len(model_words)
                    if overlap >= 0.4:
                        is_correct = True
                        correct_points += 1.0
                    elif overlap >= 0.2:
                        correct_points += 0.5
                elif len(user_ans) >= 15:
                    is_correct = True
                    correct_points += 1.0

        graded_questions.append(
            {
                "question_index": idx,
                "question": q.get("question", ""),
                "options": q.get("options", []),
                "correct_answer": correct_ans,
                "user_answer": user_ans,
                "is_correct": is_correct,
                "explanation": q.get("explanation", ""),
            }
        )

    score_pct = round((correct_points / total) * 100, 1) if total > 0 else 0.0

    if score_pct >= 85:
        feedback = "Excellent mastery! You demonstrated a strong understanding of this material."
    elif score_pct >= 65:
        feedback = "Good job! Review the highlighted explanations to sharpen a few remaining details."
    elif score_pct >= 40:
        feedback = "Fair attempt. Consider generating an Exam-Oriented Summary and retaking the quiz."
    else:
        feedback = "Keep practicing! Ask the AI Study Assistant to explain the tougher concepts simply."

    return {
        "total_questions": total,
        "correct_count": round(correct_points, 1),
        "score_percentage": score_pct,
        "feedback": feedback,
        "graded_questions": graded_questions,
    }
