import io
import json
import sys
from pathlib import Path
import pymupdf
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app


@pytest.fixture
def client(tmp_path):
    upload_dir = tmp_path / "uploads"
    db_path = tmp_path / "test_study.db"
    app = create_app(
        {
            "TESTING": True,
            "UPLOAD_FOLDER": upload_dir,
            "DATABASE_PATH": db_path,
            "MAX_CONTENT_LENGTH": 2 * 1024 * 1024,
            "MAX_FILE_SIZE_MB": 2,
        }
    )
    with app.test_client() as test_client:
        yield test_client


def _make_pdf_bytes(text: str | None) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text)
    else:
        # Draw a rectangle without any text to simulate a scanned image PDF
        page.draw_rect(pymupdf.Rect(50, 50, 200, 200))
    data = doc.tobytes()
    doc.close()
    return data


def test_health_endpoint_hides_secrets(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "super-secret-value")
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["status"] == "ok"
    assert "super-secret-value" not in json.dumps(body)


def test_upload_valid_pdf_and_list_and_delete(client):
    pdf_bytes = _make_pdf_bytes(
        "The OSI model has seven layers: Physical, Data Link, Network, Transport, "
        "Session, Presentation, and Application. Each layer handles specific communication tasks."
    )
    resp = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(pdf_bytes), "networking_notes.pdf")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 201
    doc = resp.get_json()["document"]
    assert doc["original_filename"] == "networking_notes.pdf"
    assert doc["file_type"] == "pdf"
    assert doc["word_count"] >= 15
    assert doc["chunk_count"] >= 1

    list_resp = client.get("/api/documents")
    assert list_resp.status_code == 200
    assert len(list_resp.get_json()["documents"]) == 1

    detail_resp = client.get(f"/api/documents/{doc['id']}")
    assert detail_resp.status_code == 200
    assert "OSI model" in detail_resp.get_json()["document"]["extracted_text"]

    del_resp = client.delete(f"/api/documents/{doc['id']}")
    assert del_resp.status_code == 200

    list_after = client.get("/api/documents").get_json()["documents"]
    assert len(list_after) == 0


def test_upload_scanned_pdf_handled_gracefully(client):
    scanned_bytes = _make_pdf_bytes(None)
    resp = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(scanned_bytes), "scanned_book.pdf")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 422
    assert "scanned" in resp.get_json()["error"].lower()


def test_upload_invalid_file_type_rejected(client):
    resp = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(b"MZ_fake_binary"), "malware.exe")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 400
    assert "Unsupported file type" in resp.get_json()["error"]


def test_upload_txt_and_empty_file(client):
    empty_resp = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(b""), "empty.txt")},
        content_type="multipart/form-data",
    )
    assert empty_resp.status_code == 400

    txt_bytes = b"Photosynthesis converts light energy into chemical energy in plants."
    ok_resp = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(txt_bytes), "biology.txt")},
        content_type="multipart/form-data",
    )
    assert ok_resp.status_code == 201
    assert ok_resp.get_json()["document"]["file_type"] == "txt"


