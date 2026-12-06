"use client";

import {
  useCallback,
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
  AtSign,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Compass,
  HardDrive,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Plus,
  Sparkles,
  Square,
  Upload,
  Video,
  X,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import {
  CONNECTOR_MENTIONS,
  GEMINI_MODELS,
  GEMINI_TOOLS,
} from "@/lib/gemini/constants";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiGem,
  GeminiMentionOption,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";

interface PromptComposerProps {
  value: string;
  onChange: (value: string) => void;
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
  composerMode?: GeminiComposerMode;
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
  composerMode = "chat",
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMultiline, setIsMultiline] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [mentionsDismissed, setMentionsDismissed] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const mentionsRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useDismissable(menuRef, menuOpen, () => setMenuOpen(false));
  useDismissable(modelRef, modelOpen, () => setModelOpen(false));

  const mentionMatch = /(?:^|\s)@([a-zA-Z0-9 _-]{0,24})$/.exec(value);
  const mentionQuery = mentionMatch?.[1]?.toLowerCase() ?? null;
  const filteredMentions =
    mentionQuery !== null && !mentionsDismissed
      ? CONNECTOR_MENTIONS.filter(
          (item) =>
            item.label.toLowerCase().includes(mentionQuery) ||
            item.category.toLowerCase().includes(mentionQuery),
        )
      : [];

  useDismissable(mentionsRef, filteredMentions.length > 0, () =>
    setMentionsDismissed(true),
  );

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    const scrollH = el.scrollHeight;
    const clamped = Math.min(Math.max(scrollH, 28), 184);
    el.style.height = `${clamped}px`;
    const threshold = window.innerWidth <= 768 ? 50 : 38;
    const nextMulti = Boolean(value) && (/\n/.test(value) || scrollH > threshold);
    setIsMultiline(nextMulti);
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

  const hasChips =
    attachments.length > 0 || Boolean(activeToolMeta) || Boolean(activeGem);
  const useStackedLayout = isMultiline || hasChips;
  const canSend =
    (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const insertMention = (mention: GeminiMentionOption) => {
    const replaced = value.replace(
      /(?:^|\s)@[a-zA-Z0-9 _-]{0,24}$/,
      (full) => `${full.startsWith(" ") ? " " : ""}${mention.token} `,
    );
    onChange(replaced);
    if (mention.toolId) {
      onSelectTool(mention.toolId);
    }
    setMentionsDismissed(false);
    textareaRef.current?.focus();
  };

  const handleToggleMic = useCallback(() => {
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
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [isListening, onChange, value]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      if (filteredMentions.length > 0 && filteredMentions[0]) {
        event.preventDefault();
        insertMention(filteredMentions[0]);
        return;
      }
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

  const dropdownPositionClass =
    menuPlacement === "up" ? "bottom-12" : "top-12";

  const plusMenuButton = (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setModelOpen(false);
          setMenuOpen((prev) => !prev);
        }}
        aria-label="Upload and tools"
        aria-expanded={menuOpen}
        title="Upload and tools"
        className={cn(
          "flex size-10 items-center justify-center rounded-full transition-colors",
          activeTool || menuOpen
            ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
            : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
        )}
      >
        <Plus className="size-5" />
      </button>

      {menuOpen ? (
        <div
          role="menu"
          className={cn(
            "absolute left-0 z-40 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-2xl",
            dropdownPositionClass,
          )}
        >
          <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
            Add context
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              fileInputRef.current?.click();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <Upload className="size-4 text-[var(--gemini-text-muted)]" />
            <span>Upload files</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              showTransientNotice(
                "Tip: Type @ to reference Drive, Gmail, YouTube, or Canvas.",
              );
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <HardDrive className="size-4 text-[var(--gemini-text-muted)]" />
            <span>Add from Drive</span>
          </button>

          <div className="my-1.5 border-t border-[var(--gemini-border)]/70" />
          <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
            Tools
          </div>

          {GEMINI_TOOLS.map((tool) => {
            const selected = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectTool(selected ? null : tool.id);
                  setMenuOpen(false);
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
                    <span className="block text-[11px] text-[var(--gemini-text-subtle)]">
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
  );

  const trailingActions = (
    <div className="flex shrink-0 items-center gap-1">
      <div ref={modelRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            setModelOpen((prev) => !prev);
          }}
          aria-expanded={modelOpen}
          aria-label={`Open mode picker, currently ${activeModelMeta?.label ?? "Neon"}`}
          className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13.5px] font-medium text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
        >
          <span>{activeModelMeta?.label ?? "Neon"}</span>
          <ChevronDown className="size-4 opacity-80" />
        </button>

        {modelOpen ? (
          <div
            role="menu"
            className={cn(
              "absolute right-0 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-2xl",
              dropdownPositionClass,
            )}
          >
            <div className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
              Choose model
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
        aria-label="Dictate (^⇧D)"
        title={isListening ? "Listening..." : "Dictate (^⇧D)"}
        aria-pressed={isListening}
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
          title="Stop"
          className="flex size-9 items-center justify-center rounded-full bg-[var(--gemini-surface-hover)] text-[var(--gemini-text)] transition-colors hover:opacity-90"
        >
          <Square className="size-3.5 fill-current" />
        </button>
      ) : canSend ? (
        <button
          type="button"
          onClick={onSubmit}
          aria-label="Send message"
          title="Send"
          className="flex size-9 items-center justify-center rounded-full bg-[var(--gemini-accent)] text-[var(--gemini-accent-fg)] transition-opacity hover:opacity-90"
        >
          <ArrowUp className="size-[18px]" />
        </button>
      ) : null}
    </div>
  );

  const placeholderText =
    activeToolMeta?.placeholder ??
    (activeGem
      ? `Ask ${activeGem.name}...`
      : composerMode === "task"
        ? "Describe a task, trigger, or scheduled workflow..."
        : "Type @ for connectors, skills and more");

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full border bg-[var(--gemini-composer)] transition-[border-color,border-radius,box-shadow] duration-150",
        "border-[var(--gemini-composer-border)]/80 shadow-[0_2px_12px_rgba(0,0,0,0.06)] focus-within:border-[var(--gemini-text-subtle)]/70 dark:shadow-[0_4px_20px_rgba(0,0,0,0.45)]",
        useStackedLayout ? "rounded-[28px] px-3 pb-2.5 pt-3" : "rounded-[32px] px-2.5 py-2",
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

      {/* @mentions popover (<at-mentions-menu-v2>) */}
      {filteredMentions.length > 0 ? (
        <div
          ref={mentionsRef}
          role="listbox"
          aria-label="Connectors and skills"
          className={cn(
            "absolute left-4 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-2xl",
            menuPlacement === "up" ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
            Connectors & skills
          </div>
          {filteredMentions.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => insertMention(item)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--gemini-surface)] text-[var(--gemini-accent)]">
                <AtSign className="size-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13.5px] font-medium text-[var(--gemini-text)]">
                    {item.label}
                  </span>
                  <span className="text-[10.5px] text-[var(--gemini-text-subtle)]">
                    {item.category}
                  </span>
                </span>
                <span className="block truncate text-[11.5px] text-[var(--gemini-text-subtle)]">
                  {item.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Active Gem / Active Tool / Attachment chips */}
      {hasChips ? (
        <div className="mb-2 flex flex-wrap items-center gap-2 px-2">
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

      {useStackedLayout ? (
        <>
          <div className="px-2.5">
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              onChange={(event) => {
                setMentionsDismissed(false);
                onChange(event.target.value);
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={placeholderText}
              aria-label="Enter a prompt for Gemini"
              className="gemini-scrollbar max-h-[184px] min-h-[28px] w-full resize-none border-0 bg-transparent py-1 text-[15.5px] leading-6 text-[var(--gemini-text)] placeholder:text-[var(--gemini-text-subtle)] focus:outline-none"
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            {plusMenuButton}
            {trailingActions}
          </div>
        </>
      ) : (
        <div className="flex items-center gap-1.5">
          {plusMenuButton}
          <div className="min-w-0 flex-1 px-1">
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              onChange={(event) => {
                setMentionsDismissed(false);
                onChange(event.target.value);
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={placeholderText}
              aria-label="Enter a prompt for Gemini"
              className="gemini-scrollbar block max-h-[184px] min-h-[28px] w-full resize-none border-0 bg-transparent py-1 text-[15px] leading-6 text-[var(--gemini-text)] placeholder:text-[var(--gemini-text-subtle)] focus:outline-none sm:text-[15.5px]"
            />
          </div>
          {trailingActions}
        </div>
      )}

      {notice ? (
        <div className="mx-2 mt-1.5 rounded-xl bg-[var(--gemini-surface)] px-3 py-1.5 text-xs text-[var(--gemini-text-muted)]">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
