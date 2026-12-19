import React from 'react';

export const DemonLogo: React.FC<{ className?: string }> = ({ className = 'w-36 h-36' }) => {
  return (
    <svg
      viewBox="0 0 240 240"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer Horns */}
      <path
        d="M 120 70 C 135 40 160 20 185 15 C 180 35 175 60 160 85 C 175 80 195 80 205 95 C 190 100 175 105 165 115"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 120 70 C 105 40 80 20 55 15 C 60 35 65 60 80 85 C 65 80 45 80 35 95 C 50 100 65 105 75 115"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Head Crest / Inner Horns */}
      <path
        d="M 120 40 L 132 65 L 145 60 L 138 80 L 155 82 L 140 100 L 150 115"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 120 40 L 108 65 L 95 60 L 102 80 L 85 82 L 100 100 L 90 115"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Forehead & Brow Lines */}
      <path
        d="M 100 95 Q 120 105 140 95"
        stroke="#ffffff"
        strokeWidth="2.5"
      />
      <path
        d="M 105 108 L 120 114 L 135 108"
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
      <path
        d="M 85 145 Q 88 170 105 185"
        stroke="#ffffff"
        strokeWidth="2"
      />
      <path
        d="M 155 145 Q 152 170 135 185"
        stroke="#ffffff"
        strokeWidth="2"
      />

      {/* Grinning Mouth with Sharp Teeth */}
      <path
        d="M 90 168 Q 120 185 150 168"
        stroke="#ffffff"
        strokeWidth="3"
      />
      <path
        d="M 94 170 Q 120 195 146 170"
        stroke="#ffffff"
        strokeWidth="2.5"
      />

      {/* Teeth Lines */}
      <path d="M 102 172 L 102 178" stroke="#ffffff" strokeWidth="2" />
      <path d="M 110 174 L 110 182" stroke="#ffffff" strokeWidth="2" />
      <path d="M 120 175 L 120 184" stroke="#ffffff" strokeWidth="2" />
      <path d="M 130 174 L 130 182" stroke="#ffffff" strokeWidth="2" />
      <path d="M 138 172 L 138 178" stroke="#ffffff" strokeWidth="2" />

      {/* Chin Dimple */}
      <path
        d="M 114 205 Q 120 210 126 205"
        stroke="#ffffff"
        strokeWidth="2"
      />
    </svg>
  );
};
