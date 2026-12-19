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

export function renderUserBadge(username: string, rank?: UserRank) {
  if (!rank || rank === 'Member') {
    return <span className="text-[#38bdf8] hover:underline cursor-pointer">{username}</span>;
  }

  const color = getRankColor(rank);

  return (
    <span className="font-semibold cursor-pointer hover:underline" style={{ color }}>
      <span>{username}</span>{' '}
      <span className="text-[11px] font-bold">[{rank}]</span>
    </span>
  );
}
