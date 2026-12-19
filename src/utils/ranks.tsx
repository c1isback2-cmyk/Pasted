import React from 'react';
import { UserRank } from '../types';

export function getRankColor(rank?: UserRank): string {
  switch (rank) {
    case 'Admin':
      return '#ff2222'; // Bright red
    case 'Manager':
      return '#a855f7'; // Purple
    case 'Mod':
      return '#22c55e'; // Green
    case 'Council':
      return '#93c5fd'; // Light blue
    case 'Rich':
      return '#eab308'; // Gold / Yellow
    case 'Elite':
      return '#f97316'; // Orange
    case 'VIP':
      return '#d946ef'; // Magenta
    case 'Criminal':
      return '#ef4444'; // Crimson
    default:
      return '#38bdf8'; // Default blue link
  }
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(color?: string): color is string {
  return typeof color === 'string' && HEX_COLOR_RE.test(color);
}

export function renderUserBadge(
  username: string,
  rank?: UserRank,
  customColor?: string
) {
  const safeCustom = isValidHexColor(customColor) ? customColor : undefined;

  if (!rank || rank === 'Member') {
    if (safeCustom) {
      return (
        <span className="font-semibold hover:underline cursor-pointer" style={{ color: safeCustom }}>
          {username}
        </span>
      );
    }
    return <span className="text-[#38bdf8] hover:underline cursor-pointer">{username}</span>;
  }

  const color = safeCustom || getRankColor(rank);

  return (
    <span className="font-semibold cursor-pointer hover:underline" style={{ color }}>
      <span>{username}</span>{' '}
      <span className="text-[11px] font-bold">[{rank}]</span>
    </span>
  );
}
