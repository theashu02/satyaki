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
import { APP_ROUTES, getConversationPath, type LibrarySectionMode } from "@/common";
import type { GeminiConversation } from "@/common/types";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";
import { LIBRARY_VIEW_STYLES } from "@/css/views.styles";
import {
  openArtifactFromLibraryThunk,
  selectConversationThunk,
  selectLibraryAssets,
  selectScheduledConversations,
  startNewChatThunk,
  type LibraryAssetItem,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useChatStreamActions } from "../chat/chatStreamContext";

const EMPTY_LIBRARY_ASSETS: LibraryAssetItem[] = [];
const EMPTY_SCHEDULED_CONVERSATIONS: GeminiConversation[] = [];
const selectEmptyLibraryAssets = () => EMPTY_LIBRARY_ASSETS;
const selectEmptyScheduledConversations = () => EMPTY_SCHEDULED_CONVERSATIONS;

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
    <div className={LIBRARY_VIEW_STYLES.scroll}>
      <div className={LIBRARY_VIEW_STYLES.inner}>
        <div className={LIBRARY_VIEW_STYLES.header}>
          <div className={LIBRARY_VIEW_STYLES.headerLead}>
            <span className={LIBRARY_VIEW_STYLES.headerIconWrap}>
              <HeaderIcon className={LIBRARY_VIEW_STYLES.headerIcon} />
            </span>
            <div>
              <h1 className={LIBRARY_VIEW_STYLES.title}>{title}</h1>
              <p className={LIBRARY_VIEW_STYLES.subtitle}>{subtitle}</p>
            </div>
          </div>

          <Link
            href={APP_ROUTES.image}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              LIBRARY_VIEW_STYLES.createImgLink,
            )}
          >
            <ImagePlus className={LIBRARY_VIEW_STYLES.smallIcon} />
            <span>Create images</span>
          </Link>
        </div>

        {mode === "scheduled" ? (
          scheduledConvs.length === 0 ? (
            <div className={LIBRARY_VIEW_STYLES.emptyBox}>
              <p className={LIBRARY_VIEW_STYLES.emptyText}>
                Switch to the <strong>Task</strong> toggle below the prompt bar to create a
                scheduled workflow.
              </p>
            </div>
          ) : (
            <div className={LIBRARY_VIEW_STYLES.scheduledGrid}>
              {scheduledConvs.map((conv) => (
                <Link
                  key={conv.id}
                  href={getConversationPath(conv.id)}
                  prefetch={false}
                  onClick={() => dispatch(selectConversationThunk(conv.id))}
                  className={LIBRARY_VIEW_STYLES.card}
                >
                  <div>
                    <Badge className={LIBRARY_VIEW_STYLES.taskBadge}>
                      <Clock className={LIBRARY_VIEW_STYLES.tinyIcon} />
                      Active Task
                    </Badge>
                    <h2 className={LIBRARY_VIEW_STYLES.taskTitle}>{conv.title}</h2>
                  </div>
                  <span className={LIBRARY_VIEW_STYLES.cardCta}>View task details →</span>
                </Link>
              ))}
            </div>
          )
        ) : mode === "students" || mode === "notebooks" ? (
          <div className={LIBRARY_VIEW_STYLES.grid}>
            {(mode === "students" ? STUDENT_STARTERS : NOTEBOOK_STARTERS).map((starter) => (
              <button
                key={starter}
                onClick={() => {
                  dispatch(startNewChatThunk());
                  void sendPrompt(starter);
                }}
                className={LIBRARY_VIEW_STYLES.card}
              >
                <p className={LIBRARY_VIEW_STYLES.starterText}>{starter}</p>
                <span className={LIBRARY_VIEW_STYLES.cardCta}>Launch session →</span>
              </button>
            ))}
          </div>
        ) : allItems.length === 0 ? (
          <div className={LIBRARY_VIEW_STYLES.emptyBox}>
            <p className={LIBRARY_VIEW_STYLES.emptyText}>
              Create something using Canvas or Create images to see it collected here.
            </p>
          </div>
        ) : (
          <div className={LIBRARY_VIEW_STYLES.grid}>
            {allItems.map((item) =>
              item.artifact ? (
                <button
                  key={`${item.conversationId}:${item.artifact.id}`}
                  onClick={() => {
                    dispatch(openArtifactFromLibraryThunk(item.conversationId, item.artifact!));
                    router.push(getConversationPath(item.conversationId));
                  }}
                  className={LIBRARY_VIEW_STYLES.card}
                >
                  <div>
                    <div className={LIBRARY_VIEW_STYLES.artifactTop}>
                      <span className={LIBRARY_VIEW_STYLES.artifactIconWrap}>
                        <Code2 className={LIBRARY_VIEW_STYLES.smallIcon} />
                      </span>
                      <Badge variant="secondary" className={LIBRARY_VIEW_STYLES.langBadge}>
                        {item.artifact.language}
                      </Badge>
                    </div>
                    <h2 className={LIBRARY_VIEW_STYLES.artifactTitle}>{item.artifact.title}</h2>
                    <p className={LIBRARY_VIEW_STYLES.artifactSource}>
                      From: {item.conversationTitle}
                    </p>
                  </div>
                  <span className={LIBRARY_VIEW_STYLES.cardCta}>Open in Canvas →</span>
                </button>
              ) : (
                <Link
                  key={`${item.conversationId}:${item.visualId ?? item.imageUrl}`}
                  href={getConversationPath(item.conversationId)}
                  prefetch={false}
                  onClick={() => dispatch(selectConversationThunk(item.conversationId))}
                  className={LIBRARY_VIEW_STYLES.visualCard}
                >
                  {item.imageUrl ? (
                    <div className={LIBRARY_VIEW_STYLES.visualImageWrap}>
                      <Image
                        src={item.imageUrl}
                        alt={item.visualTitle ?? "Generated image"}
                        fill
                        unoptimized={shouldBypassNextImageOptimization(item.imageUrl)}
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className={LIBRARY_VIEW_STYLES.visualImage}
                      />
                    </div>
                  ) : null}
                  <div className={LIBRARY_VIEW_STYLES.visualBody}>
                    <h2 className={LIBRARY_VIEW_STYLES.visualTitle}>{item.visualTitle}</h2>
                    <p className={LIBRARY_VIEW_STYLES.visualPrompt}>{item.visualPrompt}</p>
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
