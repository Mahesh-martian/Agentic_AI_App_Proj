import { FormEvent, useMemo, useState } from "react";
import { login, register, streamPrompt } from "./lib/api";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export function App() {
  const [email, setEmail] = useState("demo@example.com");
  const [password, setPassword] = useState("demo12345");
  const [token, setToken] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  const headerTitle = useMemo(() => {
    return token ? "Live AI Session" : "Secure Session Login";
  }, [token]);

  async function handleAuth(isRegister: boolean) {
    const payload = isRegister ? await register(email, password) : await login(email, password);
    setToken(payload.token);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!token || !prompt.trim() || isStreaming) {
      return;
    }

    const userText = prompt.trim();
    setPrompt("");
    setMessages((prev) => [...prev, { role: "user", content: userText }, { role: "assistant", content: "" }]);
    setIsStreaming(true);

    await streamPrompt(
      token,
      userText,
      conversationId,
      (tokenChunk) => {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === "assistant") {
            last.content += tokenChunk;
          }
          return next;
        });
      },
      (nextConversationId) => {
        setConversationId(nextConversationId);
      },
    );

    setIsStreaming(false);
  }

  return (
    <main className="page-shell">
      <div className="glow glow-a" />
      <div className="glow glow-b" />

      <section className="panel">
        <header className="panel-header">
          <p className="eyebrow">Realtime GenAI</p>
          <h1>{headerTitle}</h1>
        </header>

        {!token ? (
          <div className="auth-grid">
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="Password"
            />
            <div className="button-row">
              <button onClick={() => void handleAuth(false)}>Login</button>
              <button className="secondary" onClick={() => void handleAuth(true)}>
                Register
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="chat-window">
              {messages.length === 0 && (
                <div className="empty-state">
                  <p>Start with a real-time prompt. You will see token-by-token output.</p>
                </div>
              )}

              {messages.map((message, idx) => (
                <article key={idx} className={`message ${message.role}`}>
                  <span>{message.role}</span>
                  <p>{message.content || "..."}</p>
                </article>
              ))}
            </div>

            <form className="composer" onSubmit={handleSubmit}>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Ask for analysis, drafting, classification, or an operational decision..."
              />
              <button disabled={isStreaming} type="submit">
                {isStreaming ? "Streaming..." : "Send"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
