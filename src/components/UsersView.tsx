import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { renderUserBadge } from '../utils/ranks';
import { UserProfile, UserRank } from '../types';
import { UserAvatar } from './UserAvatar';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const RANK_ORDER: UserRank[] = [
  'Admin',
  'Manager',
  'Mod',
  'Council',
  'Elite',
  'Rich',
  'Criminal',
  'VIP',
  'Member',
];

interface UsersViewProps {
  users: UserProfile[];
  onSelectUser: (username: string) => void;
}

export const UsersView: React.FC<UsersViewProps> = ({ users, onSelectUser }) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.id.toString().includes(q) ||
        u.rank.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const groupedSections = useMemo(() => {
    return RANK_ORDER.map((rank) => ({
      title: rank === 'Member' ? 'Members' : rank,
      rank,
      users: filteredUsers.filter((u) => u.rank === rank),
    })).filter((s) => s.users.length > 0);
  }, [filteredUsers]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-8 sm:px-6 text-[#cccccc]">
      {/* Header */}
      <div className="text-center mb-6 sm:mb-8">
        <h1 className="text-2xl font-bold text-white mb-2">Users</h1>
        <p className="text-xs text-[#888888] mb-2 font-medium">Search for a user</p>

        <form
          onSubmit={(e) => e.preventDefault()}
          className="mx-auto flex w-full max-w-sm items-center gap-2"
        >
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by username, ID, or rank..."
            className="flex-1 min-w-0 min-h-[44px] sm:min-h-[36px] rounded border border-[#333333] bg-[#141414] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
          />
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.1 }}
            className="min-h-[44px] sm:min-h-[36px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] active:bg-[#333333] px-4 text-sm sm:text-xs text-white cursor-pointer font-medium whitespace-nowrap shrink-0"
          >
            Search
          </motion.button>
        </form>

        <p className="mt-3 text-[11px] text-[#777777] tabular-nums">
          showing {filteredUsers.length} (of {users.length} total) users
        </p>
      </div>

      {/* Sections by Rank */}
      <div className="space-y-6">
        {groupedSections.map(({ title, rank, users: sectionUsers }) => (
          <div key={rank}>
            <h2 className="text-sm font-semibold text-[#eeeeee] mb-2">{title}</h2>

            {/* Mobile Card Rows */}
            <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#181818] bg-[#0c0c0c]">
              {sectionUsers.map((user, index) => (
                <motion.button
                  key={user.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{
                    duration: 0.18,
                    delay: Math.min(index * 0.025, 0.18),
                    ease: EASE_OUT,
                  }}
                  onClick={() => onSelectUser(user.username)}
                  className="w-full text-left px-3.5 py-3 min-h-[60px] hover:bg-[#151515] active:bg-[#1e1e1e] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-sm font-medium min-w-0 truncate">
                      <UserAvatar
                        username={user.username}
                        rank={user.rank}
                        avatarUrl={user.avatarUrl}
                        size="sm"
                      />
                      <span className="truncate">{renderUserBadge(user.username, user.rank)}</span>
                    </div>
                    <span className="font-mono text-xs text-[#888888] tabular-nums shrink-0">
                      ID {user.id}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#888888] tabular-nums">
                    <span>{user.pastesCount} pastes</span>
                    <span aria-hidden="true">·</span>
                    <span>{user.commentsCount} comments</span>
                    <span aria-hidden="true">·</span>
                    <span>Joined {user.joinedDate}</span>
                  </div>
                </motion.button>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] text-[11px] font-medium">
                  <tr>
                    <th className="py-2 px-3 w-28">ID</th>
                    <th className="py-2 px-3">User</th>
                    <th className="py-2 px-3 text-right w-24">Pastes</th>
                    <th className="py-2 px-3 text-right w-28">Comments</th>
                    <th className="py-2 px-3 text-right w-36">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181818]">
                  {sectionUsers.map((user, index) => (
                    <motion.tr
                      key={user.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.18,
                        delay: Math.min(index * 0.025, 0.18),
                        ease: EASE_OUT,
                      }}
                      onClick={() => onSelectUser(user.username)}
                      className="cursor-pointer hover:bg-[#151515] transition-colors"
                    >
                      <td className="py-2 px-3 text-[#aaaaaa] font-mono tabular-nums">
                        {user.id}
                      </td>
                      <td className="py-2 px-3 font-medium">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            username={user.username}
                            rank={user.rank}
                            avatarUrl={user.avatarUrl}
                            size="xs"
                          />
                          {renderUserBadge(user.username, user.rank)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right text-[#aaaaaa] tabular-nums">
                        {user.pastesCount}
                      </td>
                      <td className="py-2 px-3 text-right text-[#aaaaaa] tabular-nums">
                        {user.commentsCount}
                      </td>
                      <td className="py-2 px-3 text-right text-[#888888] whitespace-nowrap tabular-nums">
                        {user.joinedDate}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {filteredUsers.length === 0 && (
          <div className="border border-[#222222] bg-[#0c0c0c] px-4 py-10 text-center text-xs text-[#777777]">
            {searchQuery
              ? 'No users match your search.'
              : 'No registered users yet. Register an account to appear here.'}
          </div>
        )}
      </div>
    </div>
  );
};
