import React, { useState } from "react";
import { StudyProvider } from "./context/StudyContext";
import Layout from "./components/Layout";
import HomePage from "./pages/HomePage";
import DashboardPage from "./pages/DashboardPage";
import UploadPage from "./pages/UploadPage";
import AssistantPage from "./pages/AssistantPage";
import SummaryPage from "./pages/SummaryPage";
import QuizPage from "./pages/QuizPage";
import ProgressPage from "./pages/ProgressPage";

export default function App() {
  const [activePage, setActivePage] = useState("home");

  const renderWorkspacePage = () => {
    switch (activePage) {
      case "dashboard":
        return <DashboardPage onNavigate={setActivePage} />;
      case "upload":
        return <UploadPage onNavigate={setActivePage} />;
      case "assistant":
        return <AssistantPage onNavigate={setActivePage} />;
      case "summary":
        return <SummaryPage onNavigate={setActivePage} />;
      case "quiz":
        return <QuizPage onNavigate={setActivePage} />;
      case "progress":
        return <ProgressPage onNavigate={setActivePage} />;
      default:
        return <DashboardPage onNavigate={setActivePage} />;
    }
  };

  return (
    <StudyProvider>
      {activePage === "home" ? (
        <HomePage onGetStarted={() => setActivePage("dashboard")} />
      ) : (
        <Layout activePage={activePage} onNavigate={setActivePage}>
          {renderWorkspacePage()}
        </Layout>
      )}
    </StudyProvider>
  );
}
