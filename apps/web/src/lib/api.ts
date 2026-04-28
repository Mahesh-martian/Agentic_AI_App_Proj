const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export async function login(email: string, password: string) {
  const response = await fetch(`${API_BASE_URL}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error("Login failed");
  }

  return (await response.json()) as { token: string };
}

export async function register(email: string, password: string) {
  const response = await fetch(`${API_BASE_URL}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error("Registration failed");
  }

  return (await response.json()) as { token: string };
}

export async function streamPrompt(
  token: string,
  prompt: string,
  conversationId: string | null,
  onToken: (text: string) => void,
  onDone: (nextConversationId: string) => void,
) {
  const response = await fetch(`${API_BASE_URL}/v1/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, conversationId: conversationId ?? undefined }),
  });

  if (!response.ok || !response.body) {
    throw new Error("Streaming failed");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const event of events) {
      if (!event.startsWith("data:")) {
        continue;
      }

      const json = event.replace(/^data:\s*/, "");
      const payload = JSON.parse(json) as
        | { type: "token"; token: string }
        | { type: "done"; conversationId: string };

      if (payload.type === "token") {
        onToken(payload.token);
      } else {
        onDone(payload.conversationId);
      }
    }
  }
}
