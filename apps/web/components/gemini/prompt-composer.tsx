"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowUp,
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Compass,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  Video,
  X,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import { GEMINI_MODELS, GEMINI_TOOLS } from "@/lib/gemini/constants";
import type {
  GeminiAttachment,
  GeminiGem,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";

interface PromptComposerProps {
  value: string;
  onChange: (value: string) => void;
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
  activeTool: GeminiToolId | null;
  onSelectTool: (tool: GeminiToolId | null) => void;
  activeGem: GeminiGem | null;
  onClearGem: () => void;
  attachments: GeminiAttachment[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  isStreaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
  menuPlacement?: "up" | "down";
  autoFocus?: boolean;
}

function renderToolIcon(toolId: GeminiToolId): ReactNode {
  switch (toolId) {
    case "create-images":
      return <ImageIcon className="size-4" />;
    case "deep-research":
      return <Compass className="size-4" />;
    case "canvas":
      return <Code2 className="size-4" />;
    case "guided-learning":
      return <BookOpen className="size-4" />;
    case "create-videos":
      return <Video className="size-4" />;
  }
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export function PromptComposer({
  value,
  onChange,
  selectedModel,
  onSelectModel,
  activeTool,
  onSelectTool,
  activeGem,
  onClearGem,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  isStreaming,
  onSubmit,
  onStop,
  menuPlacement = "up",
  autoFocus = false,
}: PromptComposerProps) {
  const [plusOpen, setPlusOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const plusRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useDismissable(plusRef, plusOpen, () => setPlusOpen(false));
  useDismissable(toolsRef, toolsOpen, () => setToolsOpen(false));
  useDismissable(modelRef, modelOpen, () => setModelOpen(false));

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 196)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const showTransientNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const activeToolMeta = activeTool
    ? GEMINI_TOOLS.find((tool) => tool.id === activeTool)
    : null;
  const activeModelMeta =
    GEMINI_MODELS.find((model) => model.id === selectedModel) ??
    GEMINI_MODELS[0];

  const canSend =
    (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = event.clipboardData?.files;
    if (files && files.length > 0) {
      onAddAttachments(files);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer?.files?.length) {
      onAddAttachments(event.dataTransfer.files);
    }
  };

  const handleToggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRec =
      win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;

    if (!SpeechRec) {
      showTransientNotice("Voice dictation is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    const baseText = value.trim() ? `${value.trim()} ` : "";

    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i]?.[0]?.transcript ?? "";
      }
      onChange(`${baseText}${transcript}`);
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const dropdownPositionClass =
    menuPlacement === "up" ? "bottom-12" : "top-12";

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full rounded-[28px] border bg-[var(--gemini-composer)] px-3.5 pb-2.5 pt-3 transition-[border-color,box-shadow] duration-150",
        "border-[var(--gemini-composer-border)]/85 shadow-[0_2px_10px_rgba(0,0,0,0.05)] focus-within:border-[var(--gemini-text-subtle)] dark:shadow-[0_2px_14px_rgba(0,0,0,0.35)]",
        isDragging &&
          "border-[var(--gemini-accent)] ring-2 ring-[var(--gemini-accent)]/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            onAddAttachments(event.target.files);
          }
          event.target.value = "";
        }}
      />

      {/* Active Gem, Active Tool, or Attachment chips */}
      {attachments.length > 0 || activeToolMeta || activeGem ? (
        <div className="mb-2 flex flex-wrap items-center gap-2 px-1.5">
          {activeGem ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gemini-surface)] px-3 py-1 text-xs font-medium text-[var(--gemini-text)]">
              <Sparkles
                className="size-3.5"
                style={{ color: activeGem.accentColor }}
              />
              <span>Gem: {activeGem.name}</span>
              <button
                type="button"
                onClick={onClearGem}
                aria-label="Clear active Gem"
                className="rounded-full p-0.5 text-[var(--gemini-text-subtle)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
              >
                <X className="size-3" />
              </button>
            </span>
          ) : null}

          {activeToolMeta ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gemini-surface-active)] px-3 py-1 text-xs font-medium text-[var(--gemini-surface-active-fg)]">
              {renderToolIcon(activeToolMeta.id)}
              <span>{activeToolMeta.label}</span>
              <button
                type="button"
                onClick={() => onSelectTool(null)}
                aria-label={`Remove ${activeToolMeta.label}`}
                className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="size-3" />
              </button>
            </span>
          ) : null}

          {attachments.map((file) => (
            <span
              key={file.id}
              className="inline-flex max-w-[200px] items-center gap-2 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)] px-2.5 py-1 text-xs text-[var(--gemini-text)]"
            >
              {file.previewUrl ? (
                <img
                  src={file.previewUrl}
                  alt={file.name}
                  className="size-5 rounded object-cover"
                />
              ) : (
                <Paperclip className="size-3.5 shrink-0 text-[var(--gemini-text-muted)]" />
              )}
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(file.id)}
                aria-label={`Remove ${file.name}`}
                className="shrink-0 rounded-full p-0.5 text-[var(--gemini-text-subtle)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {/* Textarea */}
      <div className="px-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            activeToolMeta?.placeholder ??
            (activeGem
              ? `Ask ${activeGem.name}...`
              : "Ask Gemini")
          }
          aria-label="Enter a prompt for Gemini"
          className="gemini-scrollbar max-h-[196px] min-h-[30px] w-full resize-none border-0 bg-transparent py-1 text-[15.5px] leading-6 text-[var(--gemini-text)] placeholder:text-[var(--gemini-text-subtle)] focus:outline-none"
        />
      </div>

      {/* Transient voice / menu notice */}
      {notice ? (
        <div className="mx-2 mb-1 rounded-xl bg-[var(--gemini-surface)] px-3 py-1.5 text-xs text-[var(--gemini-text-muted)]">
          {notice}
        </div>
      ) : null}

      {/* Bottom controls row */}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        {/* Left: + Add files & Tools */}
        <div className="flex items-center gap-1">
          <div ref={plusRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                setModelOpen(false);
                setPlusOpen((prev) => !prev);
              }}
              aria-label="Add files"
              aria-expanded={plusOpen}
              title="Add files"
              className="flex size-9 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              <Plus className="size-5" />
            </button>

            {plusOpen ? (
              <div
                role="menu"
                className={cn(
                  "absolute left-0 z-40 w-56 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl",
                  dropdownPositionClass,
                )}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPlusOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  <Upload className="size-4 text-[var(--gemini-text-muted)]" />
                  <span>Upload files</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPlusOpen(false);
                    showTransientNotice(
                      "Tip: Drop or paste images and code files directly into the prompt box.",
                    );
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  <HardDrive className="size-4 text-[var(--gemini-text-muted)]" />
                  <span>Add from Drive</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPlusOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  <ImageIcon className="size-4 text-[var(--gemini-text-muted)]" />
                  <span>Photos</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPlusOpen(false);
                    onSelectTool("canvas");
                    textareaRef.current?.focus();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  <FolderOpen className="size-4 text-[var(--gemini-text-muted)]" />
                  <span>Import code</span>
                </button>
              </div>
            ) : null}
          </div>

          <div ref={toolsRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setPlusOpen(false);
                setModelOpen(false);
                setToolsOpen((prev) => !prev);
              }}
              aria-expanded={toolsOpen}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full px-3 text-[13.5px] font-medium transition-colors",
                activeTool
                  ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                  : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
              )}
            >
              <SlidersHorizontal className="size-4" />
              <span>Tools</span>
            </button>

            {toolsOpen ? (
              <div
                role="menu"
                className={cn(
                  "absolute left-0 z-40 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl",
                  dropdownPositionClass,
                )}
              >
                {GEMINI_TOOLS.map((tool) => {
                  const selected = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectTool(selected ? null : tool.id);
                        setToolsOpen(false);
                        textareaRef.current?.focus();
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                        selected
                          ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                          : "text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-[var(--gemini-text-muted)]">
                          {renderToolIcon(tool.id)}
                        </span>
                        <span>
                          <span className="block text-[13.5px] font-medium">
                            {tool.label}
                          </span>
                          <span className="block text-[11.5px] text-[var(--gemini-text-subtle)]">
                            {tool.description}
                          </span>
                        </span>
                      </span>
                      {selected ? <Check className="size-4 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Right: Model mode picker + Mic + Submit/Stop */}
        <div className="flex items-center gap-1.5">
          <div ref={modelRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setPlusOpen(false);
                setToolsOpen(false);
                setModelOpen((prev) => !prev);
              }}
              aria-expanded={modelOpen}
              className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13.5px] font-medium text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              <span>{activeModelMeta?.label ?? "Fast"}</span>
              <ChevronDown className="size-4 opacity-75" />
            </button>

            {modelOpen ? (
              <div
                role="menu"
                className={cn(
                  "absolute right-0 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl",
                  dropdownPositionClass,
                )}
              >
                <div className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
                  Gemini 3
                </div>
                {GEMINI_MODELS.map((model) => {
                  const selected = selectedModel === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        onSelectModel(model.id);
                        setModelOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                        selected
                          ? "bg-[var(--gemini-surface-hover)]"
                          : "hover:bg-[var(--gemini-surface-hover)]",
                      )}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-medium text-[var(--gemini-text)]">
                            {model.label}
                          </span>
                          {model.badge ? (
                            <span className="rounded bg-[var(--gemini-surface-active)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gemini-surface-active-fg)]">
                              {model.badge}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11.5px] text-[var(--gemini-text-subtle)]">
                          {model.description}
                        </p>
                      </div>
                      {selected ? (
                        <Check className="size-4 shrink-0 text-[var(--gemini-accent)]" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={isListening ? "Stop voice input" : "Use microphone"}
            title={isListening ? "Listening..." : "Use microphone"}
            className={cn(
              "flex size-9 items-center justify-center rounded-full transition-colors",
              isListening
                ? "animate-pulse bg-[var(--gemini-surface-active)] text-[var(--gemini-accent)]"
                : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
            )}
          >
            <Mic className="size-[19px]" />
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating"
              className="flex size-9 items-center justify-center rounded-full bg-[var(--gemini-surface)] text-[var(--gemini-text)] transition-colors hover:bg-[var(--gemini-surface-hover)]"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : canSend ? (
            <button
              type="button"
              onClick={onSubmit}
              aria-label="Send prompt"
              title="Send"
              className="flex size-9 items-center justify-center rounded-full bg-[var(--gemini-accent)] text-[var(--gemini-accent-fg)] transition-opacity hover:opacity-90"
            >
              <ArrowUp className="size-[19px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                showTransientNotice(
                  "Type a prompt or attach a file to start chatting.",
                )
              }
              aria-label="Gemini Live"
              title="Start voice conversation"
              className="flex size-9 items-center justify-center rounded-full bg-[var(--gemini-surface)] text-[var(--gemini-text)] transition-colors hover:bg-[var(--gemini-surface-hover)]"
            >
              <AudioLines className="size-[18px]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
