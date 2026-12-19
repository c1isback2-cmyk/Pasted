import React from 'react';

export const TermsView: React.FC = () => {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8 sm:py-10 text-[#cccccc] text-sm sm:text-xs leading-relaxed font-sans">
      <h1 className="text-xl font-bold text-white mb-4">Terms of Service</h1>

      <div className="space-y-4 text-[#aaaaaa]">
        <p>
          By accessing or using WDNC, you agree to be bound by these terms. If you do not agree to all terms, do not access this platform.
        </p>

        <h2 className="text-sm font-semibold text-white mt-4">1. Content Responsibility</h2>
        <p>
          All information, text, data, or messages submitted to WDNC are the sole responsibility of the author. We operate strictly as an automated text repository service.
        </p>

        <h2 className="text-sm font-semibold text-white mt-4">2. Prohibited Content</h2>
        <p>
          You agree not to post any material involving minors, terrorism, bomb threats, extortion, or illegal malware payload binaries. Violators will be banned and logs will be expunged.
        </p>

        <h2 className="text-sm font-semibold text-white mt-4">3. DMCA & Removals</h2>
        <p>
          To request content removals, message our verified Telegram support channel with relevant proof of authorization.
        </p>
      </div>
    </div>
  );
};
