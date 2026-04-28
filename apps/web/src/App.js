import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { login, register, streamPrompt } from "./lib/api";
export function App() {
    const [email, setEmail] = useState("demo@example.com");
    const [password, setPassword] = useState("demo12345");
    const [token, setToken] = useState(null);
    const [prompt, setPrompt] = useState("");
    const [messages, setMessages] = useState([]);
    const [conversationId, setConversationId] = useState(null);
    const [isStreaming, setIsStreaming] = useState(false);
    const headerTitle = useMemo(() => {
        return token ? "Live AI Session" : "Secure Session Login";
    }, [token]);
    async function handleAuth(isRegister) {
        const payload = isRegister ? await register(email, password) : await login(email, password);
        setToken(payload.token);
    }
    async function handleSubmit(event) {
        event.preventDefault();
        if (!token || !prompt.trim() || isStreaming) {
            return;
        }
        const userText = prompt.trim();
        setPrompt("");
        setMessages((prev) => [...prev, { role: "user", content: userText }, { role: "assistant", content: "" }]);
        setIsStreaming(true);
        await streamPrompt(token, userText, conversationId, (tokenChunk) => {
            setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last && last.role === "assistant") {
                    last.content += tokenChunk;
                }
                return next;
            });
        }, (nextConversationId) => {
            setConversationId(nextConversationId);
        });
        setIsStreaming(false);
    }
    return (_jsxs("main", { className: "page-shell", children: [_jsx("div", { className: "glow glow-a" }), _jsx("div", { className: "glow glow-b" }), _jsxs("section", { className: "panel", children: [_jsxs("header", { className: "panel-header", children: [_jsx("p", { className: "eyebrow", children: "Realtime GenAI" }), _jsx("h1", { children: headerTitle })] }), !token ? (_jsxs("div", { className: "auth-grid", children: [_jsx("input", { value: email, onChange: (e) => setEmail(e.target.value), placeholder: "Email" }), _jsx("input", { value: password, onChange: (e) => setPassword(e.target.value), type: "password", placeholder: "Password" }), _jsxs("div", { className: "button-row", children: [_jsx("button", { onClick: () => void handleAuth(false), children: "Login" }), _jsx("button", { className: "secondary", onClick: () => void handleAuth(true), children: "Register" })] })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "chat-window", children: [messages.length === 0 && (_jsx("div", { className: "empty-state", children: _jsx("p", { children: "Start with a real-time prompt. You will see token-by-token output." }) })), messages.map((message, idx) => (_jsxs("article", { className: `message ${message.role}`, children: [_jsx("span", { children: message.role }), _jsx("p", { children: message.content || "..." })] }, idx)))] }), _jsxs("form", { className: "composer", onSubmit: handleSubmit, children: [_jsx("textarea", { value: prompt, onChange: (e) => setPrompt(e.target.value), rows: 3, placeholder: "Ask for analysis, drafting, classification, or an operational decision..." }), _jsx("button", { disabled: isStreaming, type: "submit", children: isStreaming ? "Streaming..." : "Send" })] })] }))] })] }));
}
//# sourceMappingURL=App.js.map