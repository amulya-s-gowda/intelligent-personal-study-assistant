import math
import re
from collections import Counter

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
    "has", "he", "in", "is", "it", "its", "of", "on", "that", "the",
    "to", "was", "were", "will", "with", "what", "when", "where", "which",
    "who", "why", "how", "explain", "describe", "define", "give", "me",
    "tell", "about", "simple", "words", "example", "examples", "please",
    "can", "you", "this", "these", "those", "mark", "marks", "answer",
    "in", "simple", "short", "long", "detail", "detailed", "into", "or",
}


def tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def retrieve_relevant_chunks(
    chunks: list[dict],
    query: str,
    top_k: int = 5,
    max_chars: int = 7500,
) -> list[dict]:
    """
    Rank document chunks using BM25 relevance scoring for Retrieval-Augmented Generation (RAG).
    Falls back to evenly distributed chunks if query yields zero keyword overlap.
    """
    if not chunks:
        return []

    if len(chunks) <= top_k:
        selected = []
        total_chars = 0
        for ch in chunks:
            if total_chars + len(ch["content"]) > max_chars and selected:
                break
            selected.append({**ch, "score": 1.0})
            total_chars += len(ch["content"])
        return selected

    query_tokens = tokenize(query)
    if not query_tokens:
        return _select_representative_chunks(chunks, top_k, max_chars)

    doc_tokens_list = [tokenize(ch["content"]) for ch in chunks]
    num_docs = len(chunks)
    avg_dl = sum(len(dt) for dt in doc_tokens_list) / max(1, num_docs)

    # Document frequency
    df: Counter[str] = Counter()
    for tokens in doc_tokens_list:
        for t in set(tokens):
            df[t] += 1

    k1 = 1.5
    b = 0.75
    scored: list[tuple[float, dict]] = []

    for ch, doc_tokens in zip(chunks, doc_tokens_list):
        if not doc_tokens:
            scored.append((0.0, ch))
            continue

        tf = Counter(doc_tokens)
        dl = len(doc_tokens)
        score = 0.0
        for qt in query_tokens:
            if qt not in tf:
                continue
            idf = math.log(1 + (num_docs - df[qt] + 0.5) / (df[qt] + 0.5))
            freq = tf[qt]
            denom = freq + k1 * (1 - b + b * (dl / max(1.0, avg_dl)))
            score += idf * ((freq * (k1 + 1)) / denom)

        # Bonus for exact phrase substring match
        if query.strip().lower() in ch["content"].lower():
            score += 2.5

        scored.append((score, ch))

    scored.sort(key=lambda item: item[0], reverse=True)

    # If top score is 0, provide representative chunks so the AI can accurately report
    # whether the topic exists in the document.
    if scored[0][0] <= 0.0:
        return _select_representative_chunks(chunks, top_k, max_chars)

    selected: list[dict] = []
    total_chars = 0
    for score, ch in scored[:top_k]:
        if total_chars + len(ch["content"]) > max_chars and selected:
            break
        selected.append({**ch, "score": round(score, 3)})
        total_chars += len(ch["content"])

    return selected


def _select_representative_chunks(chunks: list[dict], top_k: int, max_chars: int) -> list[dict]:
    """Select evenly spaced chunks across the document to stay within context limits."""
    if len(chunks) <= top_k:
        indices = list(range(len(chunks)))
    else:
        step = (len(chunks) - 1) / max(1, top_k - 1)
        indices = sorted({round(i * step) for i in range(top_k)})

    selected = []
    total_chars = 0
    for idx in indices:
        ch = chunks[idx]
        if total_chars + len(ch["content"]) > max_chars and selected:
            break
        selected.append({**ch, "score": 0.0})
        total_chars += len(ch["content"])
    return selected


def build_context_block(chunks: list[dict]) -> str:
    """Format retrieved chunks into a labeled context string for the LLM."""
    parts = []
    for ch in chunks:
        parts.append(f"[Excerpt {ch['chunk_index'] + 1} | Page {ch['page_number']}]\n{ch['content']}")
    return "\n\n---\n\n".join(parts)
