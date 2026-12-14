import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  Trash2,
  Bot,
  User,
  Sparkles,
  BookOpen,
  Loader2,
  FileSearch,
} from "lucide-react";
import { api } from "../services/api";
import { useStudy } from "../context/StudyContext";
import ActiveDocSelector from "../components/ActiveDocSelector";
import MarkdownRenderer from "../components/MarkdownRenderer";

const STUDY_MODES = [
  { id: "standard", label: "Standard Answer" },
  { id: "simple", label: "Explain Simply" },
  { id: "examples", label: "With Examples" },
  { id: "five_mark", label: "5-Mark Answer" },
  { id: "ten_mark", label: "10-Mark Answer" },
  { id: "terminology", label: "Key Terminology" },
  { id: "pointwise", label: "Point-Wise" },
];

const QUICK_PROMPTS = [
  "Explain the main concept in simple words.",
  "Give me a 5-mark exam answer on the key topic.",
  "Explain the difficult terminology in this document.",
  "Summarize the core ideas in point-wise format with examples.",
];

export default function AssistantPage({ onNavigate }) {
  const { selectedDocId, selectedDocument, addToast } = useStudy();
  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("standard");
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!selectedDocId) {
      setMessages([]);
      return;
    }
    let mounted = true;
    setLoadingHistory(true);
    api
      .getChatHistory(selectedDocId)
      .then((res) => {
        if (mounted) setMessages(res.messages || []);
      })
      .catch((err) => {
        if (mounted) addToast(err.message, "error");
      })
      .finally(() => {
        if (mounted) setLoadingHistory(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedDocId, addToast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleSend = async (customText) => {
    const question = (customText ?? input).trim();
    if (!question || !selectedDocId || sending) return;

    const optimisticUserMsg = {
      id: `temp-${Date.now()}`,
      role: "user",
      mode,
      message: question,
      sources: [],
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    if (!customText) setInput("");
    setSending(true);

    try {
      const res = await api.askQuestion(selectedDocId, question, mode);
      const assistantMsg = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        mode: res.mode,
        message: res.answer,
        sources: res.sources || [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      addToast(err.message, "error");
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          mode,
          message: `**Error:** ${err.message}`,
          sources: [],
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (!selectedDocId) return;
    try {
      await api.clearChatHistory(selectedDocId);
      setMessages([]);
      addToast("Chat history cleared.", "info");
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  return (
    <div className="page-stack chat-page-layout">
      <ActiveDocSelector onNavigate={onNavigate} />

      <div className="card chat-container">
        <div className="chat-toolbar">
          <div className="chat-modes" role="group" aria-label="Answer style mode">
            {STUDY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mode-chip ${mode === m.id ? "active" : ""}`}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            className="btn btn-outline btn-sm"
            onClick={handleClearChat}
            disabled={!selectedDocId || messages.length === 0}
          >
            <Trash2 size={15} />
            Clear Chat
          </button>
        </div>

        <div className="chat-messages">
          {!selectedDocId ? (
            <div className="chat-empty">
              <BookOpen size={36} className="text-purple" />
              <h3>Select or Upload a Study Document</h3>
              <p>
                Once you select a study document, ask any question and your AI tutor will
                answer strictly from your material.
              </p>
            </div>
          ) : loadingHistory ? (
            <div className="loading-inline">
              <Loader2 size={18} className="spin" /> Loading conversation history...
            </div>
          ) : messages.length === 0 ? (
            <div className="chat-empty">
              <div className="chat-empty-icon">
                <Sparkles size={26} />
              </div>
              <h3>Ask anything about &ldquo;{selectedDocument?.original_filename}&rdquo;</h3>
              <p>
                Choose an explanation style above (Simple, Examples, 5-Mark, 10-Mark) or try
                one of these quick prompts:
              </p>
              <div className="quick-prompts-grid">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    className="quick-prompt-btn"
                    onClick={() => handleSend(qp)}
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`chat-bubble-row ${msg.role === "user" ? "user" : "assistant"}`}
              >
                <div className="chat-avatar">
                  {msg.role === "user" ? <User size={17} /> : <Bot size={17} />}
                </div>
                <div className={`chat-bubble ${msg.isError ? "bubble-error" : ""}`}>
                  {msg.role === "assistant" && msg.mode && (
                    <span className="chat-mode-tag">
                      {STUDY_MODES.find((m) => m.id === msg.mode)?.label || msg.mode}
                    </span>
                  )}

                  {msg.role === "user" ? (
                    <p className="user-msg-text">{msg.message}</p>
                  ) : (
                    <MarkdownRenderer content={msg.message} />
                  )}

                  {msg.role === "assistant" && msg.sources?.length > 0 && (
                    <details className="sources-details">
                      <summary>
                        <FileSearch size={13} /> Referenced {msg.sources.length} document excerpt(s)
                      </summary>
                      <div className="sources-list">
                        {msg.sources.map((src, idx) => (
                          <div key={idx} className="source-item">
                            <strong>
                              Excerpt {src.chunk_index} (Page {src.page_number})
                            </strong>
                            <p>{src.snippet}</p>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="chat-bubble-row assistant">
              <div className="chat-avatar">
                <Bot size={17} />
              </div>
              <div className="chat-bubble typing-bubble">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-label">Reading your notes & crafting answer...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          className="chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <input
            type="text"
            className="chat-input"
            placeholder={
              selectedDocId
                ? `Ask a question about ${selectedDocument?.original_filename || "your notes"}...`
                : "Upload and select a document first..."
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!selectedDocId || sending}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!selectedDocId || !input.trim() || sending}
          >
            {sending ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
