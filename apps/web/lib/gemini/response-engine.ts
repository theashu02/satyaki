import type {
  GeminiAttachment,
  GeminiCanvasArtifact,
  GeminiComposerMode,
  GeminiGem,
  GeminiGeneratedVisual,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";

export interface GeneratedResponsePayload {
  content: string;
  thinkingSummary?: string;
  thinkingDurationSec?: number;
  canvasArtifact?: GeminiCanvasArtifact;
  generatedVisual?: GeminiGeneratedVisual;
}

export type ResponseRewriteStyle =
  | "shorter"
  | "longer"
  | "simpler"
  | "professional";

function pickPalette(prompt: string): [string, string, string] {
  const lower = prompt.toLowerCase();
  if (lower.includes("forest") || lower.includes("garden") || lower.includes("lake")) {
    return [
      "var(--gemini-brand-green)",
      "var(--gemini-brand-cyan)",
      "var(--gemini-brand-blue)",
    ];
  }
  if (lower.includes("sunset") || lower.includes("sunrise") || lower.includes("amber")) {
    return [
      "var(--gemini-brand-red)",
      "var(--gemini-brand-yellow)",
      "var(--gemini-brand-rose)",
    ];
  }
  if (lower.includes("ceramic") || lower.includes("kyoto") || lower.includes("minimal")) {
    return [
      "var(--gemini-brand-rose)",
      "var(--gemini-brand-yellow)",
      "var(--gemini-brand-purple)",
    ];
  }
  return [
    "var(--gemini-brand-blue)",
    "var(--gemini-brand-purple)",
    "var(--gemini-brand-rose)",
  ];
}

function buildHtmlPreviewSnippet(prompt: string): GeminiCanvasArtifact {
  const cleanTitle =
    prompt.length > 44 ? `${prompt.slice(0, 41).trim()}...` : prompt;

  return {
    id: `canvas-${Date.now()}`,
    title: cleanTitle || "Interactive Canvas Prototype",
    language: "html",
    kind: "html",
    updatedAt: Date.now(),
    content: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  :root {
    color-scheme: light;
    font-family: system-ui, -apple-system, sans-serif;
  }
  body {
    margin: 0;
    min-height: 100vh;
    background: #f0f4f9;
    color: #1f1f1f;
    display: grid;
    place-items: center;
    padding: 24px;
  }
  .panel {
    width: min(560px, 100%);
    background: #ffffff;
    border-radius: 28px;
    padding: 28px;
    box-shadow: 0 6px 30px rgba(15, 23, 42, 0.08);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    background: #d3e3fd;
    color: #041e49;
    font-size: 12px;
    font-weight: 600;
  }
  h1 {
    margin: 16px 0 8px;
    font-size: 24px;
    line-height: 1.25;
  }
  p {
    margin: 0 0 20px;
    color: #444746;
    line-height: 1.6;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
  }
  .metric {
    background: #f8fafd;
    border: 1px solid #dde3ea;
    border-radius: 18px;
    padding: 14px 16px;
  }
  .metric span {
    display: block;
    font-size: 12px;
    color: #5f6368;
  }
  .metric strong {
    display: block;
    margin-top: 6px;
    font-size: 20px;
  }
</style>
</head>
<body>
  <section class="panel">
    <span class="badge">Canvas Preview</span>
    <h1>${cleanTitle.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</h1>
    <p>Live interactive Canvas layout generated from your prompt. Switch between Code and Preview to edit directly.</p>
    <div class="grid">
      <div class="metric"><span>Layout</span><strong>Responsive</strong></div>
      <div class="metric"><span>Tokens</span><strong>Material 3</strong></div>
      <div class="metric"><span>Status</span><strong>Ready</strong></div>
    </div>
  </section>
</body>
</html>`,
  };
}

function buildTypeScriptSnippet(prompt: string): GeminiCanvasArtifact {
  return {
    id: `canvas-${Date.now()}`,
    title: "Modular Implementation",
    language: "typescript",
    kind: "code",
    updatedAt: Date.now(),
    content: `// Generated in Gemini Canvas for: ${prompt.slice(0, 64)}

export interface StreamOptions {
  signal?: AbortSignal;
  onToken: (chunk: string) => void;
}

export async function consumeEventStream(
  url: string,
  payload: Record<string, unknown>,
  options: StreamOptions,
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(\`Stream failed with status \${response.status}\`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    options.onToken(decoder.decode(value, { stream: true }));
  }
}
`,
  };
}

export function buildGeminiResponse(params: {
  prompt: string;
  modelId: GeminiModelId;
  composerMode?: GeminiComposerMode;
  toolId: GeminiToolId | null;
  attachments?: GeminiAttachment[];
  gem?: GeminiGem | null;
  customInstructions?: string;
}): GeneratedResponsePayload {
  const {
    prompt,
    modelId,
    composerMode = "chat",
    toolId,
    attachments = [],
    gem,
    customInstructions,
  } = params;
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  const attachmentNote =
    attachments.length > 0
      ? `\n\n> **Attached context (${attachments.length}):** ${attachments.map((file) => `\`${file.name}\``).join(", ")}`
      : "";

  const gemNote = gem ? `Using your **${gem.name}** Gem` : null;
  const thinkingEnabled =
    modelId === "thinking" || modelId === "pro" || modelId === "neon";

  const thinkingSummary = thinkingEnabled
    ? [
        `Parsed intent for "${trimmed.slice(0, 72)}${trimmed.length > 72 ? "..." : ""}".`,
        composerMode === "task"
          ? "Configured Task workflow plan and execution cadence."
          : null,
        toolId ? `Activated tool pipeline: ${toolId}.` : "Selected direct synthesis path.",
        gem ? `Applied Gem persona: ${gem.name}.` : null,
        customInstructions?.trim()
          ? "Incorporated saved user preferences."
          : null,
        modelId === "pro"
          ? "Cross-checked edge cases, modularity, and clarity before composing output."
          : "Organized structured steps and concise takeaways.",
      ]
        .filter(Boolean)
        .join(" ")
    : undefined;

  const thinkingDurationSec =
    modelId === "pro" ? 4 : modelId === "thinking" ? 3 : modelId === "neon" ? 2 : undefined;

  if (composerMode === "task" && !toolId) {
    return {
      thinkingSummary,
      thinkingDurationSec,
      content: `### Task Plan: ${trimmed}

1. **Trigger & Schedule**: Ready to run on demand or as a recurring check in **Scheduled**.
2. **Inputs & Connectors**: Inspects any mentioned \`@\` connectors or attached workspace context.
3. **Output Format**: Delivers a concise action summary with highlighted blockers and next steps.

> You can refine the cadence, output template, or notification rules by replying below.${attachmentNote}`,
    };
  }

  if (toolId === "create-images") {
    return {
      thinkingSummary,
      thinkingDurationSec,
      generatedVisual: {
        title: trimmed.slice(0, 60) || "Generated Image Concept",
        prompt: trimmed,
        palette: pickPalette(trimmed),
        aspectRatio: "16:9",
      },
      content: `Here is a generated visual concept for **"${trimmed}"**. You can adjust lighting, framing, or style directly in a follow-up prompt.${attachmentNote}`,
    };
  }

  if (toolId === "create-videos") {
    return {
      thinkingSummary,
      thinkingDurationSec,
      generatedVisual: {
        title: `Storyboard: ${trimmed.slice(0, 48)}`,
        prompt: trimmed,
        palette: pickPalette(trimmed),
        aspectRatio: "16:9",
      },
      content: `Here is a shot-by-shot **Veo video treatment** for your prompt:

### Scene Breakdown
1. **0:00 – 0:03 | Establishing Motion**: Smooth camera push-in establishing depth, ambient atmosphere, and focal texture.
2. **0:03 – 0:06 | Hero Reveal**: Natural key light shifts across the primary subject with crisp 24fps motion blur.
3. **0:06 – 0:08 | Closing Beat**: Gentle rack focus and subtle atmospheric settle for a clean loopable ending.${attachmentNote}`,
    };
  }

  if (toolId === "deep-research") {
    return {
      thinkingSummary:
        thinkingSummary ??
        "Planned multi-angle research outline, compared trade-offs, and synthesized structured findings.",
      thinkingDurationSec: thinkingDurationSec ?? 5,
      content: `## Deep Research Report: ${trimmed}

### Executive Summary
${gemNote ? `${gemNote}, here` : "Here"} is a structured synthesis comparing architectural options, operational trade-offs, and practical recommendations.

### Key Findings Matrix

| Criterion | Baseline Approach | Modern Architecture | Recommended Fit |
| --- | --- | --- | --- |
| Latency & UX | Request/response blocking | Incremental token streaming | **Streaming** for interactive UIs |
| Maintainability | Monolithic view logic | Modular feature slices | **Modular** for team velocity |
| Scalability | Single-node state | Stateless edge + cache | **Hybrid** based on workload |

### Strategic Recommendations
- **Start with clear boundaries**: Separate state orchestration, rendering primitives, and transport contracts cleanly.
- **Optimize perceived speed**: Stream early structural output and avoid layout shifts between states.
- **Validate under real load**: Measure time-to-first-token, cancellation latency, and mobile viewport ergonomics.${attachmentNote}`,
    };
  }

  if (
    toolId === "canvas" ||
    lower.includes("build ") ||
    lower.includes("html") ||
    lower.includes("component") ||
    lower.includes("timer")
  ) {
    const prefersCode =
      lower.includes("typescript") ||
      lower.includes("sse") ||
      lower.includes("parser") ||
      lower.includes("function");
    const artifact = prefersCode
      ? buildTypeScriptSnippet(trimmed)
      : buildHtmlPreviewSnippet(trimmed);

    return {
      thinkingSummary,
      thinkingDurationSec,
      canvasArtifact: artifact,
      content: `I drafted **${artifact.title}** in **Canvas** so you can inspect the source code, edit it inline, or preview it side-by-side.

- Modular structure ready to extend or copy
- Responsive sizing for desktop and mobile viewports
- Clean separation between state and presentation

Click **Open in Canvas** below to view or edit.${attachmentNote}`,
    };
  }

  if (toolId === "guided-learning") {
    return {
      thinkingSummary,
      thinkingDurationSec,
      content: `Let's explore **${trimmed}** step by step so the mental model clicks naturally.

### Step 1: The Core Intuition
Every system like this balances two competing forces: **simplicity of state** versus **responsiveness at scale**. Before looking at implementation details, think about what happens when multiple updates arrive out of order.

### Step 2: Key Building Blocks
1. **Source of truth**: Where canonical state lives and how edits are ordered.
2. **Propagation**: How updates travel from producer to every subscriber.
3. **Convergence**: Why different clients arrive at the exact same final state.

### Quick Check-In
In your own words, would you rather optimize this for **lowest latency** or **strictest consistency** first? Once you pick, we'll walk through Step 3 together.${attachmentNote}`,
    };
  }

  if (
    lower.includes("code") ||
    lower.includes("react") ||
    lower.includes("typescript") ||
    lower.includes("next") ||
    lower.includes("api")
  ) {
    return {
      thinkingSummary,
      thinkingDurationSec,
      content: `${gemNote ? `*(${gemNote})*\n\n` : ""}Here is a clean, modular approach for **${trimmed}**:

### 1. Structure by Responsibility
- **Types & Contracts**: Keep shared interfaces isolated so UI and transport stay decoupled.
- **State Hook**: Encapsulate stream lifecycles, optimistic updates, and cancellation inside a single custom hook.
- **Presentational Components**: Keep header, sidebar, composer, and message cards purely declarative.

\`\`\`tsx
export function useAbortableAction() {
  const controllerRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  return { controllerRef, cancel };
}
\`\`\`

### 2. Next Steps
Let me know if you want me to open a full working prototype in **Canvas** or expand any section.${attachmentNote}`,
    };
  }

  return {
    thinkingSummary,
    thinkingDurationSec,
    content: `${gemNote ? `*(${gemNote})*\n\n` : ""}Here is a clear breakdown for **${trimmed}**:

- **Core takeaway**: Start with the clearest structure that answers the goal directly, then refine edge cases iteratively.
- **Practical pattern**: Break the problem into small, testable pieces with clear inputs and outputs.
- **What you can try next**: Ask me to rewrite this **shorter**, expand it into a **Canvas document**, or switch to **Deep Research** for a comparative analysis.${attachmentNote}`,
  };
}

export function rewriteResponseContent(
  original: string,
  style: ResponseRewriteStyle,
): string {
  const clean = original.trim();
  switch (style) {
    case "shorter": {
      const firstBlock = clean.split("\n\n").slice(0, 2).join("\n\n");
      return `${firstBlock}\n\n*(Condensed for quick reading.)*`;
    }
    case "longer":
      return `${clean}\n\n### Additional Context & Practical Checklist\n- Verify edge cases across desktop and narrow mobile viewports.\n- Keep interactions reversible with clear visual feedback.\n- Measure latency and refine typography hierarchy for effortless scanning.`;
    case "simpler":
      return `In plain terms:\n\n${clean
        .replace(/###\s+/g, "**")
        .replace(/\n\n/g, "**\n\n")}\n\n*(Simplified into direct everyday language.)*`;
    case "professional":
      return `**Executive Summary**\n\n${clean}\n\n---\n*Prepared with structured clarity for stakeholder review.*`;
  }
}

export function deriveConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New chat";
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 39).trim()}...`;
}
