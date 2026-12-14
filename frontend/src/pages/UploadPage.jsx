import React, { useRef, useState } from "react";
import {
  UploadCloud,
  FileText,
  Trash2,
  CheckCircle2,
  Eye,
  AlertTriangle,
  Loader2,
  X,
  FileCheck2,
} from "lucide-react";
import { api } from "../services/api";
import { useStudy } from "../context/StudyContext";

const ALLOWED_EXTENSIONS = ["pdf", "txt", "docx"];
const MAX_MB = 15;

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function UploadPage({ onNavigate }) {
  const {
    documents,
    loadingDocs,
    selectedDocId,
    setSelectedDocId,
    refreshDocuments,
    addToast,
  } = useStudy();

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const fileInputRef = useRef(null);

  const validateAndUpload = async (file) => {
    if (!file) return;
    setUploadStatus(null);

    const ext = file.name.includes(".")
      ? file.name.split(".").pop().toLowerCase()
      : "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      const msg = `Invalid file format '.${ext || "unknown"}'. Please upload a PDF, TXT, or DOCX file.`;
      setUploadStatus({ type: "error", title: "Invalid File Type", message: msg });
      addToast(msg, "error");
      return;
    }

    if (file.size <= 0) {
      const msg = "The selected file is empty.";
      setUploadStatus({ type: "error", title: "Empty File", message: msg });
      addToast(msg, "error");
      return;
    }

    if (file.size > MAX_MB * 1024 * 1024) {
      const msg = `File "${file.name}" (${formatBytes(file.size)}) exceeds the ${MAX_MB} MB limit.`;
      setUploadStatus({ type: "error", title: "File Too Large", message: msg });
      addToast(msg, "error");
      return;
    }

    setUploading(true);
    try {
      const res = await api.uploadDocument(file);
      const uploaded = res.document;
      await refreshDocuments();
      setSelectedDocId(uploaded.id);
      setUploadStatus({
        type: "success",
        title: `Processed "${uploaded.original_filename}"`,
        message: `Extracted ${uploaded.word_count.toLocaleString()} words across ${uploaded.page_count} page(s) into ${uploaded.chunk_count} searchable chunks.`,
      });
      addToast(`Uploaded "${uploaded.original_filename}"`, "success");
    } catch (err) {
      setUploadStatus({
        type: "error",
        title: "Upload / Extraction Failed",
        message: err.message,
      });
      addToast(err.message, "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) validateAndUpload(file);
  };

  const handlePreview = async (docId) => {
    setLoadingPreview(true);
    try {
      const res = await api.getDocument(docId);
      setPreviewDoc(res.document);
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDelete = async (doc) => {
    setDeletingId(doc.id);
    try {
      await api.deleteDocument(doc.id);
      addToast(`Removed "${doc.original_filename}"`, "info");
      await refreshDocuments();
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="page-stack">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Upload Study Material</h2>
            <p className="muted-text">
              Upload textbooks, lecture slides, or class notes (PDF, TXT, or DOCX up to {MAX_MB} MB).
            </p>
          </div>
        </div>

        <div
          className={`dropzone ${dragActive ? "drag-active" : ""} ${uploading ? "uploading" : ""}`}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragActive(false);
          }}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.docx"
            className="hidden-input"
            onChange={(e) => validateAndUpload(e.target.files?.[0])}
            disabled={uploading}
          />

          {uploading ? (
            <div className="dropzone-state">
              <Loader2 size={40} className="spin text-purple" />
              <strong>Extracting text & indexing chunks...</strong>
              <p>PyMuPDF is processing your document for AI study tools.</p>
            </div>
          ) : (
            <div className="dropzone-state">
              <div className="dropzone-icon">
                <UploadCloud size={32} />
              </div>
              <strong>Drag and drop your study document here</strong>
              <p>Supports PDF (text-based), TXT, and DOCX • Maximum size {MAX_MB} MB</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => fileInputRef.current?.click()}
              >
                Browse Files
              </button>
            </div>
          )}
        </div>

        {uploadStatus && (
          <div className={`alert-box alert-${uploadStatus.type}`}>
            {uploadStatus.type === "success" ? (
              <CheckCircle2 size={20} />
            ) : (
              <AlertTriangle size={20} />
            )}
            <div>
              <strong>{uploadStatus.title}</strong>
              <p>{uploadStatus.message}</p>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Uploaded Study Library ({documents.length})</h3>
            <p className="muted-text">
              Select an active document to use across the AI Assistant, Summary Generator, and Practice Quiz.
            </p>
          </div>
        </div>

        {loadingDocs ? (
          <div className="loading-inline">
            <Loader2 size={18} className="spin" /> Loading uploaded materials...
          </div>
        ) : documents.length === 0 ? (
          <div className="empty-inline">
            No documents uploaded yet. Drop a PDF or TXT file above to begin.
          </div>
        ) : (
          <div className="doc-list">
            {documents.map((doc) => {
              const isSelected = doc.id === selectedDocId;
              return (
                <div
                  key={doc.id}
                  className={`doc-card ${isSelected ? "selected" : ""}`}
                >
                  <div className="doc-card-main">
                    <div className="doc-file-badge">{doc.file_type.toUpperCase()}</div>
                    <div className="doc-info">
                      <div className="doc-title-row">
                        <strong>{doc.original_filename}</strong>
                        {isSelected && (
                          <span className="selected-badge">
                            <FileCheck2 size={13} /> Active
                          </span>
                        )}
                      </div>
                      <div className="doc-stats-row">
                        <span>{formatBytes(doc.file_size)}</span>
                        <span>•</span>
                        <span>{doc.page_count} page(s)</span>
                        <span>•</span>
                        <span>{doc.word_count.toLocaleString()} words</span>
                        <span>•</span>
                        <span>{doc.chunk_count} chunks</span>
                      </div>
                      {doc.preview && <p className="doc-preview-snippet">{doc.preview}</p>}
                    </div>
                  </div>

                  <div className="doc-actions">
                    {!isSelected ? (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setSelectedDocId(doc.id);
                          addToast(`Selected "${doc.original_filename}"`, "success");
                        }}
                      >
                        Select Document
                      </button>
                    ) : (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => onNavigate("assistant")}
                      >
                        Study Now
                      </button>
                    )}

                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => handlePreview(doc.id)}
                      disabled={loadingPreview}
                      title="View extracted text"
                    >
                      <Eye size={15} />
                      Text
                    </button>

                    <button
                      className="btn btn-danger-outline btn-sm"
                      onClick={() => handleDelete(doc)}
                      disabled={deletingId === doc.id}
                      title="Delete document"
                    >
                      {deletingId === doc.id ? (
                        <Loader2 size={15} className="spin" />
                      ) : (
                        <Trash2 size={15} />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewDoc && (
        <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                <FileText size={18} className="text-purple" />
                <div>
                  <h3>{previewDoc.original_filename}</h3>
                  <span className="muted-text">
                    Extracted Text • {previewDoc.word_count.toLocaleString()} words
                  </span>
                </div>
              </div>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>
            <pre className="extracted-text-box">{previewDoc.extracted_text}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
