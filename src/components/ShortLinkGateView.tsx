import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Link2, Lock, ShieldAlert } from 'lucide-react';
import { ShortLinkResolveResult } from '../types';
import { api } from '../utils/api';

interface ShortLinkGateViewProps {
  code: string;
  onBackHome: () => void;
  onOpenShortener: () => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

export const ShortLinkGateView: React.FC<ShortLinkGateViewProps> = ({
  code,
  onBackHome,
  onOpenShortener,
  showToast,
}) => {
  const [info, setInfo] = useState<ShortLinkResolveResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockedUrl, setUnlockedUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setUnlockError(null);
    setUnlockedUrl(null);
    setPassword('');
    api
      .resolveShortLink(code)
      .then((res) => {
        if (!cancelled) {
          setInfo(res);
          if (res.status === 'ok' && res.targetUrl) {
            setUnlockedUrl(res.targetUrl);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInfo({ status: 'not_found', code });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setUnlockError('Enter the link password.');
      return;
    }
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const res = await api.unlockShortLink(code, password);
      setUnlockedUrl(res.targetUrl);
      window.location.replace(res.targetUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Incorrect password.';
      setUnlockError(msg);
      showToast(msg, 'error');
    } finally {
      setIsUnlocking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-xs text-[#888888]">
        Checking short link...
      </div>
    );
  }

  if (unlockedUrl) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="border border-[#222222] bg-[#0c0c0c] p-6">
          <div className="flex items-center gap-2 text-white font-semibold text-sm mb-2">
            <Link2 className="h-4 w-4 text-[#00aaff]" />
            <span>Destination Unlocked</span>
          </div>
          <p className="text-xs text-[#9ca3af] break-all mb-4">{unlockedUrl}</p>
          <a
            href={unlockedUrl}
            rel="noopener noreferrer"
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 bg-[#00aaff] hover:bg-[#0096e0] px-4 text-xs font-semibold text-black"
          >
            <span>Continue to Destination</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (info?.status === 'locked') {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="border border-[#222222] bg-[#0c0c0c] p-6">
          <div className="flex items-center gap-2 text-white font-semibold text-base mb-1">
            <Lock className="h-4 w-4 text-[#eab308]" />
            <span>Password Protected Link</span>
          </div>
          <p className="text-xs text-[#888888] mb-4">
            <span className="font-mono text-[#cccccc]">/s/{info.code}</span>
            {info.title ? ` · ${info.title}` : ''}
          </p>

          <form onSubmit={(e) => void handleUnlock(e)} className="space-y-3">
            <div>
              <label htmlFor="gate-password" className="sr-only">
                Link password
              </label>
              <input
                id="gate-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter link password"
                autoFocus
                className="w-full min-h-[42px] border border-[#2e2e2e] bg-[#141414] px-3 text-sm text-white placeholder:text-[#666666] focus:border-[#00aaff] focus:outline-none"
              />
            </div>
            {unlockError && <p className="text-xs text-[#fca5a5]">{unlockError}</p>}
            <button
              type="submit"
              disabled={isUnlocking}
              className="w-full min-h-[42px] bg-[#00aaff] hover:bg-[#0096e0] disabled:opacity-50 text-sm font-semibold text-black cursor-pointer"
            >
              {isUnlocking ? 'Verifying...' : 'Unlock & Redirect'}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackHome}
            className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#888888] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    );
  }

  const reasonTitle =
    info?.status === 'expired'
      ? 'Short link expired'
      : info?.status === 'disabled'
        ? 'Short link paused'
        : info?.status === 'max_clicks'
          ? 'Click limit reached'
          : 'Short link not found';

  const reasonDetail =
    info?.status === 'expired'
      ? 'This shortened URL passed its scheduled expiration date.'
      : info?.status === 'disabled'
        ? 'The owner of this shortened URL temporarily disabled redirects.'
        : info?.status === 'max_clicks'
          ? 'This shortened URL reached its maximum allowed clicks.'
          : 'This short link does not exist or may have been deleted.';

  return (
    <div className="mx-auto max-w-md px-4 py-14 text-center">
      <div className="border border-[#222222] bg-[#0c0c0c] p-6">
        <ShieldAlert className="mx-auto h-6 w-6 text-[#ef4444] mb-3" />
        <h1 className="text-base font-semibold text-white mb-1">{reasonTitle}</h1>
        <p className="text-xs text-[#888888] mb-5">{reasonDetail}</p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[40px] border border-[#333333] bg-[#141414] hover:bg-[#1e1e1e] px-4 text-xs font-medium text-white cursor-pointer"
          >
            Back to Home
          </button>
          <button
            type="button"
            onClick={onOpenShortener}
            className="min-h-[40px] bg-[#00aaff] hover:bg-[#0096e0] px-4 text-xs font-semibold text-black cursor-pointer"
          >
            Link Shortener
          </button>
        </div>
      </div>
    </div>
  );
};
