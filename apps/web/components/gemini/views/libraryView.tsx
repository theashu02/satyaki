"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookMarked,
  Clock,
  Code2,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import {
  APP_ROUTES,
  getConversationPath,
  type LibrarySectionMode,
} from "@/common";
import {
  openArtifactFromLibraryThunk,
  selectConversationThunk,
  selectLibraryAssets,
  selectScheduledConversations,
  startNewChatThunk,
  type LibraryAssetItem,
} from "@/store";
import type { GeminiConversation } from "@/common/types";

const EMPTY_LIBRARY_ASSETS: LibraryAssetItem[] = [];
const EMPTY_SCHEDULED_CONVERSATIONS: GeminiConversation[] = [];
const selectEmptyLibraryAssets = () => EMPTY_LIBRARY_ASSETS;
const selectEmptyScheduledConversations = () => EMPTY_SCHEDULED_CONVERSATIONS;
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";
import { useChatStreamActions } from "../chat/chatStreamContext";

const VIEW_METADATA = {
  library: {
    title: "Library",
    subtitle: "Canvas documents, code prototypes, and generated visuals",
    Icon: LayoutGrid,
  },
  scheduled: {
    title: "Scheduled",
    subtitle: "Automated tasks and recurring workflow digests",
    Icon: Clock,
  },
  students: {
    title: "Students",
    subtitle: "Guided Learning sessions, study guides, and exam prep",
    Icon: GraduationCap,
  },
  notebooks: {
    title: "Notebooks",
    subtitle: "Structured research notebooks and multi-source notes",
    Icon: BookMarked,
  },
} as const;

const STUDENT_STARTERS = [
  "Create an interactive flashcard study guide for distributed systems",
  "Walk me through dynamic programming step by step",
  "Quiz me on TypeScript generics and conditional types",
] as const;

const NOTEBOOK_STARTERS = [
  "Start a notebook comparing React Server Components vs Islands",
  "Synthesize architecture notes for an SSE streaming gateway",
  "Organize research sources for edge caching strategies",
] as const;

export function LibraryView({ mode }: { mode: LibrarySectionMode }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { sendPrompt } = useChatStreamActions();
  const allItems = useAppSelector(
    mode === "library" ? selectLibraryAssets : selectEmptyLibraryAssets,
  );
  const scheduledConvs = useAppSelector(
    mode === "scheduled"
      ? selectScheduledConversations
      : selectEmptyScheduledConversations,
  );

  const { title, subtitle, Icon: HeaderIcon } = VIEW_METADATA[mode];

  return (
    <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-230 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-gemini-surface text-gemini-accent">
              <HeaderIcon className="size-5" />
            </span>
            <div>
              <h1 className="text-2xl font-normal text-gemini-text">{title}</h1>
              <p className="text-sm text-gemini-text-muted">{subtitle}</p>
            </div>
          </div>

          <Link
            href={APP_ROUTES.image}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              "h-9 gap-2 rounded-full px-4 text-xs font-medium",
            )}
          >
            <ImagePlus className="size-4" />
            <span>Create images</span>
          </Link>
        </div>

        {mode === "scheduled" ? (
          scheduledConvs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gemini-border p-10 text-center">
              <p className="text-sm text-gemini-text-muted">
                Switch to the <strong>Task</strong> toggle below the prompt bar
                to create a scheduled workflow.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {scheduledConvs.map((conv) => (
                <Link
                  key={conv.id}
                  href={getConversationPath(conv.id)}
                  onClick={() => dispatch(selectConversationThunk(conv.id))}
                  className="flex flex-col justify-between rounded-3xl border border-gemini-border bg-gemini-surface/70 p-5 text-left transition-colors hover:bg-gemini-surface-hover"
                >
                  <div>
                    <Badge className="bg-gemini-surface-active text-gemini-surface-active-fg">
                      <Clock className="size-3" />
                      Active Task
                    </Badge>
                    <h2 className="mt-3 text-base font-medium text-gemini-text">
                      {conv.title}
                    </h2>
                  </div>
                  <span className="mt-4 text-xs font-medium text-gemini-accent">
                    View task details →
                  </span>
                </Link>
              ))}
            </div>
          )
        ) : mode === "students" || mode === "notebooks" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(mode === "students" ? STUDENT_STARTERS : NOTEBOOK_STARTERS).map(
              (starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => {
                    dispatch(startNewChatThunk());
                    void sendPrompt(starter);
                  }}
                  className="flex flex-col justify-between rounded-3xl border border-gemini-border bg-gemini-surface/70 p-5 text-left transition-colors hover:bg-gemini-surface-hover"
                >
                  <p className="text-sm leading-relaxed text-gemini-text">
                    {starter}
                  </p>
                  <span className="mt-4 text-xs font-medium text-gemini-accent">
                    Launch session →
                  </span>
                </button>
              ),
            )}
          </div>
        ) : allItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-gemini-border p-10 text-center">
            <p className="text-sm text-gemini-text-muted">
              Create something using Canvas or Create images to see it collected
              here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allItems.map((item) =>
              item.artifact ? (
                <button
                  key={`${item.conversationId}:${item.artifact.id}`}
                  onClick={() => {
                    dispatch(
                      openArtifactFromLibraryThunk(
                        item.conversationId,
                        item.artifact!,
                      ),
                    );
                    router.push(getConversationPath(item.conversationId));
                  }}
                  className="flex flex-col justify-between rounded-3xl border border-gemini-border bg-gemini-surface/70 p-5 text-left transition-colors hover:bg-gemini-surface-hover"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent">
                        <Code2 className="size-4" />
                      </span>
                      <Badge
                        variant="secondary"
                        className="bg-gemini-surface-elevated uppercase text-gemini-text-subtle"
                      >
                        {item.artifact.language}
                      </Badge>
                    </div>
                    <h2 className="line-clamp-1 text-base font-medium text-gemini-text">
                      {item.artifact.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs text-gemini-text-muted">
                      From: {item.conversationTitle}
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-medium text-gemini-accent">
                    Open in Canvas →
                  </span>
                </button>
              ) : (
                <Link
                  key={`${item.conversationId}:${item.visualId ?? item.imageUrl}`}
                  href={getConversationPath(item.conversationId)}
                  onClick={() =>
                    dispatch(selectConversationThunk(item.conversationId))
                  }
                  className="overflow-hidden rounded-3xl border border-gemini-border bg-gemini-surface/70 text-left transition-colors hover:bg-gemini-surface-hover"
                >
                  {item.imageUrl ? (
                    <div className="relative h-36 w-full bg-gemini-surface-elevated">
                      <Image
                        src={item.imageUrl}
                        alt={item.visualTitle ?? "Generated image"}
                        fill
                        unoptimized={shouldBypassNextImageOptimization(
                          item.imageUrl,
                        )}
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="p-4">
                    <h2 className="line-clamp-1 text-sm font-medium text-gemini-text">
                      {item.visualTitle}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs text-gemini-text-muted">
                      {item.visualPrompt}
                    </p>
                  </div>
                </Link>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
