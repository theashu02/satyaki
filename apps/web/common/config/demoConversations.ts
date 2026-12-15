import type { GeminiConversation } from "@/common/types";

const NOW = 1796590000000;

export const INITIAL_DEMO_CONVERSATIONS: GeminiConversation[] = [
  {
    id: "conv-sse-architecture",
    title: "SSE vs WebSockets for AI streaming",
    updatedAt: NOW - 1000 * 60 * 35,
    pinned: true,
    isTemporary: false,
    isTask: false,
    gemId: null,
    messages: [
      {
        id: "msg-1",
        role: "user",
        content:
          "Compare Server-Sent Events vs WebSockets for low-latency LLM token streaming.",
        createdAt: NOW - 1000 * 60 * 36,
        modelId: "neon",
      },
      {
        id: "msg-2",
        role: "assistant",
        modelId: "neon",
        thinkingDurationSec: 3,
        thinkingSummary:
          "Evaluated unidirectional token delivery characteristics, HTTP/2 multiplexing behavior, proxy traversal, and automatic reconnection ergonomics between SSE and WebSockets.",
        createdAt: NOW - 1000 * 60 * 35,
        content: `For **unidirectional AI token streaming**, **Server-Sent Events (SSE)** over HTTP/2 or HTTP/3 is usually the cleaner default, while **WebSockets** shine for bidirectional real-time audio or collaborative state.

### Quick comparison

| Dimension | Server-Sent Events (SSE) | WebSockets |
| --- | --- | --- |
| Direction | Server → Client (POST/GET stream) | Full-duplex bidirectional |
| Transport | Standard HTTP/1.1, HTTP/2, HTTP/3 | Upgrade handshake (\`ws://\` / \`wss://\`) |
| Reconnection | Built-in \`Last-Event-ID\` support | Custom backoff & state recovery |
| Proxies & CDNs | Works through standard HTTP layers | Requires sticky/upgrade-aware proxies |

### When to choose each
- **Choose SSE** for text/markdown chat completions, multi-model parallel streams, and clean abort control via \`AbortController\`.
- **Choose WebSockets** for Gemini Live–style duplex voice sessions, interruptible audio streams, or multiplayer cursors.

\`\`\`ts
const controller = new AbortController();
const res = await fetch("/api/chat", {
  method: "POST",
  signal: controller.signal,
  body: JSON.stringify({ prompt }),
});
\`\`\``,
      },
    ],
  },
  {
    id: "conv-canvas-timer",
    title: "Minimalist focus timer in Canvas",
    updatedAt: NOW - 1000 * 60 * 60 * 5,
    pinned: false,
    isTemporary: false,
    isTask: false,
    gemId: "coding-partner",
    messages: [
      {
        id: "msg-3",
        role: "user",
        content: "Build a clean focus timer widget with Material 3 surfaces.",
        createdAt: NOW - 1000 * 60 * 60 * 5 - 30000,
        modelId: "pro",
        toolId: "canvas",
      },
      {
        id: "msg-4",
        role: "assistant",
        modelId: "pro",
        toolId: "canvas",
        thinkingDurationSec: 4,
        thinkingSummary:
          "Structured a standalone HTML preview with crisp Material 3 tonal pills, accessible timer controls, and high-contrast typography.",
        createdAt: NOW - 1000 * 60 * 60 * 5,
        content: `I created an interactive **Material 3 Focus Timer** in Canvas with live start, pause, and reset controls. Open Canvas to preview or edit the HTML directly.`,
        canvasArtifact: {
          id: "art-focus-timer",
          title: "Focus Timer Widget",
          language: "html",
          kind: "html",
          updatedAt: NOW - 1000 * 60 * 60 * 5,
          content: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body {
    margin: 0;
    min-height: 100vh;
    display: grid;
    place-items: center;
    font-family: system-ui, -apple-system, sans-serif;
    background: #f0f4f9;
    color: #1f1f1f;
  }
  .card {
    background: #ffffff;
    border-radius: 28px;
    padding: 36px 44px;
    text-align: center;
    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.06);
    min-width: 280px;
  }
  .pill {
    display: inline-block;
    padding: 6px 14px;
    border-radius: 999px;
    background: #d3e3fd;
    color: #041e49;
    font-size: 13px;
    font-weight: 600;
  }
  .time {
    font-size: 56px;
    font-weight: 500;
    letter-spacing: -0.03em;
    margin: 20px 0 24px;
    font-variant-numeric: tabular-nums;
  }
  .actions {
    display: flex;
    gap: 10px;
    justify-content: center;
  }
  button {
    border: 0;
    border-radius: 999px;
    padding: 10px 22px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }
  .primary {
    background: #0b57d0;
    color: #ffffff;
  }
  .ghost {
    background: #e9eef6;
    color: #1f1f1f;
  }
</style>
</head>
<body>
  <div class="card">
    <span class="pill">Deep Focus</span>
    <div class="time" id="clock">25:00</div>
    <div class="actions">
      <button class="primary" id="toggle">Start</button>
      <button class="ghost" id="reset">Reset</button>
    </div>
  </div>
  <script>
    let seconds = 25 * 60;
    let timer = null;
    const clock = document.getElementById("clock");
    const toggle = document.getElementById("toggle");
    const render = () => {
      const m = String(Math.floor(seconds / 60)).padStart(2, "0");
      const s = String(seconds % 60).padStart(2, "0");
      clock.textContent = m + ":" + s;
    };
    toggle.onclick = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
        toggle.textContent = "Resume";
      } else {
        toggle.textContent = "Pause";
        timer = setInterval(() => {
          if (seconds > 0) { seconds--; render(); }
        }, 1000);
      }
    };
    document.getElementById("reset").onclick = () => {
      clearInterval(timer);
      timer = null;
      seconds = 25 * 60;
      toggle.textContent = "Start";
      render();
    };
  </script>
</body>
</html>`,
        },
      },
    ],
  },
  {
    id: "conv-scheduled-digest",
    title: "Daily monorepo CI & PR summary",
    updatedAt: NOW - 1000 * 60 * 60 * 28,
    pinned: false,
    isTemporary: false,
    isTask: true,
    gemId: null,
    messages: [
      {
        id: "msg-5",
        role: "user",
        content:
          "Summarize failing workspace checks and open PR blockers every morning.",
        createdAt: NOW - 1000 * 60 * 60 * 28 - 10000,
        modelId: "neon",
        composerMode: "task",
      },
      {
        id: "msg-6",
        role: "assistant",
        modelId: "neon",
        composerMode: "task",
        createdAt: NOW - 1000 * 60 * 60 * 28,
        content: `### Task Configured: Daily Monorepo CI & PR Summary

- **Schedule**: Every weekday at **9:00 AM**
- **Scope**: Workspace typechecks, ESLint status, and open PR review queue
- **Delivery**: Pinned summary card in **Scheduled** and chat digest`,
      },
    ],
  },
];
