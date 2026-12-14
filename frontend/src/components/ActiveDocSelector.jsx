import React from "react";
import { FileText, UploadCloud, AlertCircle } from "lucide-react";
import { useStudy } from "../context/StudyContext";

export default function ActiveDocSelector({ onNavigate }) {
  const { documents, selectedDocId, setSelectedDocId, selectedDocument } = useStudy();

  if (documents.length === 0) {
    return (
      <div className="empty-doc-banner">
        <div className="empty-doc-info">
          <AlertCircle size={20} className="text-amber" />
          <div>
            <strong>No study material uploaded yet</strong>
            <p>Upload a PDF, TXT, or DOCX file to unlock AI tutoring, summaries, and quizzes.</p>
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => onNavigate("upload")}>
          <UploadCloud size={16} />
          Upload Study Material
        </button>
      </div>
    );
  }

  return (
    <div className="active-doc-bar">
      <div className="active-doc-label">
        <FileText size={18} className="text-purple" />
        <div>
          <span className="eyebrow-label">Active Study Material</span>
          {selectedDocument && (
            <span className="doc-meta-inline">
              {selectedDocument.file_type.toUpperCase()} • {selectedDocument.page_count} page(s) •{" "}
              {selectedDocument.word_count.toLocaleString()} words
            </span>
          )}
        </div>
      </div>

      <div className="active-doc-controls">
        <select
          aria-label="Select active study document"
          className="doc-select"
          value={selectedDocId || ""}
          onChange={(e) => setSelectedDocId(e.target.value)}
        >
          {documents.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.original_filename} ({doc.word_count.toLocaleString()} words)
            </option>
          ))}
        </select>
        <button
          className="btn btn-outline btn-sm"
          onClick={() => onNavigate("upload")}
          title="Manage uploaded files"
        >
          Manage Files
        </button>
      </div>
    </div>
  );
}
