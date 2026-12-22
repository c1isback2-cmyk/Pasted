import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Search, X } from 'lucide-react';
import { renderUserBadge } from '../utils/ranks';
import { UserProfile, UserRank } from '../types';
import { UserAvatar } from './UserAvatar';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

type UserSearchScope = 'all' | 'username' | 'id' | 'rank';

const USER_SEARCH_SCOPES: { id: UserSearchScope; label: string; placeholder: string }[] = [
  { id: 'all', label: 'All', placeholder: 'Search by username, ID, or rank...' },
  { id: 'username', label: 'Username', placeholder: 'Search usernames...' },
  { id: 'id', label: 'ID', placeholder: 'Search by user ID...' },
  { id: 'rank', label: 'Rank', placeholder: 'Search by rank...' },
];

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
  currentUser?: { username: string; rank?: UserRank } | null;
  onSelectUser: (username: string) => void;
}

export const UsersView: React.FC<UsersViewProps> = ({
  users,
  currentUser,
  onSelectUser,
}) => {
  const isStaff =
    currentUser?.rank === 'Admin' ||
    currentUser?.rank === 'Manager' ||
    currentUser?.rank === 'Mod';
  const isCountHidden = (u: UserProfile) =>
    Boolean(
      u.isPrivate &&
        !isStaff &&
        currentUser?.username.toLowerCase() !== u.username.toLowerCase()
    );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<UserSearchScope>('all');

  const activeScopeMeta =
    USER_SEARCH_SCOPES.find((s) => s.id === searchScope) ?? USER_SEARCH_SCOPES[0];

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return users;
    return users.filter((u) => {
      switch (searchScope) {
        case 'username':
          return u.username.toLowerCase().includes(q);
        case 'id':
          return u.id.toString().includes(q);
        case 'rank':
          return u.rank.toLowerCase().includes(q);
        case 'all':
          return (
            u.username.toLowerCase().includes(q) ||
            u.id.toString().includes(q) ||
            u.rank.toLowerCase().includes(q)
          );
      }
    });
  }, [users, searchQuery, searchScope]);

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
        <h1 className="text-2xl font-bold text-white mb-4">Users</h1>

        <form
          onSubmit={(e) => e.preventDefault()}
          className="mx-auto w-full max-w-md"
        >
          <div className="flex items-center rounded-md border border-[#2a2a2a] bg-[#111111] transition-colors focus-within:border-[#4d4d4d]">
            <Search
              className="ml-3 h-4 w-4 shrink-0 text-[#666666]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeScopeMeta.placeholder}
              aria-label={activeScopeMeta.placeholder}
              className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] bg-transparent px-2.5 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded text-[#777777] hover:text-white transition-colors cursor-pointer mr-1"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <motion.button
              type="submit"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.1 }}
              className="min-h-[44px] sm:min-h-[40px] border-l border-[#2a2a2a] bg-[#1a1a1a] hover:bg-[#242424] active:bg-[#2c2c2c] rounded-r-[5px] px-4 text-sm sm:text-xs text-white cursor-pointer font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00aaff]"
            >
              Search
            </motion.button>
          </div>

          <div className="mt-2.5 flex justify-center">
            <div
              role="group"
              aria-label="Filter users by field"
              className="grid grid-cols-4 sm:inline-flex items-center rounded-md border border-[#222222] bg-[#0d0d0d] p-0.5 w-full sm:w-auto"
            >
              {USER_SEARCH_SCOPES.map((scope) => {
                const isActive = searchScope === scope.id;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSearchScope(scope.id)}
                    className={`relative min-h-[40px] sm:min-h-[28px] px-2 sm:px-2.5 rounded-[4px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00aaff] ${
                      isActive ? 'text-white' : 'text-[#777777] hover:text-[#cccccc]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="userSearchScope"
                        transition={{ duration: 0.16, ease: EASE_OUT }}
                        className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{scope.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        <p className="mt-3 text-[11px] text-[#777777] tabular-nums">
          Showing {filteredUsers.length} of {users.length} users
          {searchQuery.trim() && (
            <>
              <span aria-hidden="true"> · </span>
              <span>
                {searchScope === 'all'
                  ? 'matching all fields'
                  : `in ${searchScope}`}
              </span>
              <span aria-hidden="true"> · </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#00aaff] hover:underline cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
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
                      <span className="truncate">{renderUserBadge(user.username, user.rank, user.customColor)}</span>
                      {user.isPrivate && (
                        <span className="text-[11px] font-medium text-[#777777] shrink-0">
                          Private
                        </span>
                      )}
                      {user.isBanned && (
                        <span className="text-[11px] font-semibold text-[#ef4444] shrink-0">
                          Banned
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-[#888888] tabular-nums shrink-0">
                      ID {user.id}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#888888] tabular-nums">
                    <span>{isCountHidden(user) ? 'Private profile' : `${user.pastesCount} pastes`}</span>
                    {!isCountHidden(user) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{user.commentsCount} comments</span>
                      </>
                    )}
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
                          {renderUserBadge(user.username, user.rank, user.customColor)}
                          {user.isPrivate && (
                            <span className="text-[11px] font-medium text-[#777777]">
                              Private
                            </span>
                          )}
                          {user.isBanned && (
                            <span className="text-[11px] font-semibold text-[#ef4444]">
                              Banned
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right text-[#aaaaaa] tabular-nums">
                        {isCountHidden(user) ? '—' : user.pastesCount}
                      </td>
                      <td className="py-2 px-3 text-right text-[#aaaaaa] tabular-nums">
                        {isCountHidden(user) ? '—' : user.commentsCount}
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
