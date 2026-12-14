from services.ai_service import generate_document_summary
from services.rag_service import build_context_block, _select_representative_chunks

VALID_SUMMARY_TYPES = {"short", "detailed", "important_points", "exam_oriented"}


def create_summary(document_name: str, chunks: list[dict], summary_type: str) -> dict:
    """Select representative context within model limits and generate summary."""
    if summary_type not in VALID_SUMMARY_TYPES:
        summary_type = "short"

    # For summaries, sample evenly across the entire document up to ~11,000 chars
    selected_chunks = _select_representative_chunks(chunks, top_k=10, max_chars=11000)
    context = build_context_block(selected_chunks)
    summary_markdown = generate_document_summary(document_name, context, summary_type)

    return {
        "summary_type": summary_type,
        "summary": summary_markdown,
        "chunks_analyzed": len(selected_chunks),
        "total_chunks": len(chunks),
    }
