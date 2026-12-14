import re
import uuid
from pathlib import Path
import pymupdf
from docx import Document as DocxDocument
from werkzeug.utils import secure_filename


class DocumentProcessingError(Exception):
    """Base exception for document validation and extraction failures."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class ScannedPDFError(DocumentProcessingError):
    """Raised when a PDF has no selectable text (likely scanned images)."""

    def __init__(self, message: str | None = None):
        default_msg = (
            "No selectable text could be extracted from this PDF. "
            "It appears to be a scanned or image-only PDF. "
            "Please upload a text-based PDF, run OCR on it first, or upload a TXT/DOCX file."
        )
        super().__init__(message or default_msg, status_code=422)


def get_file_extension(filename: str) -> str:
    if "." not in filename:
        return ""
    return filename.rsplit(".", 1)[1].strip().lower()


def validate_upload(filename: str, file_size: int, allowed_extensions: set[str], max_size_bytes: int) -> str:
    """Validate uploaded filename, extension, and size."""
    if not filename or not filename.strip():
        raise DocumentProcessingError("No file was selected.", 400)

    ext = get_file_extension(filename)
    if ext not in allowed_extensions:
        allowed_list = ", ".join(sorted(e.upper() for e in allowed_extensions))
        raise DocumentProcessingError(
            f"Unsupported file type '.{ext or 'unknown'}'. Allowed types: {allowed_list}.",
            400,
        )

    if file_size <= 0:
        raise DocumentProcessingError("The uploaded file is empty.", 400)

    if file_size > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise DocumentProcessingError(
            f"File exceeds the maximum allowed size of {max_mb} MB.",
            413,
        )

    return ext


def save_uploaded_file(file_storage, original_filename: str, upload_folder: Path) -> tuple[str, Path]:
    """Safely store an uploaded file inside upload_folder with a unique prefix."""
    upload_folder.mkdir(parents=True, exist_ok=True)
    safe_name = secure_filename(original_filename)
    if not safe_name:
        ext = get_file_extension(original_filename)
        safe_name = f"document.{ext}" if ext else "document"

    stored_filename = f"{uuid.uuid4().hex}_{safe_name}"
    dest_path = (upload_folder / stored_filename).resolve()

    # Prevent path traversal outside upload_folder
    if upload_folder.resolve() not in dest_path.parents:
        raise DocumentProcessingError("Invalid file destination path.", 400)

    file_storage.save(str(dest_path))
    return stored_filename, dest_path


def _clean_text(text: str) -> str:
    """Normalize whitespace while preserving paragraph structure."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_text_from_file(file_path: Path, file_type: str) -> dict:
    """
    Extract text from PDF, TXT, or DOCX files.
    Returns dict with keys: pages (list of (page_num, text)), full_text, page_count, word_count, char_count.
    """
    pages: list[tuple[int, str]] = []

    if file_type == "pdf":
        try:
            with pymupdf.open(str(file_path)) as doc:
                page_count = len(doc)
                if page_count == 0:
                    raise DocumentProcessingError("The uploaded PDF contains 0 pages.", 422)

                for idx, page in enumerate(doc, start=1):
                    raw_text = page.get_text("text") or ""
                    cleaned = _clean_text(raw_text)
                    if cleaned:
                        pages.append((idx, cleaned))
        except DocumentProcessingError:
            raise
        except Exception as exc:
            raise DocumentProcessingError(
                f"Failed to read the PDF file. It may be corrupted or password-protected. ({exc})",
                422,
            )

        combined_alpha = re.sub(r"[^A-Za-z0-9]", "", "".join(t for _, t in pages))
        if len(combined_alpha) < 20:
            raise ScannedPDFError()

    elif file_type == "txt":
        raw_bytes = file_path.read_bytes()
        text = None
        for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                text = raw_bytes.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        if text is None:
            raise DocumentProcessingError("Unable to decode text file encoding.", 422)

        cleaned = _clean_text(text)
        if len(re.sub(r"\s+", "", cleaned)) < 5:
            raise DocumentProcessingError("The uploaded TXT file contains no readable text.", 422)
        page_count = 1
        pages = [(1, cleaned)]

    elif file_type == "docx":
        try:
            doc = DocxDocument(str(file_path))
            parts = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_cells:
                        parts.append(" | ".join(row_cells))
            cleaned = _clean_text("\n\n".join(parts))
        except Exception as exc:
            raise DocumentProcessingError(f"Failed to read DOCX file: {exc}", 422)

        if len(re.sub(r"\s+", "", cleaned)) < 5:
            raise DocumentProcessingError("The uploaded DOCX file contains no readable text.", 422)
        page_count = max(1, (len(cleaned) // 2500) + 1)
        pages = [(1, cleaned)]

    else:
        raise DocumentProcessingError(f"Unsupported file type: {file_type}", 400)

    full_text = "\n\n".join(
        f"[Page {page_num}]\n{text}" if file_type == "pdf" else text
        for page_num, text in pages
    ).strip()

    words = re.findall(r"\S+", full_text)
    return {
        "pages": pages,
        "full_text": full_text,
        "page_count": page_count,
        "word_count": len(words),
        "char_count": len(full_text),
    }


def chunk_pages(
    pages: list[tuple[int, str]],
    chunk_size: int = 1200,
    chunk_overlap: int = 200,
) -> list[dict]:
    """
    Split extracted page text into overlapping chunks while preserving page numbers.
    """
    chunks: list[dict] = []
    chunk_idx = 0

    for page_num, text in pages:
        if len(text) <= chunk_size:
            chunks.append(
                {
                    "chunk_index": chunk_idx,
                    "page_number": page_num,
                    "content": text,
                    "word_count": len(text.split()),
                }
            )
            chunk_idx += 1
            continue

        start = 0
        text_len = len(text)
        while start < text_len:
            end = min(start + chunk_size, text_len)
            if end < text_len:
                # Try breaking at paragraph, sentence, or word boundary
                split_pos = text.rfind("\n\n", start + chunk_size // 2, end)
                if split_pos == -1:
                    split_pos = text.rfind(". ", start + chunk_size // 2, end)
                    if split_pos != -1:
                        split_pos += 1
                if split_pos == -1:
                    split_pos = text.rfind(" ", start + chunk_size // 2, end)
                if split_pos > start:
                    end = split_pos

            piece = text[start:end].strip()
            if piece:
                chunks.append(
                    {
                        "chunk_index": chunk_idx,
                        "page_number": page_num,
                        "content": piece,
                        "word_count": len(piece.split()),
                    }
                )
                chunk_idx += 1

            if end >= text_len:
                break
            start = max(end - chunk_overlap, start + 1)

    return chunks
