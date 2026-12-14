import React, { useState } from "react";
import {
  FileSpreadsheet,
  Copy,
  Check,
  Download,
  Loader2,
  Sparkles,
  BookMarked,
  ListChecks,
  GraduationCap,
} from "lucide-react";
import { api } from "../services/api";
import { useStudy } from "../context/StudyContext";
import ActiveDocSelector from "../components/ActiveDocSelector";
import MarkdownRenderer from "../components/MarkdownRenderer";

const SUMMARY_TYPES = [
  {
    id: "short",
    title: "Short Summary",
    desc: "Quick 1-minute overview with core takeaways",
    icon: Sparkles,
  },
  {
    id: "detailed",
    title: "Detailed Summary",
    desc: "Comprehensive section-by-section breakdown",
    icon: BookMarked,
  },
  {
    id: "important_points",
    title: "Important Points",
    desc: "Crisp bullet points, facts & key definitions",
    icon: ListChecks,
  },
  {
    id: "exam_oriented",
    title: "Exam-Oriented Summary",
    desc: "High-priority concepts & revision checklist",
    icon: GraduationCap,
  },
];

export default function SummaryPage({ onNavigate }) {
  const { selectedDocId, selectedDocument, addToast } = useStudy();
  const [summaryType, setSummaryType] = useState("short");
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    if (!selectedDocId) {
      addToast("Please select a study document first.", "error");
      return;
    }
    setGenerating(true);
    setCopied(false);
    try {
      const res = await api.generateSummary(selectedDocId, summaryType);
      setResult(res);
      addToast("Summary generated successfully!", "success");
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.summary) return;
    try {
      await navigator.clipboard.writeText(result.summary);
      setCopied(true);
      addToast("Summary copied to clipboard!", "success");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      addToast("Failed to copy to clipboard.", "error");
    }
  };

  const handleDownload = () => {
    if (!result?.summary) return;
    const baseName = (selectedDocument?.original_filename || "study-notes").replace(
      /\.[^/.]+$/,
      ""
    );
    const filename = `${baseName}_${result.summary_type}_summary.md`;
    const blob = new Blob([result.summary], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    addToast(`Downloaded ${filename}`, "success");
  };

  return (
    <div className="page-stack">
      <ActiveDocSelector onNavigate={onNavigate} />

      <div className="card">
        <div className="card-header">
          <div>
            <h2>AI Summary Generator</h2>
            <p className="muted-text">
              Choose the summary format that best matches your current revision goal.
            </p>
          </div>
          <button
            className="btn btn-primary"
            onClick={handleGenerate}
            disabled={!selectedDocId || generating}
          >
            {generating ? (
              <>
                <Loader2 size={17} className="spin" />
                Generating...
              </>
            ) : (
              <>
                <FileSpreadsheet size={17} />
                Generate Summary
              </>
            )}
          </button>
        </div>

        <div className="summary-types-grid">
          {SUMMARY_TYPES.map((st) => {
            const Icon = st.icon;
            const active = summaryType === st.id;
            return (
              <button
                key={st.id}
                type="button"
                className={`summary-type-card ${active ? "active" : ""}`}
                onClick={() => setSummaryType(st.id)}
              >
                <div className="summary-type-icon">
                  <Icon size={20} />
                </div>
                <strong>{st.title}</strong>
                <span>{st.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {generating && (
        <div className="card loading-card">
          <Loader2 size={32} className="spin text-purple" />
          <strong>Crafting your structured summary...</strong>
          <p className="muted-text">
            Analyzing key sections of &ldquo;{selectedDocument?.original_filename}&rdquo;
          </p>
        </div>
      )}

      {!generating && result && (
        <div className="card summary-output-card">
          <div className="card-header">
            <div>
              <span className="eyebrow-label">
                {SUMMARY_TYPES.find((t) => t.id === result.summary_type)?.title}
              </span>
              <h3>{result.document_name}</h3>
            </div>
            <div className="btn-group">
              <button className="btn btn-outline btn-sm" onClick={handleCopy}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleDownload}>
                <Download size={15} />
                Download .md
              </button>
            </div>
          </div>

          <div className="summary-content-box">
            <MarkdownRenderer content={result.summary} />
          </div>
        </div>
      )}
    </div>
  );
}
