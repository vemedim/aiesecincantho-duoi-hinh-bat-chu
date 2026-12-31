import React from 'react';

type CeMood = 'wave' | 'cheer' | 'celebrate' | 'sleepy';

interface CeMascotProps {
  mood?: CeMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  animate?: boolean;
}

const SIZE_MAP = {
  sm: 'w-14 h-14',
  md: 'w-28 h-28 sm:w-32 sm:h-32',
  lg: 'w-36 h-36 sm:w-44 sm:h-44',
};

export const CeMascot: React.FC<CeMascotProps> = ({
  mood = 'wave',
  size = 'md',
  className = '',
  animate = true,
}) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${SIZE_MAP[size]} ${
        animate ? 'animate-ce-float' : ''
      } ${className}`}
      aria-label="Mascot sư tử Cê"
    >
      <svg viewBox="0 0 200 200" fill="none" className="w-full h-full drop-shadow-md">
        {/* Soft glowing aura behind Cê */}
        <circle cx="100" cy="105" r="82" fill="#DBEAFE" opacity="0.55" />

        {/* Sparkles when celebrating */}
        {mood === 'celebrate' && (
          <g>
            <path
              d="M28 45 L33 56 L44 61 L33 66 L28 77 L23 66 L12 61 L23 56 Z"
              fill="#FFC845"
            />
            <path
              d="M172 34 L176 42 L184 46 L176 50 L172 58 L168 50 L160 46 L168 42 Z"
              fill="#037EF3"
            />
            <circle cx="168" cy="148" r="6" fill="#FFC845" />
            <circle cx="32" cy="146" r="5" fill="#60A5FA" />
          </g>
        )}

        {/* Lion Fluffy Mane */}
        <g fill="#F59E0B">
          <circle cx="100" cy="40" r="22" />
          <circle cx="136" cy="52" r="22" />
          <circle cx="156" cy="84" r="22" />
          <circle cx="154" cy="122" r="22" />
          <circle cx="130" cy="148" r="22" />
          <circle cx="100" cy="156" r="22" />
          <circle cx="70" cy="148" r="22" />
          <circle cx="46" cy="122" r="22" />
          <circle cx="44" cy="84" r="22" />
          <circle cx="64" cy="52" r="22" />
          <circle cx="100" cy="98" r="56" />
        </g>

        {/* Inner mane highlight */}
        <circle cx="100" cy="98" r="51" fill="#FBBF24" />

        {/* Cute round ears */}
        <circle cx="60" cy="57" r="16" fill="#FDE68A" stroke="#F59E0B" strokeWidth="4" />
        <circle cx="60" cy="57" r="8" fill="#FDBA74" />
        <circle cx="140" cy="57" r="16" fill="#FDE68A" stroke="#F59E0B" strokeWidth="4" />
        <circle cx="140" cy="57" r="8" fill="#FDBA74" />

        {/* AIESEC-blue playful crown / cap tuft for celebrate */}
        {mood === 'celebrate' && (
          <path
            d="M78 44 L86 24 L100 36 L114 24 L122 44 Z"
            fill="#037EF3"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        )}

        {/* Face */}
        <circle cx="100" cy="100" r="44" fill="#FEF3C7" />

        {/* Forehead tuft */}
        <path d="M92 58 Q100 47 108 58 Q102 65 92 58 Z" fill="#F59E0B" />

        {/* Eyes */}
        {mood === 'sleepy' ? (
          <g stroke="#1E293B" strokeWidth="4" strokeLinecap="round">
            <path d="M74 94 Q82 100 90 94" />
            <path d="M110 94 Q118 100 126 94" />
          </g>
        ) : mood === 'celebrate' ? (
          <g stroke="#1E293B" strokeWidth="4.5" strokeLinecap="round">
            <path d="M74 95 Q82 85 90 95" />
            <path d="M110 95 Q118 85 126 95" />
          </g>
        ) : (
          <g>
            <circle cx="82" cy="94" r="7.5" fill="#1E293B" />
            <circle cx="118" cy="94" r="7.5" fill="#1E293B" />
            <circle cx="84.5" cy="91.5" r="2.6" fill="#FFFFFF" />
            <circle cx="120.5" cy="91.5" r="2.6" fill="#FFFFFF" />
          </g>
        )}

        {/* Rosy cheeks */}
        <ellipse cx="68" cy="106" rx="8" ry="4.5" fill="#FCA5A5" opacity="0.65" />
        <ellipse cx="132" cy="106" rx="8" ry="4.5" fill="#FCA5A5" opacity="0.65" />

        {/* Snout */}
        <ellipse cx="100" cy="112" rx="18" ry="13" fill="#FFFBEB" />

        {/* Cute Triangle Nose */}
        <path d="M93 105 Q100 102 107 105 L100 113 Z" fill="#B45309" />

        {/* Mouth */}
        {mood === 'sleepy' ? (
          <path
            d="M94 119 Q100 122 106 119"
            stroke="#92400E"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        ) : mood === 'celebrate' ? (
          <path
            d="M88 115 Q100 129 112 115 Z"
            fill="#EF4444"
            stroke="#92400E"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M90 116 Q95 123 100 117 Q105 123 110 116"
            stroke="#92400E"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        )}

        {/* AIESEC-inspired Blue Bandana / Scarf with yellow badge */}
        <path
          d="M66 138 Q100 154 134 138 L126 162 Q100 174 74 162 Z"
          fill="#037EF3"
          stroke="#FFFFFF"
          strokeWidth="3"
        />
        <circle cx="100" cy="155" r="9" fill="#FFC845" stroke="#FFFFFF" strokeWidth="2" />
        <text
          x="100"
          y="159"
          textAnchor="middle"
          fill="#025BB5"
          fontSize="11"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
        >
          CÊ
        </text>

        {/* Waving Paw for wave / cheer */}
        {(mood === 'wave' || mood === 'cheer') && (
          <g transform="translate(152, 134) rotate(-18)">
            <ellipse cx="0" cy="0" rx="14" ry="11" fill="#FDE68A" stroke="#F59E0B" strokeWidth="3" />
            <circle cx="-5" cy="-4" r="2.6" fill="#F59E0B" />
            <circle cx="0" cy="-6" r="2.6" fill="#F59E0B" />
            <circle cx="5" cy="-4" r="2.6" fill="#F59E0B" />
          </g>
        )}
      </svg>
    </div>
  );
};
