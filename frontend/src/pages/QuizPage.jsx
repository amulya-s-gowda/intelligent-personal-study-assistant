import React, { useState } from "react";
import {
  HelpCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  Award,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { api } from "../services/api";
import { useStudy } from "../context/StudyContext";
import ActiveDocSelector from "../components/ActiveDocSelector";

const QUESTION_TYPES = [
  { id: "mcq", label: "Multiple Choice (MCQs)" },
  { id: "fill_in_blanks", label: "Fill in the Blanks" },
  { id: "short_answer", label: "Short Answer" },
  { id: "long_answer", label: "Long Answer" },
];

const DIFFICULTIES = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

export default function QuizPage({ onNavigate }) {
  const { selectedDocId, selectedDocument, addToast } = useStudy();

  const [questionType, setQuestionType] = useState("mcq");
  const [difficulty, setDifficulty] = useState("medium");
  const [numQuestions, setNumQuestions] = useState(5);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);

  const handleGenerate = async () => {
    if (!selectedDocId) {
      addToast("Please select a study document first.", "error");
      return;
    }
    setGenerating(true);
    setQuizResult(null);
    setAnswers({});
    try {
      const res = await api.generateQuestions(
        selectedDocId,
        questionType,
        difficulty,
        numQuestions
      );
      setQuestions(res.questions || []);
      addToast(`Generated ${res.questions?.length || 0} practice questions!`, "success");
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleAnswerChange = (idx, value) => {
    setAnswers((prev) => ({ ...prev, [idx]: value }));
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!questions.length || !selectedDocId) return;

    const payloadQuestions = questions.map((q, idx) => ({
      ...q,
      user_answer: answers[idx] || "",
    }));

    setSubmitting(true);
    try {
      const res = await api.submitQuiz(
        selectedDocId,
        questionType,
        difficulty,
        payloadQuestions
      );
      setQuizResult(res);
      addToast(`Quiz submitted! Score: ${res.score_percentage}%`, "success");
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setQuizResult(null);
  };

  return (
    <div className="page-stack">
      <ActiveDocSelector onNavigate={onNavigate} />

      <div className="card">
        <div className="card-header">
          <div>
            <h2>AI Practice Question Generator</h2>
            <p className="muted-text">
              Customize question format, difficulty, and count to test your understanding.
            </p>
          </div>
        </div>

        <div className="quiz-config-grid">
          <div className="form-group">
            <label htmlFor="q-type">Question Type</label>
            <select
              id="q-type"
              className="form-control"
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value)}
            >
              {QUESTION_TYPES.map((qt) => (
                <option key={qt.id} value={qt.id}>
                  {qt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="q-diff">Difficulty Level</label>
            <select
              id="q-diff"
              className="form-control"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="q-count">Number of Questions</label>
            <select
              id="q-count"
              className="form-control"
              value={numQuestions}
              onChange={(e) => setNumQuestions(Number(e.target.value))}
            >
              {[3, 5, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} Questions
                </option>
              ))}
            </select>
          </div>

          <div className="form-group form-action">
            <button
              className="btn btn-primary full-width"
              onClick={handleGenerate}
              disabled={!selectedDocId || generating}
            >
              {generating ? (
                <>
                  <Loader2 size={17} className="spin" /> Generating...
                </>
              ) : (
                <>
                  <Sparkles size={17} /> Generate Quiz
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {generating && (
        <div className="card loading-card">
          <Loader2 size={32} className="spin text-purple" />
          <strong>Building your personalized practice quiz...</strong>
          <p className="muted-text">
            Creating {numQuestions} {difficulty} {questionType.replace(/_/g, " ")} questions from{" "}
            {selectedDocument?.original_filename}.
          </p>
        </div>
      )}

      {!generating && quizResult && (
        <div className="card score-banner">
          <div className="score-banner-left">
            <div className="score-circle">
              <span>{quizResult.score_percentage}%</span>
            </div>
            <div>
              <span className="eyebrow-label">Quiz Completed</span>
              <h3>
                {quizResult.correct_count} / {quizResult.total_questions} Correct
              </h3>
              <p>{quizResult.feedback}</p>
            </div>
          </div>
          <div className="btn-group">
            <button className="btn btn-outline btn-sm" onClick={handleRetake}>
              <RotateCcw size={15} /> Retake Same Quiz
            </button>
            <button className="btn btn-primary btn-sm" onClick={handleGenerate}>
              <Award size={15} /> New Quiz
            </button>
          </div>
        </div>
      )}

      {!generating && questions.length > 0 && (
        <form className="page-stack" onSubmit={handleSubmitQuiz}>
          {(quizResult ? quizResult.graded_questions : questions).map((q, idx) => {
            const isGraded = Boolean(quizResult);
            return (
              <div
                key={idx}
                className={`card quiz-question-card ${
                  isGraded ? (q.is_correct ? "graded-correct" : "graded-wrong") : ""
                }`}
              >
                <div className="question-header">
                  <span className="question-num">Question {idx + 1}</span>
                  {isGraded && (
                    <span
                      className={`grade-pill ${q.is_correct ? "pill-pass" : "pill-fail"}`}
                    >
                      {q.is_correct ? (
                        <>
                          <CheckCircle2 size={14} /> Correct
                        </>
                      ) : (
                        <>
                          <XCircle size={14} /> Needs Review
                        </>
                      )}
                    </span>
                  )}
                </div>

                <h4 className="question-text">{q.question}</h4>

                {questionType === "mcq" && q.options?.length > 0 ? (
                  <div className="mcq-options">
                    {q.options.map((opt, optIdx) => {
                      const letter = String.fromCharCode(65 + optIdx);
                      const isSelected = (answers[idx] || "") === opt;
                      const isCorrectOpt = isGraded && opt === q.correct_answer;
                      const isWrongSelected =
                        isGraded && isSelected && opt !== q.correct_answer;

                      return (
                        <label
                          key={optIdx}
                          className={`mcq-option ${isSelected ? "selected" : ""} ${
                            isCorrectOpt ? "opt-correct" : ""
                          } ${isWrongSelected ? "opt-wrong" : ""}`}
                        >
                          <input
                            type="radio"
                            name={`q-${idx}`}
                            value={opt}
                            checked={isSelected}
                            disabled={isGraded}
                            onChange={() => handleAnswerChange(idx, opt)}
                          />
                          <span className="option-letter">{letter}</span>
                          <span className="option-text">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : questionType === "fill_in_blanks" ? (
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Type the missing word or phrase..."
                    value={answers[idx] || ""}
                    disabled={isGraded}
                    onChange={(e) => handleAnswerChange(idx, e.target.value)}
                  />
                ) : (
                  <textarea
                    className="form-control answer-textarea"
                    rows={questionType === "long_answer" ? 5 : 3}
                    placeholder="Write your answer here before submitting to compare with the model answer..."
                    value={answers[idx] || ""}
                    disabled={isGraded}
                    onChange={(e) => handleAnswerChange(idx, e.target.value)}
                  />
                )}

                {isGraded && (
                  <div className="explanation-box">
                    <div className="answer-comparison">
                      <strong>Correct / Model Answer:</strong>
                      <p>{q.correct_answer}</p>
                    </div>
                    <div className="explanation-text">
                      <strong>Explanation:</strong>
                      <p>{q.explanation}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {!quizResult && (
            <div className="quiz-submit-bar">
              <span className="muted-text">
                Answered {Object.values(answers).filter((v) => v?.trim()).length} of{" "}
                {questions.length} questions
              </span>
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="spin" /> Grading Quiz...
                  </>
                ) : (
                  <>
                    <HelpCircle size={18} /> Submit & Grade Quiz
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