def test_ask_summarize_quiz_and_progress_flow(client, monkeypatch):
    pdf_bytes = _make_pdf_bytes(
        "TCP is a connection-oriented protocol that guarantees reliable data delivery "
        "using a three-way handshake (SYN, SYN-ACK, ACK). UDP is connectionless and faster."
    )
    upload_resp = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(pdf_bytes), "tcp_udp.pdf")},
        content_type="multipart/form-data",
    )
    doc_id = upload_resp.get_json()["document"]["id"]

    # Mock LLM provider calls cleanly so tests run deterministically offline
    monkeypatch.setattr(
        "routes.assistant.ask_study_assistant",
        lambda **kwargs: "TCP uses a three-way handshake (SYN, SYN-ACK, ACK) for reliable delivery.",
    )
    ask_resp = client.post(
        "/api/ask",
        json={"document_id": doc_id, "question": "How does TCP ensure reliability?", "mode": "simple"},
    )
    assert ask_resp.status_code == 200
    assert "three-way handshake" in ask_resp.get_json()["answer"]

    history_resp = client.get(f"/api/chat/{doc_id}")
    assert history_resp.status_code == 200
    assert len(history_resp.get_json()["messages"]) == 2

    monkeypatch.setattr(
        "services.summary_service.generate_document_summary",
        lambda doc_name, ctx, stype: f"## {stype} Summary\n- TCP is reliable.",
    )
    sum_resp = client.post(
        "/api/summarize",
        json={"document_id": doc_id, "summary_type": "exam_oriented"},
    )
    assert sum_resp.status_code == 200
    assert "TCP is reliable" in sum_resp.get_json()["summary"]

    monkeypatch.setattr(
        "services.quiz_service.generate_practice_questions_raw",
        lambda **kwargs: [
            {
                "question": "Which protocol is connection-oriented?",
                "options": ["TCP", "UDP", "ICMP", "ARP"],
                "correct_answer": "TCP",
                "explanation": "The study notes state TCP is connection-oriented.",
            },
            {
                "question": "Which protocol is connectionless and faster?",
                "options": ["TCP", "UDP", "FTP", "SMTP"],
                "correct_answer": "UDP",
                "explanation": "UDP is described as connectionless and faster.",
            },
        ],
    )
    gen_resp = client.post(
        "/api/generate-questions",
        json={
            "document_id": doc_id,
            "question_type": "mcq",
            "difficulty": "easy",
            "num_questions": 2,
        },
    )
    assert gen_resp.status_code == 200
    questions = gen_resp.get_json()["questions"]
    assert len(questions) == 2

    # Submit 1 right, 1 wrong -> 50.0%
    questions[0]["user_answer"] = "TCP"
    questions[1]["user_answer"] = "TCP"
    submit_resp = client.post(
        "/api/submit-quiz",
        json={
            "document_id": doc_id,
            "question_type": "mcq",
            "difficulty": "easy",
            "questions": questions,
        },
    )
    assert submit_resp.status_code == 201
    assert submit_resp.get_json()["score_percentage"] == 50.0

    progress_resp = client.get("/api/progress")
    assert progress_resp.status_code == 200
    prog = progress_resp.get_json()
    assert prog["stats"]["documents_uploaded"] == 1
    assert prog["stats"]["quizzes_completed"] == 1
    assert prog["stats"]["average_quiz_score"] == 50.0
    assert prog["stats"]["questions_asked"] == 1
    assert prog["stats"]["summaries_generated"] == 1


def test_rag_retrieval_ranks_relevant_chunks():
    from services.rag_service import retrieve_relevant_chunks

    chunks = [
        {"chunk_index": 0, "page_number": 1, "content": "History of Renaissance art and sculpture in Florence."},
        {"chunk_index": 1, "page_number": 2, "content": "The OSI model defines seven networking layers including Transport and Network."},
        {"chunk_index": 2, "page_number": 3, "content": "Photosynthesis occurs inside chloroplasts in plant leaves."},
    ]
    top = retrieve_relevant_chunks(chunks, "Explain the OSI model layers", top_k=1)
    assert len(top) == 1
    assert top[0]["chunk_index"] == 1


def test_missing_api_key_returns_503(client, monkeypatch):
    from config import Config

    monkeypatch.setattr(Config, "AI_PROVIDER", "gemini")
    monkeypatch.setattr(Config, "GEMINI_API_KEY", "")

    txt_bytes = b"Newton's second law states that force equals mass times acceleration."
    up = client.post(
        "/api/upload",
        data={"file": (io.BytesIO(txt_bytes), "physics.txt")},
        content_type="multipart/form-data",
    )
    doc_id = up.get_json()["document"]["id"]

    resp = client.post("/api/ask", json={"document_id": doc_id, "question": "What is Newton's second law?"})
    assert resp.status_code == 503
    assert resp.get_json()["code"] == "AI_NOT_CONFIGURED"

