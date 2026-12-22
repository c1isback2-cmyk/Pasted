import React from 'react';
import { SiteThemeId } from '../types';

const THEME_LABELS: Record<SiteThemeId, string> = {
  normal: 'WDNC Logo',
  christmas: 'WDNC Logo with Santa Hat',
  new_years: 'WDNC Logo with New Year Top Hat',
  halloween: 'WDNC Logo with Witch Hat',
  easter: 'WDNC Logo with Bunny Ears',
  valentines: 'WDNC Logo with Heart Accent',
  autumn: 'WDNC Logo with Autumn Beanie',
};

export const DemonLogo: React.FC<{ className?: string; theme?: SiteThemeId }> = ({
  className = 'w-36 h-36',
  theme = 'normal',
}) => {
  const showFullHorns = theme === 'normal' || theme === 'easter' || theme === 'valentines';

  return (
    <svg
      viewBox="0 0 240 240"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={THEME_LABELS[theme]}
    >
      {/* Easter Bunny Ears behind head */}
      {theme === 'easter' && (
        <g>
          {/* Left Ear */}
          <path
            d="M 96 92 C 80 56 72 20 84 12 C 96 6 110 34 114 84 Z"
            fill="#f8fafc"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M 97 80 C 86 54 82 28 88 22 C 95 17 104 40 107 78 Z"
            fill="#f9a8d4"
          />
          {/* Right Ear (slightly tilted) */}
          <path
            d="M 126 84 C 130 34 146 6 158 14 C 170 22 160 58 144 92 Z"
            fill="#f8fafc"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M 133 78 C 136 40 146 18 153 23 C 159 29 154 55 143 80 Z"
            fill="#f9a8d4"
          />
        </g>
      )}

      {/* Outer Horns */}
      {showFullHorns ? (
        <>
          <path
            d="M 134 78 C 148 48 166 26 185 15 C 180 35 175 60 160 85 C 175 80 195 80 205 95 C 190 100 175 105 165 115"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 106 78 C 92 48 74 26 55 15 C 60 35 65 60 80 85 C 65 80 45 80 35 95 C 50 100 65 105 75 115"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Center Top Crest for Classic/Unhatted Looks */}
          <path
            d="M 95 104 L 106 78 L 120 62 L 134 78 L 145 104"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M 134 78 C 148 48 166 26 185 15 C 180 35 175 60 160 85 C 175 80 195 80 205 95 C 190 100 175 105 165 115"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 106 78 C 92 48 74 26 55 15 C 60 35 65 60 80 85 C 65 80 45 80 35 95 C 50 100 65 105 75 115"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}

      {/* Inner Crest Tips below Hat Brim */}
      <path
        d="M 145 104 L 150 115"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 95 104 L 90 115"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Forehead & Brow Lines */}
      <path
        d="M 105 109 L 120 115 L 135 109"
        stroke="#ffffff"
        strokeWidth="2.5"
      />

      {/* Brow V-shape */}
      <path
        d="M 85 125 L 110 132 L 120 125 L 130 132 L 155 125"
        stroke="#ffffff"
        strokeWidth="3"
      />

      {/* Eyes */}
      <path
        d="M 92 135 Q 104 130 112 136 Q 104 140 92 135 Z"
        stroke="#ffffff"
        strokeWidth="2.5"
        fill="#ffffff"
      />
      <path
        d="M 148 135 Q 136 130 128 136 Q 136 140 148 135 Z"
        stroke="#ffffff"
        strokeWidth="2.5"
        fill="#ffffff"
      />

      {/* Nose */}
      <path
        d="M 116 145 L 120 152 L 124 145"
        stroke="#ffffff"
        strokeWidth="2.5"
      />

      {/* Cheekbones & Jaw Outline */}
      <path
        d="M 68 128 C 72 155 82 180 100 200 L 120 220 L 140 200 C 158 180 168 155 172 128"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Inner Cheek Shadows */}
      <path d="M 85 145 Q 88 170 105 185" stroke="#ffffff" strokeWidth="2" />
      <path d="M 155 145 Q 152 170 135 185" stroke="#ffffff" strokeWidth="2" />

      {/* Grinning Mouth with Sharp Teeth */}
      <path d="M 90 168 Q 120 185 150 168" stroke="#ffffff" strokeWidth="3" />
      <path d="M 94 170 Q 120 195 146 170" stroke="#ffffff" strokeWidth="2.5" />

      {/* Teeth Lines */}
      <path d="M 102 172 L 102 178" stroke="#ffffff" strokeWidth="2" />
      <path d="M 110 174 L 110 182" stroke="#ffffff" strokeWidth="2" />
      <path d="M 120 175 L 120 184" stroke="#ffffff" strokeWidth="2" />
      <path d="M 130 174 L 130 182" stroke="#ffffff" strokeWidth="2" />
      <path d="M 138 172 L 138 178" stroke="#ffffff" strokeWidth="2" />

      {/* Chin Dimple */}
      <path d="M 114 205 Q 120 210 126 205" stroke="#ffffff" strokeWidth="2" />

      {/* Valentine's Heart Crown Accent */}
      {theme === 'valentines' && (
        <g transform="translate(120, 74) rotate(-8)">
          <path
            d="M 0 -4 C -7 -16 -22 -14 -22 -1 C -22 10 -8 18 0 26 C 8 18 22 10 22 -1 C 22 -14 7 -16 0 -4 Z"
            fill="#e11d48"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M -12 -3 C -13 -7 -9 -10 -6 -8"
            stroke="#fda4af"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Easter Pastel Headband Bow Accent */}
      {theme === 'easter' && (
        <g transform="translate(120, 96)">
          <path
            d="M -22 -6 Q -10 -14 -2 -2 Q -10 8 -22 4 Z"
            fill="#c4b5fd"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M 22 -6 Q 10 -14 2 -2 Q 10 8 22 4 Z"
            fill="#c4b5fd"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-2" r="4.5" fill="#fde68a" stroke="#ffffff" strokeWidth="2" />
        </g>
      )}

      {/* Christmas Santa Hat */}
      {theme === 'christmas' && (
        <g>
          <path
            d="M 84 92 C 92 48 118 22 148 22 C 168 22 182 37 187 56 C 176 55 168 59 164 66 C 156 72 154 83 156 92 Z"
            fill="#b91c1c"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M 106 82 C 112 56 127 38 148 34"
            stroke="#ef4444"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M 78 93 Q 120 80 162 93 C 167 95 166 107 157 106 Q 120 94 83 106 C 74 107 73 95 78 93 Z"
            fill="#f8fafc"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M 142 92 L 151 87 M 144 96 L 154 97"
            stroke="#15803d"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="143" cy="94" r="2.2" fill="#dc2626" />
          <circle cx="147" cy="96" r="2" fill="#dc2626" />
          <circle cx="189" cy="61" r="9.5" fill="#f8fafc" stroke="#ffffff" strokeWidth="2.5" />
        </g>
      )}

      {/* New Year's Gold-Banded Top Hat */}
      {theme === 'new_years' && (
        <g transform="rotate(-7 120 96)">
          {/* Crown */}
          <path
            d="M 88 94 L 84 36 C 84 30 98 24 120 24 C 142 24 156 30 156 36 L 152 94 Z"
            fill="#111111"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Gold Ribbon Band */}
          <path
            d="M 87 74 Q 120 67 153 74 L 152 90 Q 120 83 88 90 Z"
            fill="#eab308"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Glossy Highlight on Crown */}
          <path
            d="M 97 67 L 95 39"
            stroke="#52525b"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Brim */}
          <path
            d="M 68 96 Q 120 81 172 96 C 175 97 173 105 165 104 Q 120 91 75 104 C 67 105 65 97 68 96 Z"
            fill="#111111"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Subtle Gold Sparkle Star Accent */}
          <path
            d="M 140 44 L 142 49 L 147 51 L 142 53 L 140 58 L 138 53 L 133 51 L 138 49 Z"
            fill="#fde047"
          />
        </g>
      )}

      {/* Halloween Witch Hat */}
      {theme === 'halloween' && (
        <g transform="rotate(4 120 96)">
          {/* Curved Pointed Crown */}
          <path
            d="M 84 92 C 94 58 106 32 122 10 C 130 22 146 28 158 30 C 142 36 138 48 143 66 L 156 92 Z"
            fill="#18181b"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Orange Band */}
          <path
            d="M 86 76 Q 120 69 154 76 L 156 90 Q 120 82 84 90 Z"
            fill="#ea580c"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Gold Buckle */}
          <rect
            x="113"
            y="74"
            width="14"
            height="12"
            rx="1.5"
            fill="#18181b"
            stroke="#facc15"
            strokeWidth="2.5"
          />
          {/* Wide Sweeping Brim */}
          <path
            d="M 56 98 Q 120 79 184 98 C 188 100 183 108 172 106 Q 120 91 68 106 C 57 108 52 100 56 98 Z"
            fill="#18181b"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Autumn Cozy Knit Beanie */}
      {theme === 'autumn' && (
        <g>
          {/* Pom-Pom */}
          <circle cx="120" cy="30" r="10.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="2.5" />
          {/* Dome */}
          <path
            d="M 82 94 C 82 54 98 38 120 38 C 142 38 158 54 158 94 Z"
            fill="#c2410c"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Knit Ribs */}
          <path d="M 100 48 Q 97 70 96 90" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 120 42 L 120 88" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 140 48 Q 143 70 144 90" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" />
          {/* Folded Cuff */}
          <path
            d="M 76 92 Q 120 78 164 92 C 168 94 166 109 157 107 Q 120 94 83 107 C 74 109 72 94 76 92 Z"
            fill="#9a3412"
            stroke="#ffffff"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Tiny Golden Leaf Badge */}
          <path
            d="M 143 90 Q 150 86 151 94 Q 147 99 143 90 Z"
            fill="#facc15"
            stroke="#ffffff"
            strokeWidth="1.2"
          />
        </g>
      )}
    </svg>
  );
};
