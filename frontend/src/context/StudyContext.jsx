import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../services/api";

const StudyContext = createContext(null);

const STORAGE_KEY_DOC_ID = "study_assistant_selected_doc_id";

export function StudyProvider({ children }) {
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [selectedDocId, setSelectedDocIdState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_DOC_ID);
    return saved ? Number(saved) : null;
  });
  const [aiStatus, setAiStatus] = useState({
    provider: "gemini",
    model: "",
    configured: false,
    backendOnline: false,
  });
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setSelectedDocId = useCallback((id) => {
    const numId = id ? Number(id) : null;
    setSelectedDocIdState(numId);
    if (numId) {
      localStorage.setItem(STORAGE_KEY_DOC_ID, String(numId));
    } else {
      localStorage.removeItem(STORAGE_KEY_DOC_ID);
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const data = await api.getDocuments();
      const docs = data.documents || [];
      setDocuments(docs);

      setSelectedDocIdState((currentId) => {
        if (docs.length === 0) {
          localStorage.removeItem(STORAGE_KEY_DOC_ID);
          return null;
        }
        const stillExists = docs.some((d) => d.id === currentId);
        const nextId = stillExists ? currentId : docs[0].id;
        localStorage.setItem(STORAGE_KEY_DOC_ID, String(nextId));
        return nextId;
      });
    } catch (err) {
      addToast(err.message || "Failed to load documents", "error");
    } finally {
      setLoadingDocs(false);
    }
  }, [addToast]);

  const refreshHealth = useCallback(async () => {
    try {
      const data = await api.getHealth();
      setAiStatus({
        ...(data.ai || {}),
        backendOnline: true,
      });
    } catch {
      setAiStatus((prev) => ({
        ...prev,
        backendOnline: false,
      }));
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    refreshDocuments();
  }, [refreshHealth, refreshDocuments]);

  const selectedDocument =
    documents.find((d) => d.id === selectedDocId) || null;

  return (
    <StudyContext.Provider
      value={{
        documents,
        loadingDocs,
        selectedDocId,
        selectedDocument,
        setSelectedDocId,
        refreshDocuments,
        aiStatus,
        refreshHealth,
        toasts,
        addToast,
        dismissToast,
      }}
    >
      {children}
    </StudyContext.Provider>
  );
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error("useStudy must be used within a StudyProvider");
  }
  return ctx;
}
