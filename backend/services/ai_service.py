import json
import re
from abc import ABC, abstractmethod
import requests
from config import Config


class AIConfigurationError(Exception):
    """Raised when the AI provider is missing credentials or misconfigured."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class AIProviderError(Exception):
    """Raised when an upstream LLM API call fails."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class BaseAIProvider(ABC):
    """Abstract base class so LLM providers can be swapped easily."""

    name: str = "base"

    @abstractmethod
    def is_configured(self) -> bool:
        pass

    @abstractmethod
    def get_model_name(self) -> str:
        pass

    @abstractmethod
    def generate(self, system_prompt: str, user_prompt: str, temperature: float = 0.3) -> str:
        pass


class GeminiProvider(BaseAIProvider):
    """Google Gemini REST API provider."""

    name = "gemini"

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model or "gemini-3.5-flash-lite"

    def is_configured(self) -> bool:
        return bool(self.api_key and not self.api_key.startswith("your_"))

    def get_model_name(self) -> str:
        return self.model

    def generate(self, system_prompt: str, user_prompt: str, temperature: float = 0.3) -> str:
        if not self.is_configured():
            raise AIConfigurationError(
                "Gemini API key is not configured. Please set GEMINI_API_KEY in backend/.env."
            )

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.api_key}"
        )
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": 4096,
            },
        }

        try:
            resp = requests.post(url, json=payload, timeout=60)
        except requests.RequestException as exc:
            raise AIProviderError(f"Could not reach Gemini API: {exc}")

        if resp.status_code == 401 or resp.status_code == 403:
            raise AIProviderError("Gemini API authentication failed. Please check GEMINI_API_KEY.", 502)
        if resp.status_code == 429:
            raise AIProviderError("Gemini API rate limit reached. Please wait a moment and try again.", 429)
        if not resp.ok:
            detail = _safe_extract_error(resp)
            raise AIProviderError(f"Gemini API error ({resp.status_code}): {detail}", 502)

        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise AIProviderError("Gemini returned an empty response.", 502)

        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts).strip()
        if not text:
            raise AIProviderError("Gemini returned no text output.", 502)
        return text


class OpenAIProvider(BaseAIProvider):
    """OpenAI and OpenAI-compatible API provider (OpenAI, Groq, OpenRouter, etc.)."""

    name = "openai"

    def __init__(self, api_key: str, base_url: str, model: str):
        self.api_key = api_key
        self.base_url = base_url or "https://api.openai.com/v1"
        self.model = model or "gpt-4o-mini"

    def is_configured(self) -> bool:
        return bool(self.api_key and not self.api_key.startswith("your_"))

    def get_model_name(self) -> str:
        return self.model

    def generate(self, system_prompt: str, user_prompt: str, temperature: float = 0.3) -> str:
        if not self.is_configured():
            raise AIConfigurationError(
                "OpenAI API key is not configured. Please set OPENAI_API_KEY in backend/.env."
            )

        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "temperature": temperature,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        try:
            resp = requests.post(url, headers=headers, json=payload, timeout=60)
        except requests.RequestException as exc:
            raise AIProviderError(f"Could not reach OpenAI-compatible API: {exc}")

        if resp.status_code == 401:
            raise AIProviderError("OpenAI API authentication failed. Please check OPENAI_API_KEY.", 502)
        if resp.status_code == 429:
            raise AIProviderError("API rate limit reached. Please wait a moment and try again.", 429)
        if not resp.ok:
            detail = _safe_extract_error(resp)
            raise AIProviderError(f"OpenAI API error ({resp.status_code}): {detail}", 502)

        data = resp.json()
        choices = data.get("choices") or []
        if not choices:
            raise AIProviderError("AI provider returned no choices.", 502)

        text = (choices[0].get("message", {}).get("content") or "").strip()
        if not text:
            raise AIProviderError("AI provider returned empty content.", 502)
        return text


