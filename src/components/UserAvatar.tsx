import React from 'react';
import { UserRank } from '../types';
import { getRankColor } from '../utils/ranks';

interface UserAvatarProps {
  username: string;
  rank?: UserRank;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  lg: 'h-16 w-16 text-2xl',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  username,
  rank,
  avatarUrl,
  size = 'sm',
  className = '',
}) => {
  const rankColor = getRankColor(rank);
  const safeSrc =
    avatarUrl && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(avatarUrl)
      ? avatarUrl
      : '';

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={`${username}'s avatar`}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded border object-cover bg-[#141414] select-none ${className}`}
        style={{ borderColor: `${rankColor}66` }}
      />
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} flex shrink-0 items-center justify-center rounded border bg-[#141414] font-mono font-bold uppercase select-none ${className}`}
      style={{
        borderColor: `${rankColor}66`,
        color: rankColor,
      }}
      aria-hidden="true"
    >
      {username.slice(0, 1) || '?'}
    </div>
  );
};
