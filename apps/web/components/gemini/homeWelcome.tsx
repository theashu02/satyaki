"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@repo/ui/skeleton";
import { useAppSelector } from "@/store/hooks";
import { selectIsImageMode } from "@/store/selectors";

const ChatHomeWelcome = dynamic(
  () => import("./chatHomeWelcome").then((mod) => mod.ChatHomeWelcome),
  {
    loading: () => (
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-4">
        <Skeleton className="h-28 w-full max-w-165 rounded-4xl" />
      </div>
    ),
  },
);

const ImageHomeWelcome = dynamic(
  () =>
    import("@/components/images/imageHomeWelcome").then(
      (mod) => mod.ImageHomeWelcome,
    ),
  {
    loading: () => (
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-4">
        <Skeleton className="aspect-3/4 w-72 rounded-4xl" />
      </div>
    ),
  },
);

interface HomeWelcomeProps {
  imageMode?: boolean;
}

export function HomeWelcome({ imageMode }: HomeWelcomeProps) {
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const isImageMode = imageMode ?? storeIsImageMode;

  return isImageMode ? <ImageHomeWelcome /> : <ChatHomeWelcome />;
}
