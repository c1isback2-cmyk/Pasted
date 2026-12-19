import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Paste } from '../types';
import { buildPasteUrl } from '../utils/routes';
import { Copy, Check, X, QrCode, Terminal } from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  paste: Paste;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  paste,
}) => {
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'link' | 'qr' | 'embed'>('link');

  const shareUrl = buildPasteUrl(paste.id);
  const markdownLink = `[${paste.title}](${shareUrl})`;
  const embedCode = `<iframe src="${shareUrl}" width="100%" height="450" frameborder="0"></iframe>`;

  useEffect(() => {
    if (isOpen && shareUrl) {
      QRCode.toDataURL(shareUrl, {
        width: 200,
        margin: 1,
        color: {
          dark: '#00ff66',
          light: '#0a0a0c',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error(err));
    }
  }, [isOpen, shareUrl]);

  if (!isOpen) return null;

  const handleCopy = async (text: string, type: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm font-mono text-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded border border-[#27272a] bg-[#0c0c0e] p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#222226] pb-2.5">
          <div className="flex items-center gap-1.5 text-[#00ff66] font-bold">
            <Terminal className="h-3.5 w-3.5" />
            <span>[ SHARE DUMP // {paste.id} ]</span>
          </div>
          <button
            onClick={onClose}
            className="text-[#71717a] hover:text-[#f4f4f5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="mt-3 flex items-center gap-1 rounded border border-[#222226] bg-[#101012] p-1">
          <button
            onClick={() => setActiveTab('link')}
            className={`flex-1 rounded py-1 text-xs transition-colors ${
              activeTab === 'link'
                ? 'bg-[#18181b] text-[#00ff66] font-semibold'
                : 'text-[#71717a] hover:text-[#f4f4f5]'
            }`}
          >
            [ url ]
          </button>
          <button
            onClick={() => setActiveTab('qr')}
            className={`flex-1 rounded py-1 text-xs transition-colors ${
              activeTab === 'qr'
                ? 'bg-[#18181b] text-[#00ff66] font-semibold'
                : 'text-[#71717a] hover:text-[#f4f4f5]'
            }`}
          >
            [ qr code ]
          </button>
          <button
            onClick={() => setActiveTab('embed')}
            className={`flex-1 rounded py-1 text-xs transition-colors ${
              activeTab === 'embed'
                ? 'bg-[#18181b] text-[#00ff66] font-semibold'
                : 'text-[#71717a] hover:text-[#f4f4f5]'
            }`}
          >
            [ iframe ]
          </button>
        </div>

        <div className="mt-4">
          {activeTab === 'link' && (
            <div className="space-y-3">
              <div>
                <label className="text-[#71717a]">
                  direct dump uri:
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 rounded border border-[#27272a] bg-[#101012] px-2.5 py-1.5 font-mono text-xs text-[#f4f4f5] select-all focus:outline-none"
                  />
                  <button
                    onClick={() => handleCopy(shareUrl, 'url')}
                    className="flex h-8 items-center gap-1 rounded border border-[#00ff66] bg-[#00ff66] px-3 font-bold text-black hover:bg-[#00ff66]/90 transition-colors"
                  >
                    {copiedType === 'url' ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedType === 'url' ? 'copied' : 'copy'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[#71717a]">
                  markdown anchor:
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={markdownLink}
                    className="flex-1 rounded border border-[#27272a] bg-[#101012] px-2.5 py-1.5 font-mono text-xs text-[#f4f4f5] select-all focus:outline-none"
                  />
                  <button
                    onClick={() => handleCopy(markdownLink, 'md')}
                    className="flex h-8 items-center gap-1 rounded border border-[#27272a] bg-[#141416] px-2.5 text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#f4f4f5]"
                  >
                    {copiedType === 'md' ? <Check className="h-3 w-3 text-[#00ff66]" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'qr' && (
            <div className="flex flex-col items-center justify-center p-3">
              {qrDataUrl ? (
                <div className="rounded border border-[#00ff66]/40 bg-[#0a0a0c] p-2">
                  <img
                    src={qrDataUrl}
                    alt="Paste QR Code"
                    className="h-40 w-40"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
                <div className="h-40 w-40 animate-pulse rounded bg-[#141416]" />
              )}
              <p className="mt-3 text-center text-xs text-[#71717a]">
                Scan with mobile camera to decrypt & view snippet.
              </p>
            </div>
          )}

          {activeTab === 'embed' && (
            <div>
              <label className="text-[#71717a]">
                html iframe embed:
              </label>
              <textarea
                readOnly
                rows={3}
                value={embedCode}
                className="mt-1 w-full rounded border border-[#27272a] bg-[#101012] p-2 font-mono text-xs text-[#f4f4f5] select-all focus:outline-none"
              />
              <button
                onClick={() => handleCopy(embedCode, 'embed')}
                className="mt-2 flex items-center gap-1.5 rounded border border-[#00ff66] bg-[#00ff66] px-3 py-1 font-bold text-black hover:bg-[#00ff66]/90"
              >
                {copiedType === 'embed' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedType === 'embed' ? 'copied embed' : 'copy embed code'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
