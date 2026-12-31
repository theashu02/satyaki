"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { cn } from "@repo/ui/utils";
import { USER_AVATAR_STYLES } from "@/css/shared.styles";

interface UserAvatarProps {
  name?: string | null;
  image?: string | null;
  className?: string;
  fallbackClassName?: string;
}

export function UserAvatar({ name, image, className, fallbackClassName }: UserAvatarProps) {
  const initial = (name?.trim()[0] ?? "A").toUpperCase();

  return (
    <Avatar className={cn(USER_AVATAR_STYLES.avatar, className)}>
      {image ? <AvatarImage src={image} alt={name ?? "User"} /> : null}
      <AvatarFallback className={cn(USER_AVATAR_STYLES.fallback, fallbackClassName)}>
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}
