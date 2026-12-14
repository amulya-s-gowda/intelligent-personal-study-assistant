import React, { useState } from "react";
import {
  BookOpen,
  LayoutDashboard,
  UploadCloud,
  MessageSquare,
  FileSpreadsheet,
  HelpCircle,
  TrendingUp,
  Home,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "upload", label: "Study Materials", icon: UploadCloud },
  { id: "assistant", label: "AI Study Assistant", icon: MessageSquare },
  { id: "summary", label: "Summary Generator", icon: FileSpreadsheet },
  { id: "quiz", label: "Practice Quiz", icon: HelpCircle },
  { id: "progress", label: "Learning Progress", icon: TrendingUp },
];

export default function Layout({ activePage, onNavigate, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { aiStatus, selectedDocument, toasts, dismissToast } = useStudy();

  const handleNav = (id) => {
    onNavigate(id);
    setSidebarOpen(false);
  };

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-icon">
            <BookOpen size={22} />
          </div>
          <div className="brand-text">
            <span className="brand-title">StudyAI</span>
            <span className="brand-subtitle">Personal Study Tutor</span>
          </div>
          <button
            className="mobile-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={() => handleNav(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="ai-status-card">
            <div className="ai-status-row">
              <Sparkles size={15} className="text-purple-light" />
              <span className="ai-status-label">
                AI Engine: {aiStatus.provider?.toUpperCase() || "GEMINI"}
              </span>
            </div>
            <div className="ai-status-indicator">
              <span
                className={`status-dot ${
                  aiStatus.backendOnline && aiStatus.configured
                    ? "online"
                    : aiStatus.backendOnline
                    ? "warn"
                    : "offline"
                }`}
              />
              <span className="ai-status-detail">
                {!aiStatus.backendOnline
                  ? "Backend Offline"
                  : aiStatus.configured
                  ? `${aiStatus.model || "Ready"}`
                  : "API Key Needed (.env)"}
              </span>
            </div>
          </div>

          <button className="nav-item home-link" onClick={() => handleNav("home")}>
            <Home size={18} />
            <span>Landing Page</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-toggle-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>
            <h1 className="page-header-title">
              {NAV_ITEMS.find((n) => n.id === activePage)?.label || "Workspace"}
            </h1>
          </div>

          <div className="topbar-right">
            {selectedDocument ? (
              <div className="active-pill" title={selectedDocument.original_filename}>
                <span className="pill-dot" />
                <span className="pill-text">{selectedDocument.original_filename}</span>
              </div>
            ) : (
              <button
                className="btn btn-sm btn-primary"
                onClick={() => handleNav("upload")}
              >
                <UploadCloud size={15} />
                Upload Notes
              </button>
            )}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>

      {/* Toast Notifications */}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            {toast.type === "success" && <CheckCircle2 size={18} />}
            {toast.type === "error" && <AlertTriangle size={18} />}
            {toast.type === "info" && <Info size={18} />}
            <span>{toast.message}</span>
            <button
              className="toast-close"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
