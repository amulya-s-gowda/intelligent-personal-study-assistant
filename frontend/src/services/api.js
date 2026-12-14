const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      "Cannot connect to the backend server. Make sure Flask is running on port 5000."
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      (data && data.error) || `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.code = data && data.code;
    throw err;
  }

  return data;
}

export const api = {
  getHealth: () => request("/api/health"),

  uploadDocument: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return request("/api/upload", {
      method: "POST",
      body: formData,
    });
  },

  getDocuments: () => request("/api/documents"),

  getDocument: (id) => request(`/api/documents/${id}`),

  deleteDocument: (id) =>
    request(`/api/documents/${id}`, {
      method: "DELETE",
    }),

  askQuestion: (documentId, question, mode = "standard") =>
    request("/api/ask", {
      method: "POST",
      body: JSON.stringify({
        document_id: documentId,
        question,
        mode,
      }),
    }),

  getChatHistory: (documentId) => request(`/api/chat/${documentId}`),

  clearChatHistory: (documentId) =>
    request(`/api/chat/${documentId}`, {
      method: "DELETE",
    }),

  generateSummary: (documentId, summaryType = "short") =>
    request("/api/summarize", {
      method: "POST",
      body: JSON.stringify({
        document_id: documentId,
        summary_type: summaryType,
      }),
    }),

  generateQuestions: (documentId, questionType, difficulty, numQuestions) =>
    request("/api/generate-questions", {
      method: "POST",
      body: JSON.stringify({
        document_id: documentId,
        question_type: questionType,
        difficulty,
        num_questions: numQuestions,
      }),
    }),

  submitQuiz: (documentId, questionType, difficulty, questions) =>
    request("/api/submit-quiz", {
      method: "POST",
      body: JSON.stringify({
        document_id: documentId,
        question_type: questionType,
        difficulty,
        questions,
      }),
    }),

  getProgress: () => request("/api/progress"),
};
