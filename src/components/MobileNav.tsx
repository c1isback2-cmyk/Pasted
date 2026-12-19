import React from 'react';
import { ViewMode } from '../types';
import { useTheme } from '../context/ThemeContext';
import { Terminal, Search, Compass, Star, Sun, Moon, Plus } from 'lucide-react';

interface MobileNavProps {
  currentView: ViewMode;
  onNavigate: (view: ViewMode) => void;
  onOpenSearch: () => void;
  starredCount: number;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentView,
  onNavigate,
  onOpenSearch,
  starredCount,
}) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#222226] bg-[#0c0c0e]/95 backdrop-blur-md md:hidden font-mono"
    >
      <div className="grid grid-cols-5 items-center h-14">
        {/* New Paste */}
        <button
          onClick={() => onNavigate('create')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors ${
            currentView === 'create'
              ? 'text-[#00ff66] font-bold'
              : 'text-[#71717a] hover:text-[#f4f4f5]'
          }`}
        >
          <Plus className="h-4 w-4" />
          <span className="text-[10px] mt-0.5 tracking-tight">[new]</span>
        </button>

        {/* Search Modal */}
        <button
          onClick={onOpenSearch}
          className="flex flex-col items-center justify-center min-h-[44px] min-w-[44px] text-[#71717a] hover:text-[#00ff66] transition-colors"
        >
          <Search className="h-4 w-4" />
          <span className="text-[10px] mt-0.5 tracking-tight">[find]</span>
        </button>

        {/* Archive Explore */}
        <button
          onClick={() => onNavigate('explore')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors ${
            currentView === 'explore'
              ? 'text-[#00ff66] font-bold'
              : 'text-[#71717a] hover:text-[#f4f4f5]'
          }`}
        >
          <Terminal className="h-4 w-4" />
          <span className="text-[10px] mt-0.5 tracking-tight">[list]</span>
        </button>

        {/* Starred */}
        <button
          onClick={() => onNavigate('favorites')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] relative transition-colors ${
            currentView === 'favorites'
              ? 'text-[#00ff66] font-bold'
              : 'text-[#71717a] hover:text-[#f4f4f5]'
          }`}
        >
          <Star
            className={`h-4 w-4 ${currentView === 'favorites' ? 'fill-current' : ''}`}
          />
          <span className="text-[10px] mt-0.5 tracking-tight">[star]</span>
          {starredCount > 0 && (
            <span className="absolute top-2 right-4 h-1.5 w-1.5 rounded-full bg-[#00ff66]" />
          )}
        </button>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="flex flex-col items-center justify-center min-h-[44px] min-w-[44px] text-[#71717a] hover:text-[#00ff66] transition-colors"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
          <span className="text-[10px] mt-0.5 tracking-tight">[crt]</span>
        </button>
      </div>
    </nav>
  );
};
