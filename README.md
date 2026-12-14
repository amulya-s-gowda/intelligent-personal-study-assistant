# Intelligent Personal Study Assistant

**Tagline:** *Your Personal AI-Powered Learning Companion*

An AI-powered full-stack web application that helps students upload study materials (PDF, TXT, DOCX), ask document-grounded questions, generate structured summaries, take AI-generated practice quizzes, and track learning progress.

---

## Features

1. **Landing Page & Student Dashboard**: Clean educational UI with quick access to every study tool, live statistics, and recent activity history.
2. **Study Material Upload & Text Extraction**:
   - Drag-and-drop upload for `.pdf`, `.txt`, and `.docx` files (up to 15 MB).
   - Server-side extraction using **PyMuPDF** (`fitz`) and `python-docx`.
   - Graceful detection and feedback for scanned / image-only PDFs.
   - Overlapping text chunking for accurate Retrieval-Augmented Generation (RAG).
3. **AI Study Assistant (Chatbot)**:
   - Grounded strictly in the selected study material using BM25 chunk retrieval.
   - Multiple explanation modes: *Standard*, *Explain Simply*, *With Examples*, *5-Mark Answer*, *10-Mark Answer*, *Key Terminology*, and *Point-Wise*.
   - Displays referenced document excerpts & page numbers and avoids inventing information not found in the material.
4. **AI Summary Generator**:
   - 4 modes: *Short Summary*, *Detailed Summary*, *Important Points*, and *Exam-Oriented Summary*.
   - Copy to clipboard and Download as `.md`.
5. **AI Practice Question Generator**:
   - Supports *MCQs*, *Fill in the Blanks*, *Short Answer*, and *Long Answer*.
   - Difficulty levels (*Easy*, *Medium*, *Hard*) and configurable question counts.
   - Automatic grading, explanations, score calculation, and SQLite persistence.
6. **Learning Progress Analytics**:
   - Tracks uploaded documents, completed quizzes, average & best scores, quiz score trend chart, and activity history.

---

## Folder Structure

```text
mini_project/
├── frontend/
│   ├── src/
│   │   ├── components/       # Layout, ActiveDocSelector, MarkdownRenderer
│   │   ├── context/          # StudyContext (active document & toast state)
│   │   ├── pages/            # Home, Dashboard, Upload, Assistant, Summary, Quiz, Progress
│   │   ├── services/         # REST API client (api.js)
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/
│   ├── app.py                # Flask application factory & error handlers
│   ├── config.py             # Environment configuration
│   ├── routes/               # REST API blueprints
│   ├── services/             # pdf_service, rag_service, ai_service, summary_service, quiz_service
│   ├── database/             # SQLite schema & connection manager
│   ├── uploads/              # Uploaded document storage
│   ├── tests/                # Pytest suite
│   ├── requirements.txt
│   └── .env.example
├── .gitignore
└── README.md
```

---

## Setup & Running Locally

### 1. Backend Setup (Python + Flask)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create your environment file from the example:

```powershell
Copy-Item .env.example .env
```

Edit `backend/.env` and add your API key (for example, Google Gemini or OpenAI):

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
```

*(You can swap `AI_PROVIDER=openai` or `AI_PROVIDER=ollama` anytime without touching application code.)*

Start the Flask API server:

```powershell
python app.py
```

The backend runs on `http://127.0.0.1:5000`.

### 2. Frontend Setup (React + Vite)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Running Backend Tests

```powershell
.\backend\venv\Scripts\python.exe -m pytest backend\tests -v
```

---

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server health & non-sensitive AI provider status |
| `POST` | `/api/upload` | Upload & extract PDF/TXT/DOCX document |
| `GET` | `/api/documents` | List uploaded documents |
| `GET` | `/api/documents/:id` | Get document details & extracted text |
| `DELETE` | `/api/documents/:id` | Delete document and stored file |
| `POST` | `/api/ask` | Ask AI tutor grounded in document chunks |
| `GET` | `/api/chat/:id` | Fetch chat history for a document |
| `DELETE` | `/api/chat/:id` | Clear chat history for a document |
| `POST` | `/api/summarize` | Generate Short, Detailed, Key Points, or Exam summary |
| `POST` | `/api/generate-questions` | Generate validated MCQs, Fill-in-Blanks, Short/Long questions |
| `POST` | `/api/submit-quiz` | Grade quiz, save attempt & return feedback |
| `GET` | `/api/progress` | Retrieve stats, quiz results & learning activities |
