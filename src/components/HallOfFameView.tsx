import React from 'react';
import { motion } from 'motion/react';
import { renderUserBadge } from '../utils/ranks';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface HallOfFameViewProps {
  onSelectUser: (username: string) => void;
}

export const HallOfFameView: React.FC<HallOfFameViewProps> = ({ onSelectUser }) => {
  const records = [
    {
      user: 'jacked',
      rank: 'Admin' as const,
      reason: 'Founded and restored archive operations across 500k+ records.',
      date: 'Aug 2019',
    },
    {
      user: 'hell',
      rank: 'Mod' as const,
      reason: 'Cleaned over 10,000 spam submissions and handled audit logs.',
      date: 'Dec 2022',
    },
    {
      user: 'ca',
      rank: 'Elite' as const,
      reason: 'Longest standing active contributor and record keeper.',
      date: 'Feb 2024',
    },
    {
      user: 'twink',
      rank: 'Rich' as const,
      reason: 'High volume sponsor and community moderator.',
      date: 'Jan 2025',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10 sm:px-6 text-[#cccccc] text-xs font-sans">
      <h1 className="text-xl font-bold text-white mb-2 text-center">Hall of Autism</h1>
      <p className="text-center text-[#888888] mb-6 sm:mb-8">
        Recognizing legendary users, notable staff, and historical records.
      </p>

      {/* Mobile Stacked List */}
      <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#181818] bg-[#0c0c0c]">
        {records.map((r, i) => (
          <motion.button
            key={i}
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
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-medium">
                {renderUserBadge(r.user, r.rank)}
              </div>
              <span className="text-xs text-[#777777] whitespace-nowrap tabular-nums">
                {r.date}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#bbbbbb]">{r.reason}</p>
          </motion.button>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] text-[11px] font-medium">
            <tr>
              <th className="py-2.5 px-3">User</th>
              <th className="py-2.5 px-3">Achievement / Record</th>
              <th className="py-2.5 px-3 text-right">Inducted</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#181818]">
            {records.map((r, i) => (
              <motion.tr
                key={i}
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
                <td className="py-2.5 px-3 font-medium">
                  {renderUserBadge(r.user, r.rank)}
                </td>
                <td className="py-2.5 px-3 text-[#bbbbbb]">{r.reason}</td>
                <td className="py-2.5 px-3 text-right text-[#777777] whitespace-nowrap tabular-nums">
                  {r.date}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
