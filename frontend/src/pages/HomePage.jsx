import React from "react";
import {
  BookOpen,
  UploadCloud,
  MessageSquare,
  FileText,
  HelpCircle,
  TrendingUp,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Layers,
  CheckCircle,
} from "lucide-react";

const FEATURES = [
  {
    icon: UploadCloud,
    title: "Smart Material Upload",
    desc: "Drag & drop PDF, TXT, or DOCX notes. PyMuPDF extracts and chunks your study content automatically.",
  },
  {
    icon: MessageSquare,
    title: "AI Study Tutor",
    desc: "Ask doubts in plain English and request 5-mark, 10-mark, point-wise, or example-rich explanations.",
  },
  {
    icon: FileText,
    title: "4-Mode Summaries",
    desc: "Generate Short, Detailed, Important Points, or Exam-Oriented summaries with one-click copy & download.",
  },
  {
    icon: HelpCircle,
    title: "Practice Quiz Generator",
    desc: "Test yourself with MCQs, Fill in the Blanks, Short Answers, and Long Answers across Easy, Medium & Hard levels.",
  },
  {
    icon: Layers,
    title: "Document-Grounded RAG",
    desc: "Answers are strictly grounded in your uploaded materials—never invented or fabricated.",
  },
  {
    icon: TrendingUp,
    title: "Progress Analytics",
    desc: "Track uploaded notes, completed quizzes, score trends, and your complete study activity history.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Upload Study Material",
    desc: "Add lecture slides, textbook chapters, or handwritten-note transcripts in PDF, TXT, or DOCX format.",
  },
  {
    step: "02",
    title: "Intelligent Indexing",
    desc: "Our backend extracts text, validates readability, and splits content into searchable knowledge chunks.",
  },
  {
    step: "03",
    title: "Ask, Summarize & Practice",
    desc: "Chat with your AI tutor, create exam-ready summaries, and generate custom practice quizzes.",
  },
  {
    step: "04",
    title: "Evaluate & Improve",
    desc: "Submit quizzes for instant scoring, read explanations, and monitor your learning progress.",
  },
];

export default function HomePage({ onGetStarted }) {
  return (
    <div className="landing-page">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="landing-brand">
            <div className="brand-icon">
              <BookOpen size={20} />
            </div>
            <span>Intelligent Personal Study Assistant</span>
          </div>
          <button className="btn btn-primary btn-sm" onClick={onGetStarted}>
            Open Dashboard
            <ArrowRight size={16} />
          </button>
        </div>
      </header>

      <section className="hero-section">
        <div className="hero-inner">
          <div className="hero-badge">
            <Sparkles size={15} />
            <span>Your Personal AI-Powered Learning Companion</span>
          </div>
          <h1 className="hero-title">
            Master Complex Subjects Faster with{" "}
            <span className="gradient-text">Intelligent Study AI</span>
          </h1>
          <p className="hero-subtitle">
            Upload your PDFs, lecture notes, or study guides and turn them into an interactive
            personal tutor. Get simplified explanations, structured exam summaries, and instant
            practice quizzes—all grounded in your own learning materials.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" onClick={onGetStarted}>
              Get Started Free
              <ArrowRight size={18} />
            </button>
            <a className="btn btn-outline-light btn-lg" href="#how-it-works">
              See How It Works
            </a>
          </div>
          <div className="hero-trust">
            <span>
              <CheckCircle size={15} /> PDF, TXT & DOCX Support
            </span>
            <span>
              <ShieldCheck size={15} /> Document-Grounded Answers
            </span>
            <span>
              <Sparkles size={15} /> Instant Quiz Feedback
            </span>
          </div>
        </div>
      </section>

      <section className="landing-section" id="features">
        <div className="section-container">
          <div className="section-header">
            <span className="section-pill">Core Capabilities</span>
            <h2>Everything You Need to Revise Smarter</h2>
            <p>
              Designed specifically for students preparing for class tests, midterms, and
              university examinations.
            </p>
          </div>
          <div className="features-grid">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="feature-card">
                  <div className="feature-icon-box">
                    <Icon size={22} />
                  </div>
                  <h3>{feat.title}</h3>
                  <p>{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="landing-section landing-section-alt" id="how-it-works">
        <div className="section-container">
          <div className="section-header">
            <span className="section-pill">Workflow</span>
            <h2>How It Works in 4 Simple Steps</h2>
            <p>Go from raw PDF notes to exam-ready confidence in minutes.</p>
          </div>
          <div className="steps-grid">
            {STEPS.map((item) => (
              <div key={item.step} className="step-card">
                <span className="step-number">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            ))}
          </div>
          <div className="cta-banner">
            <div>
              <h3>Ready to supercharge your study session?</h3>
              <p>Jump into the Student Dashboard and upload your first document.</p>
            </div>
            <button className="btn btn-primary btn-lg" onClick={onGetStarted}>
              Get Started
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <BookOpen size={18} />
            <strong>Intelligent Personal Study Assistant</strong>
          </div>
          <p className="footer-tagline">
            Your Personal AI-Powered Learning Companion • Built with React, Flask & PyMuPDF
          </p>
        </div>
      </footer>
    </div>
  );
}
