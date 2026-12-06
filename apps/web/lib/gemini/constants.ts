import type {
  GeminiConnectedApp,
  GeminiConversation,
  GeminiGem,
  GeminiModelId,
  GeminiSuggestionChip,
  GeminiToolId,
} from "@/types/gemini";

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  description: string;
  badge?: string;
}

export const GEMINI_MODELS: readonly GeminiModelOption[] = [
  {
    id: "fast",
    label: "Fast",
    description: "Answers quickly",
  },
  {
    id: "thinking",
    label: "Thinking",
    description: "Solves complex problems",
  },
  {
    id: "pro",
    label: "Pro",
    description: "Thinks longer for advanced math & code",
    badge: "PRO",
  },
];

export interface GeminiToolOption {
  id: GeminiToolId;
  label: string;
  shortLabel: string;
  description: string;
  placeholder: string;
}

export const GEMINI_TOOLS: readonly GeminiToolOption[] = [
  {
    id: "deep-research",
    label: "Deep Research",
    shortLabel: "Deep Research",
    description: "Get in-depth answers",
    placeholder: "What would you like to research?",
  },
  {
    id: "create-images",
    label: "Create images",
    shortLabel: "Image",
    description: "Powered by Imagen",
    placeholder: "Describe the image you want to create...",
  },
  {
    id: "canvas",
    label: "Canvas",
    shortLabel: "Canvas",
    description: "Create docs and code",
    placeholder: "What should we draft or build in Canvas?",
  },
  {
    id: "guided-learning",
    label: "Guided Learning",
    shortLabel: "Guided Learning",
    description: "Learn step by step",
    placeholder: "What topic would you like to learn?",
  },
  {
    id: "create-videos",
    label: "Create videos",
    shortLabel: "Video",
    description: "Powered by Veo",
    placeholder: "Describe the scene or video concept...",
  },
];

export const HOME_SUGGESTION_CHIPS: readonly GeminiSuggestionChip[] = [
  {
    id: "create-image",
    label: "Create image",
    toolId: "create-images",
    icon: "image",
    accentClass: "text-amber-600 dark:text-amber-300",
    starters: [
      "A sunlit Kyoto ceramic studio with minimalist shelves, editorial photography",
      "Isometric 3D illustration of a cozy rooftop garden observatory at dusk",
      "Minimalist geometric poster of a mountain lake at sunrise in Bauhaus style",
    ],
  },
  {
    id: "write",
    label: "Write",
    icon: "pen",
    accentClass: "text-emerald-600 dark:text-emerald-300",
    starters: [
      "Draft a crisp product launch announcement for a collaborative AI workspace",
      "Rewrite my engineering weekly update to be concise and executive-ready",
      "Outline a compelling 5-minute lightning talk on resilient distributed systems",
    ],
  },
  {
    id: "build",
    label: "Build",
    toolId: "canvas",
    icon: "code",
    accentClass: "text-sky-600 dark:text-sky-300",
    starters: [
      "Build an interactive Pomodoro focus timer in HTML with clean Material styling",
      "Create a reusable TypeScript SSE stream parser with exponential backoff",
      "Design a responsive pricing comparison table component in React and Tailwind",
    ],
  },
  {
    id: "deep-research",
    label: "Deep Research",
    toolId: "deep-research",
    icon: "research",
    accentClass: "text-indigo-600 dark:text-indigo-300",
    starters: [
      "Compare Server-Sent Events, WebSockets, and WebTransport for AI token streaming",
      "Analyze edge caching vs regional read replicas for low-latency SaaS apps",
      "Evaluate modern React state management patterns for real-time collaborative UIs",
    ],
  },
  {
    id: "learn",
    label: "Help me learn",
    toolId: "guided-learning",
    icon: "learn",
    accentClass: "text-violet-600 dark:text-violet-300",
    starters: [
      "Teach me how CRDTs keep collaborative editors consistent without a central lock",
      "Walk me through database indexing B-trees vs LSM-trees step by step",
      "Help me understand transformer attention mechanisms with an intuitive analogy",
    ],
  },
  {
    id: "create-video",
    label: "Create video",
    toolId: "create-videos",
    icon: "video",
    accentClass: "text-rose-600 dark:text-rose-300",
    starters: [
      "Slow dolly shot through a misty redwood forest as golden morning light breaks through",
      "Macro time-lapse of vibrant watercolor ink swirling in clear water",
      "Aerial drone orbit around a futuristic glass observatory perched above coastal cliffs",
    ],
  },
];

