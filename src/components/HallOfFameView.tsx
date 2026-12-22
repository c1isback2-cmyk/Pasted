import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { PasteItem, UserProfile } from '../types';
import { renderUserBadge } from '../utils/ranks';
import { UserAvatar } from './UserAvatar';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface HallOfFameViewProps {
  users: UserProfile[];
  pastes: PasteItem[];
  onSelectUser: (username: string) => void;
}

export const HallOfFameView: React.FC<HallOfFameViewProps> = ({
  users,
  pastes,
  onSelectUser,
}) => {
  const records = useMemo(() => {
    const viewsByUser = new Map<string, number>();
    const upvotesByUser = new Map<string, number>();
    pastes.forEach((p) => {
      if (!p.author || p.author === 'Anonymous') return;
      if ((p.visibility || 'public') !== 'public') return;
      const key = p.author.toLowerCase();
      viewsByUser.set(key, (viewsByUser.get(key) || 0) + p.views);
      upvotesByUser.set(key, (upvotesByUser.get(key) || 0) + (p.upvotesCount || 0));
    });

    return users
      .filter((u) => !u.isPrivate && !u.isBanned)
      .map((u) => {
        const key = u.username.toLowerCase();
        const totalViews = viewsByUser.get(key) || 0;
        const totalUpvotes = upvotesByUser.get(key) || 0;
        return {
          user: u.username,
          rank: u.rank,
          customColor: u.customColor,
          avatarUrl: u.avatarUrl,
          date: u.joinedDate,
          totalViews,
          totalUpvotes,
          pastesCount: u.pastesCount,
          commentsCount: u.commentsCount,
          score: totalViews + u.pastesCount * 20 + u.commentsCount * 10 + totalUpvotes * 15,
          reason: `${u.pastesCount} ${u.pastesCount === 1 ? 'paste' : 'pastes'} · ${totalUpvotes} ${totalUpvotes === 1 ? 'upvote' : 'upvotes'} · ${u.commentsCount} ${u.commentsCount === 1 ? 'comment' : 'comments'} · ${totalViews.toLocaleString()} views`,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  }, [users, pastes]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10 sm:px-6 text-[#cccccc] text-xs font-sans">
      <h1 className="text-xl font-bold text-white mb-2 text-center">Hall of Autism</h1>
      <p className="text-center text-[#888888] mb-6 sm:mb-8">
        Top active members ranked by published pastes, upvotes, comments, and views.
      </p>

      {records.length === 0 ? (
        <div className="border border-[#222222] bg-[#0c0c0c] px-4 py-10 text-center text-xs text-[#777777]">
          No members ranked yet. Register and post pastes to appear here.
        </div>
      ) : (
        <>
          {/* Mobile Stacked List */}
          <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#181818] bg-[#0c0c0c]">
            {records.map((r, i) => (
              <motion.button
                key={r.user}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                whileTap={{ scale: 0.99 }}
                transition={{
                  duration: 0.18,
                  delay: Math.min(i * 0.035, 0.18),
                  ease: EASE_OUT,
                }}
                onClick={() => onSelectUser(r.user)}
                className="w-full text-left px-3.5 py-3 min-h-[60px] hover:bg-[#151515] active:bg-[#1e1e1e] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium min-w-0 flex-1">
                    <span className="font-mono text-xs text-[#666666] shrink-0">#{i + 1}</span>
                    <UserAvatar
                      username={r.user}
                      rank={r.rank}
                      avatarUrl={r.avatarUrl}
                      size="xs"
                    />
                    <span className="truncate">{renderUserBadge(r.user, r.rank, r.customColor)}</span>
                  </div>
                  <span className="text-xs text-[#777777] whitespace-nowrap tabular-nums shrink-0">
                    {r.date}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#bbbbbb] tabular-nums break-words">
                  {r.reason}
                </p>
              </motion.button>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] text-[11px] font-medium">
                <tr>
                  <th className="py-2.5 px-3 w-14">#</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Activity</th>
                  <th className="py-2.5 px-3 text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#181818]">
                {records.map((r, i) => (
                  <motion.tr
                    key={r.user}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.18,
                      delay: Math.min(i * 0.035, 0.18),
                      ease: EASE_OUT,
                    }}
                    onClick={() => onSelectUser(r.user)}
                    className="cursor-pointer hover:bg-[#151515] transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono text-[#666666] tabular-nums">
                      {i + 1}
                    </td>
                    <td className="py-2.5 px-3 font-medium">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          username={r.user}
                          rank={r.rank}
                          avatarUrl={r.avatarUrl}
                          size="xs"
                        />
                        {renderUserBadge(r.user, r.rank, r.customColor)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#bbbbbb] tabular-nums">{r.reason}</td>
                    <td className="py-2.5 px-3 text-right text-[#777777] whitespace-nowrap tabular-nums">
                      {r.date}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
