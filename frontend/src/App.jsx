import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "https://arios-backend.onrender.com";

const STATUS_STEPS = [
  { key: "queued", label: "Request received" },
  { key: "planning", label: "Planning task" },
  { key: "working", label: "Executing task" },
  { key: "completed", label: "Task completed" },
];

const NAV_ITEMS = [
  { id: "home", label: "Home" },
  { id: "features", label: "Features" },
  { id: "architecture", label: "Architecture" },
  { id: "tech-stack", label: "Tech Stack" },
];

function App() {
  const [sessionId] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [taskStatus, setTaskStatus] = useState("queued");
  const [taskProgress, setTaskProgress] = useState(0);

  const [chatHistory, setChatHistory] = useState([]);
  const [activePanel, setActivePanel] = useState(null);
  const [activeNav, setActiveNav] = useState("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const textareaRef = useRef(null);
  const messagesEndRef = useRef(null);
  const workspaceRef = useRef(null);

  /* -----------------------------
     Load history
  ----------------------------- */

  useEffect(() => {
    try {
      const saved = localStorage.getItem("arios_chats");

      if (saved) {
        setChatHistory(JSON.parse(saved));
      }
    } catch {
      setChatHistory([]);
    }
  }, []);

  /* -----------------------------
     Save history
  ----------------------------- */

  useEffect(() => {
    localStorage.setItem(
      "arios_chats",
      JSON.stringify(chatHistory)
    );
  }, [chatHistory]);

  /* -----------------------------
     Auto scroll messages
  ----------------------------- */

  useEffect(() => {
    if (messages.length > 0 || loading) {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [messages, loading, taskProgress]);

  /* -----------------------------
     Auto resize textarea
  ----------------------------- */

  useEffect(() => {
    if (!textareaRef.current) return;

    textareaRef.current.style.height = "auto";

    textareaRef.current.style.height = `${Math.min(
      textareaRef.current.scrollHeight,
      160
    )}px`;
  }, [input]);

  /* -----------------------------
     Section navigation
  ----------------------------- */

  const navigateToSection = (sectionId, focusInput = false) => {
    setActiveNav(sectionId === "workspace" ? "home" : sectionId);
    setMenuOpen(false);
    setMobileSidebar(false);

    if (sectionId === "workspace") {
      workspaceRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      if (focusInput) {
        setTimeout(() => {
          textareaRef.current?.focus({ preventScroll: true });
        }, 420);
      }
      return;
    }

    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  /* -----------------------------
     Save current conversation
  ----------------------------- */

  const saveCurrentChat = (currentMessages) => {
    if (!currentMessages.length) return;

    const firstUser = currentMessages.find(
      (message) => message.role === "user"
    );

    const title = firstUser
      ? firstUser.content.slice(0, 42)
      : "New conversation";

    const chat = {
      id: Date.now(),
      title,
      messages: currentMessages,
    };

    setChatHistory((current) => {
      const filtered = current.filter(
        (item) => item.title !== title
      );

      return [chat, ...filtered].slice(0, 10);
    });
  };

  /* -----------------------------
     New chat
  ----------------------------- */

  const newChat = () => {
    if (messages.length > 0 && !loading) {
      saveCurrentChat(messages);
    }

    setMessages([]);
    setInput("");
    setLoading(false);
    setTaskStatus("queued");
    setTaskProgress(0);
    setActivePanel(null);
    setMenuOpen(false);
    setMobileSidebar(false);

    navigateToSection("workspace", true);
  };

  /* -----------------------------
     Load chat
  ----------------------------- */

  const loadChat = (chat) => {
    if (loading) return;

    setMessages(chat.messages);
    setInput("");
    setTaskStatus("completed");
    setTaskProgress(100);
    setActivePanel(null);
    setMenuOpen(false);
    setMobileSidebar(false);

    navigateToSection("workspace", false);
  };

  /* -----------------------------
     Clear history
  ----------------------------- */

  const clearHistory = () => {
    setChatHistory([]);
    localStorage.removeItem("arios_chats");
  };

  /* -----------------------------
     Poll task
  ----------------------------- */

  const pollTask = async (taskId) => {
    const maxAttempts = 120;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((resolve) =>
        setTimeout(resolve, 1200)
      );

      const response = await fetch(
        `${API_URL}/tasks/${taskId}`
      );

      if (!response.ok) {
        throw new Error("Unable to check task status.");
      }

      const task = await response.json();

      setTaskStatus(task.status || "working");

      if (typeof task.progress === "number") {
        setTaskProgress(task.progress);
      }

      if (task.status === "completed") {
        return task;
      }

      if (task.status === "failed") {
        throw new Error(
          task.error || "ARIOS could not complete the task."
        );
      }
    }

    throw new Error(
      "The task is taking longer than expected."
    );
  };

  /* -----------------------------
     Send message
  ----------------------------- */

  const sendMessage = async () => {
    const text = input.trim();

    if (!text || loading) return;

    const userMessage = {
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((current) => [
      ...current,
      userMessage,
    ]);

    setInput("");
    setLoading(true);
    setTaskStatus("queued");
    setTaskProgress(0);

    try {
      const response = await fetch(`${API_URL}/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          session_id: sessionId,
        }),
      });

      if (!response.ok) {
        throw new Error(
          "ARIOS could not create the task."
        );
      }

      const task = await response.json();

      setTaskStatus(task.status || "queued");

      const completedTask = await pollTask(
        task.task_id
      );

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            completedTask.result ||
            "Task completed successfully.",
          timestamp: new Date().toISOString(),
        },
      ]);

      setTaskStatus("completed");
      setTaskProgress(100);
    } catch (error) {
      console.error(error);

      setTaskStatus("failed");
      setTaskProgress(0);

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          error: true,
          content:
            "I couldn't complete that task.\n\n" +
            `**Reason:** ${
              error.message || "Something went wrong."
            }`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);

      setTimeout(() => {
        textareaRef.current?.focus({ preventScroll: true });
      }, 100);
    }
  };

  /* -----------------------------
     Keyboard
  ----------------------------- */

  const handleKeyDown = (event) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey
    ) {
      event.preventDefault();
      sendMessage();
    }
  };

  /* -----------------------------
     Suggestions
  ----------------------------- */

  const applySuggestion = (text) => {
    setInput(text);
    setActivePanel(null);
    setMenuOpen(false);

    setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true });
    }, 50);
  };

  /* -----------------------------
     Copy response
  ----------------------------- */

  const copyMessage = async (content, index) => {
    try {
      await navigator.clipboard.writeText(content);

      setCopiedIndex(index);

      setTimeout(() => {
        setCopiedIndex(null);
      }, 1600);
    } catch (error) {
      console.error(error);
    }
  };

  /* -----------------------------
     Retry
  ----------------------------- */

  const retryLastMessage = () => {
    if (loading) return;

    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => message.role === "user");

    if (!lastUserMessage) return;

    setInput(lastUserMessage.content);

    setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true });
    }, 50);
  };

  /* -----------------------------
     Status helpers
  ----------------------------- */

  const getStatusLabel = () => {
    switch (taskStatus) {
      case "queued":
        return "Request received";

      case "planning":
        return "Planning your task";

      case "working":
        return "ARIOS is working";

      case "completed":
        return "Task completed";

      case "failed":
        return "Task failed";

      default:
        return "Working";
    }
  };

  const getActiveStep = () => {
    if (taskStatus === "queued") return 0;
    if (taskStatus === "planning") return 1;
    if (taskStatus === "working") return 2;
    if (taskStatus === "completed") return 3;

    return 0;
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return "";

    try {
      return new Date(timestamp).toLocaleTimeString(
        [],
        {
          hour: "2-digit",
          minute: "2-digit",
        }
      );
    } catch {
      return "";
    }
  };

  /* -----------------------------
     Render
  ----------------------------- */

  return (
    <div className="cosmic-page">
      {/* Ambient backdrop aura */}
      <div className="arios-backdrop-aura" aria-hidden="true" />

      {/* Mobile backdrop & slide-out drawer */}
      {mobileSidebar && (
        <div
          className="mobile-backdrop"
          onClick={() => setMobileSidebar(false)}
        />
      )}

      <aside
        className={`mobile-drawer ${mobileSidebar ? "mobile-drawer-open" : ""}`}
        aria-label="Mobile navigation"
      >
        <div className="mobile-drawer-header">
          <div className="brand-lockup">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" strokeOpacity="0.45" />
              <path d="M12 4.5L17.5 18.5H14.8L13.5 15H10.5L9.2 18.5H6.5L12 4.5ZM11.2 12.8H12.8L12 10.2L11.2 12.8Z" fill="currentColor" />
            </svg>
            <span className="brand-wordmark">ARIOS</span>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => setMobileSidebar(false)}
            aria-label="Close menu"
          >
            ×
          </button>
        </div>

        <nav className="mobile-nav-list">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-item ${activeNav === item.id ? "active" : ""}`}
              onClick={() => navigateToSection(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className="mobile-nav-item"
            onClick={() => navigateToSection("workspace", true)}
          >
            Live Workspace
          </button>
        </nav>

        <div className="mobile-drawer-divider" />

        <div className="mobile-drawer-actions">
          <button
            type="button"
            className="mobile-nav-item"
            onClick={() => {
              setActivePanel("settings");
              setMobileSidebar(false);
            }}
          >
            Settings
          </button>
          <button
            type="button"
            className="mobile-nav-item"
            onClick={() => {
              setActivePanel("about");
              setMobileSidebar(false);
            }}
          >
            About ARIOS
          </button>
        </div>

        {chatHistory.length > 0 && (
          <div className="mobile-history">
            <div className="section-heading">
              <span>Recent</span>
              <button
                type="button"
                onClick={clearHistory}
                className="clear-button"
              >
                Clear
              </button>
            </div>
            <div className="history-list">
              {chatHistory.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  className="history-item"
                  onClick={() => loadChat(chat)}
                >
                  <span className="history-icon">◈</span>
                  <span className="history-title">{chat.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Centered Cosmic Rounded Website Frame */}
      <main className="arios-frame-surface">
        {/* =========================================
            HERO & PRIMARY NAVIGATION
        ========================================== */}
        <div id="home" className="hero-stage">
          <header className="frame-header">
            <nav aria-label="Primary Navigation" className="frame-nav">
              {/* Left: ARIOS Logo */}
              <button
                type="button"
                className="brand-button"
                onClick={() => navigateToSection("home")}
              >
                <div className="brand-lockup">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" strokeOpacity="0.45" />
                    <path d="M12 4.5L17.5 18.5H14.8L13.5 15H10.5L9.2 18.5H6.5L12 4.5ZM11.2 12.8H12.8L12 10.2L11.2 12.8Z" fill="currentColor" />
                  </svg>
                  <span className="brand-wordmark">ARIOS</span>
                </div>
                <svg
                  width="68"
                  height="6"
                  viewBox="0 0 68 6"
                  fill="none"
                  aria-hidden="true"
                  className="brand-arc"
                >
                  <path
                    d="M1 4.5C20 1.2 46 1.2 67 3.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>

              {/* Center: Pill Navigation Links */}
              <div className="nav-pills" role="tablist" aria-label="Sections">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={activeNav === item.id ? "page" : undefined}
                    className={`nav-pill ${activeNav === item.id ? "nav-pill-active" : ""}`}
                    onClick={() => navigateToSection(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Right: Actions */}
              <div className="nav-actions">
                <a
                  href="https://github.com/aryan6002261/arios-ai"
                  target="_blank"
                  rel="noreferrer"
                  className="nav-pill nav-action-secondary"
                >
                  GitHub
                </a>
                <button
                  type="button"
                  className="nav-pill nav-pill-active nav-action-primary"
                  onClick={() => navigateToSection("workspace", true)}
                >
                  Live Demo
                </button>
                <button
                  type="button"
                  className="mobile-menu-button"
                  onClick={() => setMobileSidebar(true)}
                  aria-label="Open menu"
                >
                  ☰
                </button>
              </div>
            </nav>
          </header>

          {/* Upper Hero Copy */}
          <section className="hero-upper">
            <div className="hero-badge" role="status">
              <span className="hero-badge-lead">ARIOS</span>
              <span className="hero-badge-text">Autonomous AI Taskmaster</span>
            </div>

            <div className="hero-headline-wrap">
              <h1>Meet ARIOS — Your Autonomous AI Taskmaster</h1>
              <svg
                width="36"
                height="36"
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="hero-sparkle"
              >
                <path d="M16 4L17.8 11.2L25 13L17.8 14.8L16 22L14.2 14.8L7 13L14.2 11.2L16 4Z" fill="currentColor" />
                <path d="M28 19L29 23L33 24L29 25L28 29L27 25L23 24L27 23L28 19Z" fill="currentColor" fillOpacity="0.75" />
              </svg>
            </div>

            <p className="hero-subtitle">
              Delegate complex goals and watch autonomous task execution, AI-powered workflows, and real-time progress tracking unfold seamlessly.
            </p>
          </section>

          {/* Lower Hero: Glowing Purple Planetary Sphere */}
          <section className="hero-planet-section">
            <div className="arios-orb-halo" aria-hidden="true" />
            <div className="arios-planet-orb" aria-hidden="true" />

            <div className="hero-planet-content">
              <h2>From Simple Prompts to Autonomous Execution</h2>
              <p>
                Engineered with React, FastAPI, Google ADK, Gemini, and Firestore for resilient multi-agent orchestration and live state synchronization.
              </p>

              <button
                type="button"
                className="scroll-indicator"
                onClick={() => navigateToSection("workspace", true)}
                aria-label="Scroll down to ARIOS task workspace"
              >
                ↓
              </button>
            </div>
          </section>
        </div>

        {/* =========================================
            LIVE INTERACTIVE TASKMASTER WORKSPACE
        ========================================== */}
        <section
          id="workspace"
          ref={workspaceRef}
          className="workspace-section"
          aria-label="ARIOS Taskmaster Workspace"
        >
          <div className="workspace-toolbar">
            <div className="workspace-title-group">
              <span className="section-kicker">Interactive Workspace</span>
              <h2>{messages.length ? "Current conversation" : "Start a new task"}</h2>
            </div>

            <div className="workspace-controls">
              <button
                type="button"
                className="ghost-pill"
                onClick={newChat}
              >
                + New conversation
              </button>
              <button
                type="button"
                className="ghost-pill"
                onClick={() => setActivePanel("settings")}
              >
                Settings
              </button>
              <div className="menu-anchor">
                <button
                  type="button"
                  className="icon-pill"
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-label="Workspace menu"
                >
                  ⋯
                </button>

                {menuOpen && (
                  <div className="dropdown">
                    <button
                      type="button"
                      onClick={() => {
                        setActivePanel("settings");
                        setMenuOpen(false);
                      }}
                    >
                      Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePanel("about");
                        setMenuOpen(false);
                      }}
                    >
                      About ARIOS
                    </button>
                    <div className="dropdown-line" />
                    <button type="button" onClick={newChat}>
                      + New conversation
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="workspace-grid">
            {/* Compact History Column */}
            <aside className="history-panel" aria-label="Recent conversations">
              <div className="section-heading">
                <span>Recent</span>
                {chatHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="clear-button"
                  >
                    Clear
                  </button>
                )}
              </div>

              {chatHistory.length === 0 ? (
                <div className="history-empty">
                  <div className="history-empty-icon">◌</div>
                  <span>Your conversations will appear here.</span>
                </div>
              ) : (
                <div className="history-list">
                  {chatHistory.map((chat) => (
                    <button
                      key={chat.id}
                      type="button"
                      className="history-item"
                      onClick={() => loadChat(chat)}
                    >
                      <span className="history-icon">◈</span>
                      <span className="history-title">{chat.title}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="history-panel-footer">
                <button
                  type="button"
                  className="sidebar-action"
                  onClick={() => setActivePanel("about")}
                >
                  About ARIOS
                </button>
                <div className="sidebar-version">
                  <span>ARIOS</span>
                  <span>·</span>
                  <span>v1.0</span>
                </div>
              </div>
            </aside>

            {/* Chat Canvas + Composer */}
            <div className="chat-surface">
              <div className="chat-scroll">
                {messages.length === 0 ? (
                  <div className="workspace-empty">
                    <div className="workspace-empty-mark">◈</div>
                    <h3>What should I get done?</h3>
                    <p>
                      Give ARIOS a task. It will plan the work, execute it asynchronously, and return the result.
                    </p>

                    <div className="suggestion-grid">
                      <button
                        type="button"
                        className="suggestion"
                        onClick={() =>
                          applySuggestion(
                            "Explain recursion simply with an example"
                          )
                        }
                      >
                        <div className="suggestion-symbol">✦</div>
                        <div>
                          <strong>Explain a concept</strong>
                          <span>Make something difficult easy</span>
                        </div>
                        <b>↗</b>
                      </button>

                      <button
                        type="button"
                        className="suggestion"
                        onClick={() =>
                          applySuggestion(
                            "Create a 7-day study plan for data structures"
                          )
                        }
                      >
                        <div className="suggestion-symbol">◫</div>
                        <div>
                          <strong>Build a plan</strong>
                          <span>Turn a goal into clear steps</span>
                        </div>
                        <b>↗</b>
                      </button>

                      <button
                        type="button"
                        className="suggestion"
                        onClick={() =>
                          applySuggestion(
                            "Calculate 25 × 48 and explain the calculation"
                          )
                        }
                      >
                        <div className="suggestion-symbol">∑</div>
                        <div>
                          <strong>Solve something</strong>
                          <span>Calculate and explain the answer</span>
                        </div>
                        <b>↗</b>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="messages">
                    {messages.map((message, index) => (
                      <div
                        key={index}
                        className={`message ${message.role}`}
                      >
                        {message.role === "assistant" ? (
                          <div className="assistant-avatar">◈</div>
                        ) : (
                          <div className="user-avatar">YOU</div>
                        )}

                        <div className="message-main">
                          <div className="message-meta">
                            <strong>
                              {message.role === "assistant" ? "ARIOS" : "You"}
                            </strong>
                            <span>{formatTime(message.timestamp)}</span>
                          </div>

                          <div
                            className={`message-body ${
                              message.error ? "message-error" : ""
                            }`}
                          >
                            {message.role === "assistant" ? (
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {message.content}
                              </ReactMarkdown>
                            ) : (
                              <p>{message.content}</p>
                            )}
                          </div>

                          {message.role === "assistant" && (
                            <div className="message-actions">
                              <button
                                type="button"
                                onClick={() =>
                                  copyMessage(message.content, index)
                                }
                              >
                                {copiedIndex === index ? "✓ Copied" : "Copy"}
                              </button>

                              {message.error && (
                                <button
                                  type="button"
                                  onClick={retryLastMessage}
                                >
                                  Retry
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {loading && (
                      <div className="agent-work">
                        <div className="work-icon">
                          <div className="work-pulse">◈</div>
                        </div>

                        <div className="work-content">
                          <div className="work-header">
                            <div>
                              <strong>{getStatusLabel()}</strong>
                              <span>ARIOS autonomous task</span>
                            </div>
                            <span className="work-percent">
                              {taskProgress}%
                            </span>
                          </div>

                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{
                                width: `${Math.max(taskProgress, 4)}%`,
                              }}
                            />
                          </div>

                          <div className="work-steps">
                            {STATUS_STEPS.map((step, index) => {
                              const active = getActiveStep();
                              const completed = index < active;
                              const current = index === active;

                              return (
                                <div
                                  key={step.key}
                                  className={`work-step ${
                                    completed ? "complete" : ""
                                  } ${current ? "current" : ""}`}
                                >
                                  <span className="step-dot">
                                    {completed
                                      ? "✓"
                                      : current
                                      ? "•"
                                      : ""}
                                  </span>
                                  <span>{step.label}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Composer */}
              <div className="composer-zone">
                <div className="composer">
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      loading
                        ? "ARIOS is working..."
                        : "Give ARIOS a task..."
                    }
                    rows={1}
                    disabled={loading}
                  />

                  <div className="composer-bottom">
                    <div className="composer-info">
                      <span className="composer-ai">◈</span>
                      <span>
                        {loading
                          ? "Autonomous task in progress"
                          : "ARIOS can plan and execute tasks"}
                      </span>
                    </div>

                    <div className="composer-actions">
                      <span className="enter-hint">Enter ↵</span>
                      <button
                        type="button"
                        className="send-button"
                        onClick={sendMessage}
                        disabled={loading || !input.trim()}
                        aria-label="Send message"
                      >
                        ↑
                      </button>
                    </div>
                  </div>
                </div>

                <p className="composer-disclaimer">
                  ARIOS can make mistakes. Verify important information.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================
            FEATURES
        ========================================== */}
        <section id="features" className="info-section">
          <div className="section-intro">
            <span className="section-kicker">Features</span>
            <h2>Built for structured, autonomous task completion</h2>
          </div>

          <div className="bento-grid">
            <article className="bento-card bento-wide">
              <span className="bento-index">01</span>
              <h3>Multi-Agent Taskmaster Pipeline</h3>
              <p>
                Simple questions return fast direct responses, math prompts invoke the built-in calculator, and complex goals trigger a sequential planner, parallel research and analysis pass, and final synthesis.
              </p>
            </article>

            <article className="bento-card">
              <span className="bento-index">02</span>
              <h3>Real-Time Progress Tracking</h3>
              <p>
                Watch every task move transparently through queued, planning, working, and completed states via live polling.
              </p>
            </article>

            <article className="bento-card">
              <span className="bento-index">03</span>
              <h3>Markdown & GFM Rendering</h3>
              <p>
                Responses format cleanly with headings, lists, tables, blockquotes, and code blocks ready to copy.
              </p>
            </article>

            <article className="bento-card bento-wide">
              <span className="bento-index">04</span>
              <h3>Local Conversation History</h3>
              <p>
                Revisit up to 10 recent conversations stored locally in your browser and clear them anytime from the workspace or settings panel.
              </p>
            </article>
          </div>
        </section>

        {/* =========================================
            ARCHITECTURE
        ========================================== */}
        <section id="architecture" className="info-section">
          <div className="section-intro">
            <span className="section-kicker">Architecture</span>
            <h2>How every task flows through ARIOS</h2>
          </div>

          <div className="pipeline-grid">
            <div className="pipeline-step">
              <span className="pipeline-num">01</span>
              <h3>Submit Goal</h3>
              <p>Send a prompt from the React workspace to POST /tasks.</p>
            </div>
            <div className="pipeline-step">
              <span className="pipeline-num">02</span>
              <h3>Route & Plan</h3>
              <p>Classify simple queries, arithmetic calculations, or multi-step plans.</p>
            </div>
            <div className="pipeline-step">
              <span className="pipeline-num">03</span>
              <h3>Analyze in Parallel</h3>
              <p>Run research and analysis concurrently before synthesizing the final output.</p>
            </div>
            <div className="pipeline-step">
              <span className="pipeline-num">04</span>
              <h3>Poll & Deliver</h3>
              <p>Track completion progress via GET /tasks/&#123;task_id&#125; and render Markdown results.</p>
            </div>
          </div>
        </section>

        {/* =========================================
            TECH STACK
        ========================================== */}
        <section id="tech-stack" className="info-section">
          <div className="section-intro">
            <span className="section-kicker">Tech Stack</span>
            <h2>Core technologies powering the workspace</h2>
          </div>

          <div className="stack-list">
            <div className="stack-item">
              <strong>React & Vite</strong>
              <span>Interactive frontend UI, markdown rendering, and local history state</span>
            </div>
            <div className="stack-item">
              <strong>FastAPI Backend</strong>
              <span>Asynchronous Python REST API hosting task routes, ADK runner, and CORS</span>
            </div>
            <div className="stack-item">
              <strong>Google ADK & Gemini</strong>
              <span>Multi-agent orchestration, session memory, and autonomous task execution</span>
            </div>
            <div className="stack-item">
              <strong>Cloud Firestore</strong>
              <span>Persistent task state tracking with seamless in-memory fallback</span>
            </div>
          </div>
        </section>

        {/* =========================================
            QUIET FOOTER
        ========================================== */}
        <footer className="frame-footer">
          <div className="footer-brand">
            <span className="brand-wordmark">ARIOS</span>
            <span className="footer-sep" aria-hidden="true">·</span>
            <span className="footer-note">Autonomous Reasoning & Intelligence Operating System</span>
          </div>

          <div className="footer-links">
            <button type="button" onClick={() => navigateToSection("home")}>
              Home
            </button>
            <button type="button" onClick={() => navigateToSection("workspace", true)}>
              Workspace
            </button>
            <button type="button" onClick={() => setActivePanel("settings")}>
              Settings
            </button>
            <button type="button" onClick={() => setActivePanel("about")}>
              About
            </button>
          </div>
        </footer>
      </main>

      {/* =========================================
          SETTINGS MODAL
      ========================================== */}
      {activePanel === "settings" && (
        <div
          className="modal-backdrop"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span>ARIOS</span>
                <h2>Settings</h2>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={() => setActivePanel(null)}
                aria-label="Close settings"
              >
                ×
              </button>
            </div>

            <div className="setting-card">
              <div className="setting-icon">◈</div>
              <div>
                <strong>Autonomous taskmaster</strong>
                <p>
                  ARIOS receives your request, creates a background task, and executes it through the agent.
                </p>
              </div>
              <span className="setting-badge">Active</span>
            </div>

            <div className="setting-card">
              <div className="setting-icon">◷</div>
              <div>
                <strong>Local chat history</strong>
                <p>
                  Your recent conversations are stored locally in this browser.
                </p>
              </div>
              <span className="setting-badge">Local</span>
            </div>

            <button
              type="button"
              className="danger-button"
              onClick={clearHistory}
            >
              Clear all chat history
            </button>
          </div>
        </div>
      )}

      {/* =========================================
          ABOUT MODAL
      ========================================== */}
      {activePanel === "about" && (
        <div
          className="modal-backdrop"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="modal about-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span>About</span>
                <h2>ARIOS</h2>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={() => setActivePanel(null)}
                aria-label="Close about dialog"
              >
                ×
              </button>
            </div>

            <div className="about-mark">◈</div>

            <h3>
              Autonomous Reasoning &
              <br />
              Intelligence Operating System
            </h3>

            <p>
              ARIOS is a general-purpose AI taskmaster designed to understand requests, execute tasks asynchronously, and return useful results.
            </p>

            <div className="tech-stack">
              <span>Google ADK</span>
              <span>Gemini</span>
              <span>FastAPI</span>
              <span>Firestore</span>
              <span>React</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
