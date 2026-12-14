import React, { useEffect, useState } from "react";
import {
  UploadCloud,
  MessageSquare,
  FileSpreadsheet,
  HelpCircle,
  FileText,
  Award,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { api } from "../services/api";
import { useStudy } from "../context/StudyContext";
import ActiveDocSelector from "../components/ActiveDocSelector";

export default function DashboardPage({ onNavigate }) {
  const { documents, selectedDocument, aiStatus } = useStudy();
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    api
      .getProgress()
      .then((data) => {
        if (mounted) setProgress(data);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [documents.length]);

  const stats = progress?.stats || {
    documents_uploaded: documents.length,
    quizzes_completed: 0,
    average_quiz_score: 0,
    questions_asked: 0,
    summaries_generated: 0,
  };

  const quickActions = [
    {
      id: "upload",
      title: "Upload Study Material",
      desc: "Add PDF, TXT, or DOCX notes for AI analysis",
      icon: UploadCloud,
      tone: "purple",
    },
    {
      id: "assistant",
      title: "Ask AI Assistant",
      desc: "Get simple explanations, 5-mark & 10-mark answers",
      icon: MessageSquare,
      tone: "navy",
    },
    {
      id: "summary",
      title: "Generate Summary",
      desc: "Create short, detailed, or exam-oriented notes",
      icon: FileSpreadsheet,
      tone: "indigo",
    },
    {
      id: "quiz",
      title: "Practice Quiz",
      desc: "Test yourself with MCQs, short & long questions",
      icon: HelpCircle,
      tone: "violet",
    },
  ];

  const activityIcon = (type) => {
    switch (type) {
      case "upload":
        return <UploadCloud size={16} />;
      case "chat":
        return <MessageSquare size={16} />;
      case "summary":
        return <FileSpreadsheet size={16} />;
      case "quiz":
        return <Award size={16} />;
      default:
        return <Clock size={16} />;
    }
  };

  return (
    <div className="page-stack">
      <div className="welcome-banner">
        <div>
          <span className="welcome-eyebrow">
            <Sparkles size={14} /> Personal AI Tutor Workspace
          </span>
          <h2>Welcome back, Student!</h2>
          <p>
            {selectedDocument
              ? `You're currently studying "${selectedDocument.original_filename}". Choose a study tool below to continue.`
              : "Upload your first study document to start asking questions, generating summaries, and practicing quizzes."}
          </p>
        </div>
        {!aiStatus.configured && aiStatus.backendOnline && (
          <div className="config-callout">
            <strong>AI Key Required</strong>
            <span>
              Set <code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code> in{" "}
              <code>backend/.env</code> to enable AI responses.
            </span>
          </div>
        )}
      </div>

      <ActiveDocSelector onNavigate={onNavigate} />

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon stat-purple">
            <FileText size={20} />
          </div>
          <div>
            <span className="stat-label">Documents Uploaded</span>
            <strong className="stat-value">{stats.documents_uploaded}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-navy">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <span className="stat-label">Quizzes Completed</span>
            <strong className="stat-value">{stats.quizzes_completed}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-emerald">
            <Award size={20} />
          </div>
          <div>
            <span className="stat-label">Average Quiz Score</span>
            <strong className="stat-value">{stats.average_quiz_score}%</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-indigo">
            <MessageSquare size={20} />
          </div>
          <div>
            <span className="stat-label">Questions Asked</span>
            <strong className="stat-value">{stats.questions_asked}</strong>
          </div>
        </div>
      </section>

      <section>
        <div className="section-title-row">
          <h3>Study Modules</h3>
        </div>
        <div className="action-cards-grid">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                className={`action-card tone-${action.tone}`}
                onClick={() => onNavigate(action.id)}
              >
                <div className="action-card-top">
                  <div className="action-icon-wrap">
                    <Icon size={22} />
                  </div>
                  <ArrowRight size={18} className="action-arrow" />
                </div>
                <h4>{action.title}</h4>
                <p>{action.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h3>Recent Activities</h3>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate("progress")}
          >
            View Full Progress <ArrowRight size={15} />
          </button>
        </div>

        {loading ? (
          <div className="loading-inline">Loading recent activities...</div>
        ) : !progress?.recent_activities?.length ? (
          <div className="empty-inline">
            No learning activities recorded yet. Upload a document or take a quiz to get started!
          </div>
        ) : (
          <div className="activity-list">
            {progress.recent_activities.slice(0, 6).map((act) => (
              <div key={act.id} className="activity-item">
                <div className={`activity-badge badge-${act.activity_type}`}>
                  {activityIcon(act.activity_type)}
                </div>
                <div className="activity-body">
                  <strong>{act.title}</strong>
                  <span>{act.details}</span>
                </div>
                <time className="activity-time">
                  {new Date(act.created_at + "Z").toLocaleDateString()}
                </time>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