class OllamaProvider(BaseAIProvider):
    """Local Ollama API provider for offline/local models."""

    name = "ollama"

    def __init__(self, base_url: str, model: str):
        self.base_url = base_url or "http://localhost:11434"
        self.model = model or "llama3.2"

    def is_configured(self) -> bool:
        return bool(self.base_url and self.model)

    def get_model_name(self) -> str:
        return self.model

    def generate(self, system_prompt: str, user_prompt: str, temperature: float = 0.3) -> str:
        url = f"{self.base_url}/api/chat"
        payload = {
            "model": self.model,
            "stream": False,
            "options": {"temperature": temperature},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        try:
            resp = requests.post(url, json=payload, timeout=90)
        except requests.RequestException as exc:
            raise AIProviderError(
                f"Could not connect to local Ollama server at {self.base_url}: {exc}"
            )

        if not resp.ok:
            detail = _safe_extract_error(resp)
            raise AIProviderError(f"Ollama API error ({resp.status_code}): {detail}", 502)

        data = resp.json()
        text = (data.get("message", {}).get("content") or "").strip()
        if not text:
            raise AIProviderError("Ollama returned empty output.", 502)
        return text


def _safe_extract_error(resp: requests.Response) -> str:
    try:
        err = resp.json()
        if isinstance(err, dict):
            if "error" in err:
                e = err["error"]
                return e.get("message", str(e)) if isinstance(e, dict) else str(e)
            return err.get("message", resp.text[:200])
    except Exception:
        pass
    return resp.text[:200] or "Unknown error"


def get_ai_provider() -> BaseAIProvider:
    """Factory that returns the configured AI provider."""
    provider_name = Config.AI_PROVIDER
    if provider_name == "openai":
        return OpenAIProvider(
            api_key=Config.OPENAI_API_KEY,
            base_url=Config.OPENAI_BASE_URL,
            model=Config.OPENAI_MODEL,
        )
    if provider_name == "ollama":
        return OllamaProvider(
            base_url=Config.OLLAMA_BASE_URL,
            model=Config.OLLAMA_MODEL,
        )
    return GeminiProvider(
        api_key=Config.GEMINI_API_KEY,
        model=Config.GEMINI_MODEL,
    )


def get_ai_status() -> dict:
    """Return non-sensitive AI configuration metadata for the frontend."""
    provider = get_ai_provider()
    return {
        "provider": provider.name,
        "model": provider.get_model_name(),
        "configured": provider.is_configured(),
    }


QA_MODE_INSTRUCTIONS = {
    "standard": (
        "Provide a clear, accurate, student-friendly answer formatted with clean headings or bullet points where helpful."
    ),
    "simple": (
        "Explain the concept in very simple, beginner-friendly language as if teaching someone for the first time. "
        "Avoid unnecessary jargon and break down every idea step by step."
    ),
    "examples": (
        "Explain the concept clearly using the uploaded study material, and illustrate it with clear, relatable examples "
        "that help a student grasp how it works in practice."
    ),
    "five_mark": (
        "Format the response as a well-structured **5-mark university exam answer**: "
        "include a concise Definition/Introduction, 4-5 clear bullet points with brief explanations, and a 1-2 line Conclusion."
    ),
    "ten_mark": (
        "Format the response as a comprehensive **10-mark university exam answer**: "
        "include an Introduction, well-organized Subheadings covering core principles/components/steps, "
        "real-world applications or examples grounded in the text, and a clear Conclusion."
    ),
    "terminology": (
        "Identify and explain all key technical terms and difficult vocabulary related to the question in simple, easy-to-remember definitions."
    ),
    "pointwise": (
        "Present the answer strictly in a neat, numbered or bulleted point-wise structure optimized for quick revision."
    ),
}


def ask_study_assistant(
    document_name: str,
    context: str,
    question: str,
    mode: str = "standard",
    recent_history: list[dict] | None = None,
) -> str:
    """Answer a student's question grounded strictly in the uploaded document context."""
    provider = get_ai_provider()
    mode_instruction = QA_MODE_INSTRUCTIONS.get(mode, QA_MODE_INSTRUCTIONS["standard"])

    history_block = ""
    if recent_history:
        formatted = []
        for item in recent_history[-6:]:
            speaker = "Student" if item["role"] == "user" else "Tutor"
            formatted.append(f"{speaker}: {item['message'][:600]}")
        history_block = "\n\nRecent Conversation:\n" + "\n".join(formatted)

    system_prompt = (
        "You are an Intelligent Personal Study Assistant and patient AI tutor. "
        "Your job is to help students understand their uploaded study materials accurately.\n\n"
        "STRICT GROUNDING RULES:\n"
        "1. Rely ONLY on the provided Study Material Excerpts below as your factual source.\n"
        "2. Do NOT fabricate facts, page numbers, or claim information is in the document if it is not present.\n"
        "3. If the answer cannot be found in the provided Study Material Excerpts, clearly state: "
        "'I could not find information about this in your uploaded study material.' "
        "and briefly mention what topics the uploaded excerpts cover instead.\n"
        "4. Use clean Markdown formatting (bold terms, bullet lists, short paragraphs) so answers are easy to study."
    )

    user_prompt = (
        f"Study Material Title: {document_name}\n"
        f"Response Style Instruction: {mode_instruction}\n\n"
        f"Study Material Excerpts:\n{context}"
        f"{history_block}\n\n"
        f"Student Question: {question}"
    )

    return provider.generate(system_prompt, user_prompt, temperature=0.25)


SUMMARY_PROMPTS = {
    "short": (
        "Generate a **Short Summary** (150-250 words). "
        "Use a brief overview paragraph followed by 4-6 concise bullet points capturing the core message."
    ),
    "detailed": (
        "Generate a **Detailed Summary** organized with clear section headings, subheadings, and bullet points. "
        "Explain all major concepts thoroughly in simple, student-friendly language."
    ),
    "important_points": (
        "Extract the **Important Points & Key Takeaways**. "
        "Organize them into thematic groups using headings and crisp, memorable bullet points, highlighting key definitions and formulas/facts if present."
    ),
    "exam_oriented": (
        "Generate an **Exam-Oriented Summary** designed for quick revision before exams. "
        "Include: (1) High-Priority Concepts, (2) Key Definitions & Terms, (3) Important Comparisons/Processes or Steps, and (4) Likely Exam Focus Areas."
    ),
}


def generate_document_summary(document_name: str, context: str, summary_type: str) -> str:
    """Generate a structured summary from the uploaded study material."""
    provider = get_ai_provider()
    instruction = SUMMARY_PROMPTS.get(summary_type, SUMMARY_PROMPTS["short"])

    system_prompt = (
        "You are an expert educational content summarizer. "
        "Summarize ONLY what is present in the provided study material. "
        "Never invent facts or external details not supported by the text. "
        "Use clear, simple language, clean Markdown headings (##, ###), and bullet points."
    )

    user_prompt = (
        f"Document: {document_name}\n"
        f"Task: {instruction}\n\n"
        f"Study Material Content:\n{context}"
    )

    return provider.generate(system_prompt, user_prompt, temperature=0.25)


def generate_practice_questions_raw(
    document_name: str,
    context: str,
    question_type: str,
    difficulty: str,
    num_questions: int,
) -> list[dict]:
    """Ask the LLM to produce structured practice questions and parse JSON safely."""
    provider = get_ai_provider()

    type_schemas = {
        "mcq": (
            "Multiple Choice Questions (MCQs). Each item MUST have:\n"
            '  - "question": string (clear question text)\n'
            '  - "options": array of exactly 4 distinct answer strings\n'
            '  - "correct_answer": string (MUST match one of the 4 strings in "options" verbatim)\n'
            '  - "explanation": string (brief explanation referencing the study material)'
        ),
        "short_answer": (
            "Short Answer Questions (2-3 sentence answers). Each item MUST have:\n"
            '  - "question": string\n'
            '  - "options": [] (empty array)\n'
            '  - "correct_answer": string (ideal concise 2-3 sentence model answer)\n'
            '  - "explanation": string (key grading points the student should mention)'
        ),
        "long_answer": (
            "Long Answer / Essay Questions (5-10 mark depth). Each item MUST have:\n"
            '  - "question": string\n'
            '  - "options": [] (empty array)\n'
            '  - "correct_answer": string (well-structured model answer with key points)\n'
            '  - "explanation": string (marking rubric / core concepts expected)'
        ),
        "fill_in_blanks": (
            "Fill in the Blanks questions. Use '_____' inside the question where the blank belongs. Each item MUST have:\n"
            '  - "question": string containing "_____"\n'
            '  - "options": [] (empty array)\n'
            '  - "correct_answer": string (the exact missing word or short phrase)\n'
            '  - "explanation": string (brief context explaining why this answer fits)'
        ),
    }

    schema_desc = type_schemas.get(question_type, type_schemas["mcq"])

    system_prompt = (
        "You are an academic assessment generator. "
        "Generate practice questions STRICTLY based on the provided study material. "
        "Do NOT include outside facts. "
        "Respond ONLY with a valid JSON array (no extra commentary before or after)."
    )

    user_prompt = (
        f"Document: {document_name}\n"
        f"Question Type: {question_type}\n"
        f"Difficulty Level: {difficulty}\n"
        f"Number of Questions: {num_questions}\n\n"
        f"Required JSON Schema for each element in the array:\n{schema_desc}\n\n"
        f"Study Material Content:\n{context}\n\n"
        f"Return a JSON array of exactly {num_questions} valid question objects."
    )

    raw_output = provider.generate(system_prompt, user_prompt, temperature=0.35)
    return extract_json_array(raw_output)


def extract_json_array(text: str) -> list[dict]:
    """Parse a JSON array from LLM output, stripping markdown fences if present."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    # Fallback: locate outermost brackets
    start = cleaned.find("[")
    end = cleaned.rfind("]")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise AIProviderError(f"AI returned invalid JSON for questions: {exc}", 502)

    if not isinstance(parsed, list):
        raise AIProviderError("AI did not return a JSON array of questions.", 502)

    return parsed
