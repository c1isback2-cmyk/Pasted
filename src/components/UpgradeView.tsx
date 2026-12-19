import React from 'react';
import { motion } from 'motion/react';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface TierData {
  name: string;
  price: string;
  originalPrice: string;
  gradient: string;
  btnColor: string;
  previewColor: string;
  secColor: string;
  gif: boolean;
  higherLimits: boolean;
  unlist: boolean;
  privatePastes: boolean;
  passwordProtect: boolean;
  editPastes: boolean;
  mentionUsers: boolean;
  changeUsernameColor: boolean;
  transferPastes: boolean;
  htmlInPastes: boolean;
  htmlInBio: boolean;
  privateProfile: boolean;
  pinPastes: string;
  bumpPastes: string;
  usernameChanges: string;
}

const TIERS: TierData[] = [
  {
    name: 'VIP',
    price: '$50',
    originalPrice: '$100',
    gradient: 'from-[#9B318E] to-[#2D0A21]',
    btnColor: 'bg-[#9B318E] hover:bg-[#86198f]',
    previewColor: '#9B318E',
    secColor: '#2D0A21',
    gif: true,
    higherLimits: true,
    unlist: false,
    privatePastes: false,
    passwordProtect: false,
    editPastes: false,
    mentionUsers: false,
    changeUsernameColor: false,
    transferPastes: false,
    htmlInPastes: false,
    htmlInBio: false,
    privateProfile: false,
    pinPastes: 'NO',
    bumpPastes: 'NO',
    usernameChanges: '1',
  },
  {
    name: 'Criminal',
    price: '$125',
    originalPrice: '$250',
    gradient: 'from-[#780A48] to-[#2B021B]',
    btnColor: 'bg-[#780A48] hover:bg-[#6b063e]',
    previewColor: '#780A48',
    secColor: '#2B021B',
    gif: true,
    higherLimits: true,
    unlist: true,
    privatePastes: true,
    passwordProtect: true,
    editPastes: true,
    mentionUsers: false,
    changeUsernameColor: false,
    transferPastes: false,
    htmlInPastes: false,
    htmlInBio: false,
    privateProfile: false,
    pinPastes: 'NO',
    bumpPastes: 'NO',
    usernameChanges: '2',
  },
  {
    name: 'Rich',
    price: '$250',
    originalPrice: '$500',
    gradient: 'from-[#FFD700] to-[#2B200D]',
    btnColor: 'bg-[#FFD700] hover:bg-[#eab308] text-black font-bold',
    previewColor: '#FFD700',
    secColor: '#2B200D',
    gif: true,
    higherLimits: true,
    unlist: true,
    privatePastes: true,
    passwordProtect: true,
    editPastes: true,
    mentionUsers: true,
    changeUsernameColor: true,
    transferPastes: false,
    htmlInPastes: false,
    htmlInBio: false,
    privateProfile: false,
    pinPastes: 'NO',
    bumpPastes: 'Weekly',
    usernameChanges: '3',
  },
  {
    name: 'Elite',
    price: '$500',
    originalPrice: '$1000',
    gradient: 'from-[#FF7518] to-[#3B1F00]',
    btnColor: 'bg-[#FF7518] hover:bg-[#ea580c] font-bold',
    previewColor: '#FF7518',
    secColor: '#3B1F00',
    gif: true,
    higherLimits: true,
    unlist: true,
    privatePastes: true,
    passwordProtect: true,
    editPastes: true,
    mentionUsers: true,
    changeUsernameColor: true,
    transferPastes: true,
    htmlInPastes: true,
    htmlInBio: true,
    privateProfile: true,
    pinPastes: '100 hours',
    bumpPastes: 'Daily',
    usernameChanges: '∞',
  },
];

export const UpgradeView: React.FC<{
  currentRank?: string;
  onSelectTier?: (tier: string) => void;
}> = ({ currentRank, onSelectTier }) => {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10 sm:px-6">
      {/* Subtitle Announcement */}
      <p className="text-center text-xs sm:text-sm text-white mb-6 sm:mb-8 font-medium leading-relaxed break-words">
        Message our Telegram if you need any help at all with payments{' '}
        <a
          href="https://t.me/mont_hh"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-[#00aaff] break-all"
        >
          https://t.me/mont_hh
        </a>
        .
      </p>

      {/* 4 Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TIERS.map((tier, index) => (
          <motion.div
            key={tier.name}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -3 }}
            transition={{
              duration: 0.22,
              delay: index * 0.05,
              ease: EASE_OUT,
            }}
            className="flex flex-col overflow-hidden border border-[#222222] bg-[#0c0c0c]"
          >
            {/* Header with Custom Gradient */}
            <div
              className={`bg-gradient-to-r ${tier.gradient} p-3.5 flex items-center justify-between gap-2 text-white`}
            >
              <h3 className="text-lg font-bold tracking-tight">{tier.name}</h3>
              <div className="text-right tabular-nums whitespace-nowrap">
                <span className="text-base font-bold">{tier.price}</span>{' '}
                <span className="text-xs line-through opacity-75">
                  {tier.originalPrice}
                </span>
              </div>
            </div>

            {/* Feature Checklist */}
            <div className="flex-1 p-3.5 text-xs divide-y divide-[#181818] space-y-1.5 font-sans">
              <div className="flex justify-between gap-3 pt-1">
                <span className="text-[#888888]">Preview</span>
                <span className="font-semibold text-right" style={{ color: tier.previewColor }}>
                  Anonymous [{tier.name}]
                </span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Primary color</span>
                <span style={{ color: tier.previewColor }} className="font-mono text-[11px]">
                  {tier.previewColor}
                </span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Secondary color</span>
                <span style={{ color: tier.secColor }} className="font-mono text-[11px]">
                  {tier.secColor}
                </span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">GIF profile photo</span>
                <span className="text-[#22c55e] font-bold">YES</span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Higher limits (?)</span>
                <span className="text-[#22c55e] font-bold">YES</span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Unlist pastes</span>
                {tier.unlist ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Private pastes</span>
                {tier.privatePastes ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Password protect pastes</span>
                {tier.passwordProtect ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Edit pastes</span>
                {tier.editPastes ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Mention users in pastes</span>
                {tier.mentionUsers ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Change username color</span>
                {tier.changeUsernameColor ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Transfer pastes</span>
                {tier.transferPastes ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">HTML in pastes</span>
                {tier.htmlInPastes ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">HTML in bio</span>
                {tier.htmlInBio ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Private profile</span>
                {tier.privateProfile ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#ef4444] font-bold">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Pin pastes</span>
                <span className={tier.pinPastes === 'NO' ? 'text-[#ef4444] font-bold' : 'text-[#22c55e] font-bold'}>
                  {tier.pinPastes}
                </span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Bump pastes</span>
                <span className={tier.bumpPastes === 'NO' ? 'text-[#ef4444] font-bold' : 'text-[#22c55e] font-bold'}>
                  {tier.bumpPastes}
                </span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Username changes</span>
                <span className="text-white font-medium">{tier.usernameChanges}</span>
              </div>
            </div>

            {/* Continue Button */}
            {currentRank === tier.name ? (
              <div className="w-full min-h-[44px] py-2.5 text-sm sm:text-xs text-center text-[#22c55e] bg-[#141414] border-t border-[#222222] font-semibold flex items-center justify-center">
                Current Tier
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.1 }}
                onClick={() => onSelectTier?.(tier.name)}
                className={`w-full min-h-[44px] py-2.5 text-sm sm:text-xs text-center text-white cursor-pointer transition-opacity ${tier.btnColor}`}
              >
                Continue
              </motion.button>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
};
