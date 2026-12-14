import React, { useEffect, useState } from "react";
import {
  FileText,
  Award,
  CheckCircle2,
  TrendingUp,
  Clock,
  Loader2,
  UploadCloud,
  MessageSquare,
  FileSpreadsheet,
} from "lucide-react";
import { api } from "../services/api";

export default function ProgressPage({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    api
      .getProgress()
      .then((res) => {
        if (mounted) setData(res);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="card loading-card">
        <Loader2 size={28} className="spin text-purple" />
        <strong>Loading your learning progress...</strong>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <p className="text-danger">{error}</p>
      </div>
    );
  }

  const stats = data?.stats || {};
  const quizzes = data?.recent_quizzes || [];
  const activities = data?.recent_activities || [];
  const breakdown = data?.activity_breakdown || [];

  const maxBreakdown = Math.max(1, ...breakdown.map((b) => b.count));
  const chartQuizzes = [...quizzes].slice(0, 8).reverse();

  const activityIcon = (type) => {
    switch (type) {
      case "upload":
        return <UploadCloud size={15} />;
      case "chat":
        return <MessageSquare size={15} />;
      case "summary":
        return <FileSpreadsheet size={15} />;
      case "quiz":
        return <Award size={15} />;
      default:
        return <Clock size={15} />;
    }
  };

  return (
    <div className="page-stack">
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon stat-purple">
            <FileText size={20} />
          </div>
          <div>
            <span className="stat-label">Documents Uploaded</span>
            <strong className="stat-value">{stats.documents_uploaded ?? 0}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-navy">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <span className="stat-label">Quizzes Completed</span>
            <strong className="stat-value">{stats.quizzes_completed ?? 0}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-emerald">
            <TrendingUp size={20} />
          </div>
          <div>
            <span className="stat-label">Average Quiz Score</span>
            <strong className="stat-value">{stats.average_quiz_score ?? 0}%</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-indigo">
            <Award size={20} />
          </div>
          <div>
            <span className="stat-label">Best Quiz Score</span>
            <strong className="stat-value">{stats.best_quiz_score ?? 0}%</strong>
          </div>
        </div>
      </section>

      <div className="charts-grid">
        <div className="card">
          <div className="card-header">
            <h3>Quiz Score Trend</h3>
            <span className="muted-text">Last {chartQuizzes.length} attempts</span>
          </div>
          {chartQuizzes.length === 0 ? (
            <div className="empty-inline">
              Complete a practice quiz to see your score chart.{" "}
              <button className="inline-link" onClick={() => onNavigate("quiz")}>
                Start a Quiz
              </button>
            </div>
          ) : (
            <div className="bar-chart">
              {chartQuizzes.map((q, idx) => (
                <div key={q.id} className="bar-col">
                  <span className="bar-value">{q.score_percentage}%</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ height: `${Math.max(8, q.score_percentage)}%` }}
                      title={`${q.document_name || "Document"}: ${q.score_percentage}%`}
                    />
                  </div>
                  <span className="bar-label">Q{idx + 1}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Study Activity Breakdown</h3>
            <span className="muted-text">Total learning interactions</span>
          </div>
          {breakdown.length === 0 ? (
            <div className="empty-inline">No study activity recorded yet.</div>
          ) : (
            <div className="breakdown-list">
              {breakdown.map((item) => (
                <div key={item.activity_type} className="breakdown-row">
                  <div className="breakdown-label">
                    <span className="capitalize">{item.activity_type}</span>
                    <strong>{item.count}</strong>
                  </div>
                  <div className="breakdown-track">
                    <div
                      className={`breakdown-fill fill-${item.activity_type}`}
                      style={{ width: `${(item.count / maxBreakdown) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Recent Quiz Results</h3>
        </div>
        {quizzes.length === 0 ? (
          <div className="empty-inline">No quizzes submitted yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Study Material</th>
                  <th>Type</th>
                  <th>Difficulty</th>
                  <th>Result</th>
                  <th>Score</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {quizzes.map((q) => (
                  <tr key={q.id}>
                    <td>{q.document_name || "Deleted Document"}</td>
                    <td className="uppercase">{q.question_type.replace(/_/g, " ")}</td>
                    <td className="capitalize">{q.difficulty}</td>
                    <td>
                      {q.correct_count}/{q.total_questions}
                    </td>
                    <td>
                      <span
                        className={`score-chip ${
                          q.score_percentage >= 70
                            ? "chip-good"
                            : q.score_percentage >= 40
                            ? "chip-mid"
                            : "chip-low"
                        }`}
                      >
                        {q.score_percentage}%
                      </span>
                    </td>
                    <td>{new Date(q.created_at + "Z").toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Learning Activity History</h3>
        </div>
        {activities.length === 0 ? (
          <div className="empty-inline">No learning history yet.</div>
        ) : (
          <div className="activity-list">
            {activities.map((act) => (
              <div key={act.id} className="activity-item">
                <div className={`activity-badge badge-${act.activity_type}`}>
                  {activityIcon(act.activity_type)}
                </div>
                <div className="activity-body">
                  <strong>{act.title}</strong>
                  <span>{act.details}</span>
                </div>
                <time className="activity-time">
                  {new Date(act.created_at + "Z").toLocaleString()}
                </time>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