export const DEFAULT_GEMS: readonly GeminiGem[] = [
  {
    id: "coding-partner",
    name: "Coding partner",
    description: "Helps level up your coding skills with clean patterns, debugging, and architecture.",
    instruction: "Focus on modular architecture, edge cases, type safety, and practical code examples.",
    accentColor: "#4285f4",
    icon: "code",
  },
  {
    id: "writing-editor",
    name: "Writing editor",
    description: "Refines clarity, tone, structure, and flow for essays, emails, and docs.",
    instruction: "Provide crisp editorial feedback, tighter phrasing, and clear structural suggestions.",
    accentColor: "#34a853",
    icon: "pen",
  },
  {
    id: "learning-coach",
    name: "Learning coach",
    description: "Breaks down complex topics into intuitive steps and checks understanding.",
    instruction: "Teach progressively with concrete analogies and thoughtful follow-up questions.",
    accentColor: "#9b72cb",
    icon: "graduation",
  },
  {
    id: "brainstormer",
    name: "Brainstormer",
    description: "Explores creative angles, product concepts, naming, and rapid ideation.",
    instruction: "Offer diverse, structured options spanning practical and ambitious directions.",
    accentColor: "#fbbc04",
    icon: "sparkles",
  },
  {
    id: "career-guide",
    name: "Career guide",
    description: "Assists with interview prep, resume framing, and technical leadership growth.",
    instruction: "Give actionable, honest advice grounded in concrete examples and impact framing.",
    accentColor: "#ea4335",
    icon: "compass",
  },
];

export const DEFAULT_CONNECTED_APPS: readonly GeminiConnectedApp[] = [
  {
    id: "workspace",
    name: "Google Workspace",
    description: "Summarize and draft across Docs, Gmail, and Drive.",
    enabled: true,
  },
  {
    id: "youtube",
    name: "YouTube",
    description: "Find videos, extract key moments, and answer questions.",
    enabled: true,
  },
  {
    id: "maps",
    name: "Google Maps",
    description: "Plan routes, discover places, and check travel times.",
    enabled: true,
  },
  {
    id: "flights",
    name: "Google Flights",
    description: "Explore routes, dates, and real-time flight options.",
    enabled: false,
  },
];

const NOW = 1796590000000;

export const INITIAL_DEMO_CONVERSATIONS: GeminiConversation[] = [
  {
    id: "conv-sse-architecture",
    title: "SSE vs WebSockets for AI streaming",
    updatedAt: NOW - 1000 * 60 * 35,
    pinned: true,
    isTemporary: false,
    gemId: null,
    messages: [
      {
        id: "msg-1",
        role: "user",
        content: "Compare Server-Sent Events vs WebSockets for low-latency LLM token streaming.",
        createdAt: NOW - 1000 * 60 * 36,
        modelId: "thinking",
      },
      {
        id: "msg-2",
        role: "assistant",
        modelId: "thinking",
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
    id: "conv-kyoto-itinerary",
    title: "3-day Kyoto architectural walk",
    updatedAt: NOW - 1000 * 60 * 60 * 28,
    pinned: false,
    isTemporary: false,
    gemId: null,
    messages: [
      {
        id: "msg-5",
        role: "user",
        content: "Plan a calm 3-day Kyoto itinerary focused on gardens and timber architecture.",
        createdAt: NOW - 1000 * 60 * 60 * 28 - 10000,
        modelId: "fast",
      },
      {
        id: "msg-6",
        role: "assistant",
        modelId: "fast",
        createdAt: NOW - 1000 * 60 * 60 * 28,
        content: `Here is a calm, walkable **3-day Kyoto itinerary** centered on joinery, moss gardens, and quiet teahouses:

1. **Day 1 — Higashiyama Timber & Moss**: Start early at *Nanzen-ji* aqueduct and *Tenju-an* sub-temple, stroll the Philosopher's Path to *Ginkaku-ji*, and finish with dusk tea near *Maruyama Park*.
2. **Day 2 — Arashiyama & Saga**: Visit *Tenryu-ji*'s Sogenchi Pond garden at opening, walk uphill to *Otagi Nenbutsu-ji*, and explore cedar machiya workshops.
3. **Day 3 — Northern Zen Gardens**: Pair *Daitoku-ji* sub-temples (*Daisen-in* and *Koto-in*) with *Katsura Imperial Villa* (reserve ahead for classic *sukiya-zukuri* architecture).`,
      },
    ],
  },
];
