import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { SiteLinks, UpgradeRequestItem } from '../types';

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
  markdownInPastes: boolean;
  markdownInBio: boolean;
  privateProfile: boolean;
  pinPastes: string;
  bumpPastes: string;
  usernameChanges: string;
  cloudStorage: string;
  shortLinksPerDay: string;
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
    unlist: true,
    privatePastes: true,
    passwordProtect: true,
    editPastes: true,
    mentionUsers: false,
    changeUsernameColor: false,
    transferPastes: false,
    markdownInPastes: false,
    markdownInBio: false,
    privateProfile: false,
    pinPastes: 'NO',
    bumpPastes: 'NO',
    usernameChanges: '1',
    cloudStorage: '500 MB',
    shortLinksPerDay: '25 / day',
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
    markdownInPastes: false,
    markdownInBio: false,
    privateProfile: false,
    pinPastes: 'NO',
    bumpPastes: 'NO',
    usernameChanges: '2',
    cloudStorage: '1 GB',
    shortLinksPerDay: '50 / day',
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
    markdownInPastes: false,
    markdownInBio: false,
    privateProfile: false,
    pinPastes: 'NO',
    bumpPastes: 'Weekly',
    usernameChanges: '3',
    cloudStorage: '2.5 GB',
    shortLinksPerDay: '100 / day',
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
    markdownInPastes: true,
    markdownInBio: true,
    privateProfile: true,
    pinPastes: '100 hours',
    bumpPastes: 'Daily',
    usernameChanges: '∞',
    cloudStorage: '5 GB',
    shortLinksPerDay: '250 / day',
  },
];

export const UpgradeView: React.FC<{
  currentRank?: string;
  siteLinks?: SiteLinks;
  myRequests?: UpgradeRequestItem[];
  onRequestTier?: (tier: string, note: string) => Promise<void>;
  onOpenLogin?: (mode?: 'login' | 'register') => void;
}> = ({ currentRank, siteLinks, myRequests = [], onRequestTier, onOpenLogin }) => {
  const supportUrl = siteLinks?.supportTelegramUrl || 'https://t.me/mont_hh';
  const [selectedTier, setSelectedTier] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pendingTiers = new Set(
    myRequests.filter((r) => r.status === 'pending').map((r) => r.requestedTier)
  );

  const handleOpenRequest = (tierName: string) => {
    if (!currentRank) {
      onOpenLogin?.('login');
      return;
    }
    setSelectedTier(tierName);
    setNote('');
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTier || !onRequestTier) return;
    setIsSubmitting(true);
    try {
      await onRequestTier(selectedTier, note.trim());
      setSelectedTier(null);
      setNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10 sm:px-6">
      {/* Subtitle Announcement */}
      <p className="text-center text-xs sm:text-sm text-white mb-2 font-medium leading-relaxed break-words">
        Upgrades are approved by an admin. Message our Telegram if you need help with payments{' '}
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-[#00aaff] break-all"
        >
          {supportUrl}
        </a>
        .
      </p>
      <p className="text-center text-[11px] text-[#888888] mb-4 sm:mb-8">
        Every free account includes 100 MB Cloud Storage, 5 short links/day, unlisted &amp; private pastes, password protection, and paste editing. Elite includes safe Markdown in pastes and bios.
      </p>

      {/* Mobile Quick Tier Jump Strip */}
      <div className="lg:hidden grid grid-cols-4 gap-1.5 mb-5">
        {TIERS.map((tier) => (
          <button
            key={tier.name}
            type="button"
            onClick={() =>
              document
                .getElementById(`tier-${tier.name}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="min-h-[40px] rounded border border-[#222222] bg-[#0c0c0c] hover:bg-[#161616] px-2 text-xs font-semibold text-white cursor-pointer flex items-center justify-center gap-1"
          >
            <span style={{ color: tier.previewColor }}>{tier.name}</span>
          </button>
        ))}
      </div>

      {/* 4 Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TIERS.map((tier, index) => (
          <motion.div
            key={tier.name}
            id={`tier-${tier.name}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -3 }}
            transition={{
              duration: 0.22,
              delay: index * 0.05,
              ease: EASE_OUT,
            }}
            className="scroll-mt-14 flex flex-col overflow-hidden border border-[#222222] bg-[#0c0c0c]"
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
            <div className="flex-1 px-3.5 py-2 text-xs divide-y divide-[#181818] font-sans">
              <div className="flex justify-between gap-3 py-2 sm:py-1.5">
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
                <span className="text-[#888888]">Markdown in pastes</span>
                {tier.markdownInPastes ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#777777] font-medium">NO</span>
                )}
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Markdown in bio</span>
                {tier.markdownInBio ? (
                  <span className="text-[#22c55e] font-bold">YES</span>
                ) : (
                  <span className="text-[#777777] font-medium">NO</span>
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
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Cloud storage</span>
                <span className="text-[#00aaff] font-semibold tabular-nums">{tier.cloudStorage}</span>
              </div>
              <div className="flex justify-between pt-1.5">
                <span className="text-[#888888]">Short links / day</span>
                <span className="text-[#00aaff] font-semibold tabular-nums">{tier.shortLinksPerDay}</span>
              </div>
            </div>

            {/* Request Upgrade Button */}
            {currentRank === tier.name ? (
              <div className="w-full min-h-[44px] py-2.5 text-sm sm:text-xs text-center text-[#22c55e] bg-[#141414] border-t border-[#222222] font-semibold flex items-center justify-center">
                Current Tier
              </div>
            ) : pendingTiers.has(tier.name as UpgradeRequestItem['requestedTier']) ? (
              <div className="w-full min-h-[44px] py-2.5 text-sm sm:text-xs text-center text-[#eab308] bg-[#141414] border-t border-[#222222] font-semibold flex items-center justify-center">
                Pending Approval
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.1 }}
                onClick={() => handleOpenRequest(tier.name)}
                className={`w-full min-h-[44px] py-2.5 text-sm sm:text-xs text-center text-white cursor-pointer transition-opacity ${tier.btnColor}`}
              >
                Request Upgrade
              </motion.button>
            )}
          </motion.div>
        ))}
      </div>

      {/* Upgrade Request Modal */}
      {selectedTier && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setSelectedTier(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded border border-[#2b2b2b] bg-[#101010] p-5 pb-safe shadow-2xl text-xs text-[#cccccc]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
              <h3 className="text-sm font-bold text-white">
                Request {selectedTier} Upgrade
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTier(null)}
                aria-label="Close request modal"
                className="flex h-10 w-10 -mr-2 items-center justify-center rounded text-[#888888] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitRequest(e)} className="space-y-3.5">
              <p className="text-[#999999] leading-relaxed">
                Your request will be sent to the admin panel for manual approval before your
                rank changes.
              </p>
              <div>
                <label
                  htmlFor="upgrade-note"
                  className="block text-[11px] text-[#888888] mb-1"
                >
                  Note or payment reference (optional)
                </label>
                <textarea
                  id="upgrade-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  maxLength={240}
                  placeholder="Telegram handle or transaction note..."
                  className="w-full rounded border border-[#333333] bg-[#161616] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedTier(null)}
                  className="flex-1 min-h-[44px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#141414] text-[#aaaaaa] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 min-h-[44px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  {isSubmitting ? 'Sending...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
