"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { cn } from "@repo/ui/utils";
import { USER_AVATAR_STYLES } from "@/css/shared.styles";
import { useCurrentUserQuery } from "@/hooks/queries/useCurrentUserQuery";

interface UserAvatarProps {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  className?: string;
  fallbackClassName?: string;
}

export function UserAvatar({ name, email, image, className, fallbackClassName }: UserAvatarProps) {
  const { data: user } = useCurrentUserQuery();
  const resolvedName = name !== undefined ? name : user?.name;
  const resolvedEmail = email !== undefined ? email : user?.email;
  const resolvedImage = image !== undefined ? image : user?.image;
  const label = resolvedName?.trim() || resolvedEmail?.trim() || "User";
  const initial = (resolvedName?.trim()[0] ?? resolvedEmail?.trim()[0] ?? "?").toUpperCase();

  return (
    <Avatar className={cn(USER_AVATAR_STYLES.avatar, className)}>
      {resolvedImage ? (
        <AvatarImage src={resolvedImage} alt={label} referrerPolicy="no-referrer" />
      ) : null}
      <AvatarFallback className={cn(USER_AVATAR_STYLES.fallback, fallbackClassName)}>
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}
