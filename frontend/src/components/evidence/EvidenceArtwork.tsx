import React from 'react';

export type ArtworkKey =
  | 'suspect'
  | 'audio'
  | 'cctv'
  | 'call_log'
  | 'chat'
  | 'vehicle'
  | 'location'
  | 'newspaper'
  | 'folder';

interface EvidenceArtworkProps {
  kind: ArtworkKey;
  className?: string;
}

/**
 * Rich, forensic-grade inline SVG visuals for crime board evidence cards
 * and evidence detail previews so every card looks crisp offline.
 */
export const EvidenceArtwork: React.FC<EvidenceArtworkProps> = ({ kind, className = '' }) => {
  switch (kind) {
    case 'suspect':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Suspect surveillance photograph">
          <defs>
            <linearGradient id="suspBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1D263B" />
              <stop offset="100%" stopColor="#3B4258" />
            </linearGradient>
          </defs>
          <rect width="240" height="170" fill="url(#suspBg)" />
          {/* Height chart lines */}
          {[30, 55, 80, 105, 130, 155].map((y) => (
            <line key={y} x1="0" y1={y} x2="240" y2={y} stroke="#79C9C5" strokeOpacity="0.18" strokeWidth="1" />
          ))}
          <text x="10" y="34" fill="#79C9C5" fillOpacity="0.45" fontSize="8" fontFamily="monospace">6'0"</text>
          <text x="10" y="84" fill="#79C9C5" fillOpacity="0.45" fontSize="8" fontFamily="monospace">5'6"</text>
          {/* Coat & silhouette */}
          <path d="M58 170 C62 122 86 112 120 112 C154 112 178 122 182 170 Z" fill="#131722" />
          <path d="M98 112 L120 140 L142 112" fill="#2A3248" />
          {/* Head & cap */}
          <ellipse cx="120" cy="76" rx="25" ry="30" fill="#D2B79B" />
          <path d="M93 66 C95 44 145 44 147 66 Z" fill="#18254A" />
          <path d="M91 66 L157 69 L146 61 L94 61 Z" fill="#0F172E" />
          {/* Face shadow */}
          <rect x="102" y="72" width="36" height="9" fill="#18254A" fillOpacity="0.75" />
          {/* Detection bounding box */}
          <rect x="86" y="42" width="68" height="72" fill="none" stroke="#C9382B" strokeWidth="1.5" strokeDasharray="4 2" />
          <rect x="86" y="32" width="68" height="10" fill="#C9382B" />
          <text x="89" y="40" fill="#FFFDF5" fontSize="6.8" fontFamily="monospace">FACE_04 • UNVERIFIED</text>
          <text x="8" y="160" fill="#F5D547" fontSize="8" fontFamily="monospace">CAM-07 23:14:09</text>
        </svg>
      );

    case 'audio':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Audio recording spectrogram">
          <rect width="240" height="170" fill="#18254A" />
          <rect x="12" y="12" width="216" height="146" fill="#101833" stroke="#243F88" strokeWidth="1.5" />
          {/* Grid */}
          {[40, 70, 100, 130].map((y) => (
            <line key={y} x1="16" y1={y} x2="224" y2={y} stroke="#243F88" strokeOpacity="0.45" strokeDasharray="3 3" />
          ))}
          {/* Waveform bars */}
          {[
            16, 28, 42, 20, 52, 68, 34, 74, 62, 24, 48, 82, 58, 30, 44, 76, 64, 38, 22, 54, 70, 32, 18, 40,
          ].map((h, idx) => (
            <rect
              key={idx}
              x={22 + idx * 8.2}
              y={86 - h / 2}
              width="4.8"
              height={h}
              rx="1"
              fill={idx >= 10 && idx <= 15 ? '#EA55B5' : '#4CE07A'}
            />
          ))}
          <rect x="20" y="18" width="96" height="14" fill="#C9382B" />
          <text x="25" y="28" fill="#FFFDF5" fontSize="8" fontFamily="monospace">VOICEMAIL_02.WAV</text>
          <text x="148" y="28" fill="#79C9C5" fontSize="8" fontFamily="monospace">00:47 • 44.1kHz</text>
          <text x="20" y="148" fill="#FFFDF5" fontSize="7.5" fontFamily="monospace">"...pier 4 at 23:30, bring the drive..."</text>
        </svg>
      );

    case 'cctv':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="CCTV night surveillance frame">
          <rect width="240" height="170" fill="#1C2321" />
          {/* Street & pier buildings */}
          <rect x="0" y="110" width="240" height="60" fill="#2A332F" />
          <rect x="18" y="42" width="66" height="72" fill="#141918" />
          <rect x="148" y="34" width="76" height="80" fill="#121716" />
          {/* Streetlamp glow */}
          <circle cx="115" cy="36" r="24" fill="#F5D547" fillOpacity="0.16" />
          <line x1="115" y1="36" x2="115" y2="112" stroke="#5D6662" strokeWidth="3" />
          {/* Parked car outline */}
          <path d="M52 128 L66 112 L108 112 L124 126 L124 142 L48 142 Z" fill="#414C48" />
          <circle cx="67" cy="142" r="8" fill="#111" />
          <circle cx="107" cy="142" r="8" fill="#111" />
          {/* Figure walking */}
          <circle cx="158" cy="100" r="6" fill="#A5B0AC" />
          <path d="M150 108 L166 108 L169 138 L148 138 Z" fill="#8B9692" />
          {/* Scanlines */}
          {Array.from({ length: 17 }).map((_, i) => (
            <line key={i} x1="0" y1={i * 10} x2="240" y2={i * 10} stroke="#000" strokeOpacity="0.22" strokeWidth="1" />
          ))}
          {/* HUD */}
          <circle cx="18" cy="18" r="4" fill="#C9382B" />
          <text x="27" y="21" fill="#FFFDF5" fontSize="8" fontFamily="monospace">REC • HARBOR_GATE_03</text>
          <text x="12" y="160" fill="#4CE07A" fontSize="8" fontFamily="monospace">2026-11-18 23:28:41</text>
        </svg>
      );

    case 'call_log':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Telecom call log printout">
          <rect width="240" height="170" fill="#FFFDF5" />
          <rect x="0" y="0" width="240" height="24" fill="#18254A" />
          <text x="10" y="15" fill="#FFFDF5" fontSize="8.5" fontFamily="monospace" fontWeight="bold">CARRIER SUBPOENA LOG • #449-B</text>
          {/* Table rows */}
          {[
            ['23:04', '+1-555-0194', '→ 0147', '02m 18s'],
            ['23:19', '+1-555-0147', '→ 0194', '00m 44s'],
            ['23:31', '+1-555-0194', '→ 0882', '04m 09s'],
            ['23:47', '+1-555-0882', '→ 0194', '01m 12s'],
            ['00:08', '+1-555-0194', '→ 0147', '00m 31s'],
          ].map((row, idx) => (
            <g key={idx}>
              <rect
                x="8"
                y={34 + idx * 24}
                width="224"
                height="20"
                fill={idx === 2 ? '#FCE8E6' : idx % 2 === 0 ? '#F3F0E8' : '#FFFDF5'}
                stroke="#C6C6C2"
                strokeWidth="0.8"
              />
              <text x="14" y={47 + idx * 24} fill="#242424" fontSize="8" fontFamily="monospace">{row[0]}</text>
              <text x="50" y={47 + idx * 24} fill={idx === 2 ? '#C9382B' : '#18254A'} fontSize="8" fontFamily="monospace" fontWeight="bold">{row[1]}</text>
              <text x="128" y={47 + idx * 24} fill="#242424" fontSize="8" fontFamily="monospace">{row[2]}</text>
              <text x="182" y={47 + idx * 24} fill="#7136B8" fontSize="8" fontFamily="monospace">{row[3]}</text>
            </g>
          ))}
        </svg>
      );

    case 'chat':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Extracted chat transcript">
          <rect width="240" height="170" fill="#EAE3D2" />
          <rect x="8" y="8" width="224" height="22" fill="#243F88" />
          <text x="14" y="22" fill="#FFFDF5" fontSize="8" fontFamily="monospace">SIGNAL_EXPORT.TXT • +1-555-0194</text>
          {/* Message 1 */}
          <rect x="14" y="38" width="146" height="28" rx="4" fill="#FFFDF5" stroke="#18254A" strokeWidth="1" />
          <text x="20" y="50" fill="#18254A" fontSize="7.5" fontFamily="monospace" fontWeight="bold">V. Mercer (23:12):</text>
          <text x="20" y="61" fill="#242424" fontSize="7.5" fontFamily="monospace">Silver sedan parked by Dock 4</text>
          {/* Message 2 */}
          <rect x="78" y="74" width="148" height="28" rx="4" fill="#18254A" />
          <text x="84" y="86" fill="#79C9C5" fontSize="7.5" fontFamily="monospace" fontWeight="bold">Unknown-04 (23:15):</text>
          <text x="84" y="97" fill="#FFFDF5" fontSize="7.5" fontFamily="monospace">Wait for the cargo manifest.</text>
          {/* Message 3 */}
          <rect x="14" y="110" width="166" height="28" rx="4" fill="#FCE8E6" stroke="#C9382B" strokeWidth="1.2" />
          <text x="20" y="122" fill="#C9382B" fontSize="7.5" fontFamily="monospace" fontWeight="bold">FLAGGED KEYWORD • 23:29:</text>
          <text x="20" y="133" fill="#242424" fontSize="7.5" fontFamily="monospace">Keycard #884-K cleared gate.</text>
          <text x="14" y="156" fill="#7136B8" fontSize="7.5" fontFamily="monospace">3 ENTITIES EXTRACTED</text>
        </svg>
      );

    case 'vehicle':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Suspect vehicle photograph">
          <defs>
            <linearGradient id="skyVeh" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#354666" />
              <stop offset="100%" stopColor="#7C8594" />
            </linearGradient>
          </defs>
          <rect width="240" height="115" fill="url(#skyVeh)" />
          <rect x="0" y="115" width="240" height="55" fill="#2B2E33" />
          {/* Sedan body */}
          <path d="M35 125 L62 84 L152 82 L198 106 L208 128 L32 128 Z" fill="#C6C9CE" stroke="#18254A" strokeWidth="2" />
          <path d="M69 89 L146 87 L166 106 L62 106 Z" fill="#243F88" fillOpacity="0.7" />
          <circle cx="72" cy="130" r="17" fill="#1A1C1E" stroke="#555" strokeWidth="2" />
          <circle cx="72" cy="130" r="8" fill="#C6C6C2" />
          <circle cx="172" cy="130" r="17" fill="#1A1C1E" stroke="#555" strokeWidth="2" />
          <circle cx="172" cy="130" r="8" fill="#C6C6C2" />
          {/* License plate crop box */}
          <rect x="172" y="114" width="32" height="10" fill="#FFFDF5" stroke="#C9382B" strokeWidth="1.5" />
          <text x="174" y="121.5" fill="#18254A" fontSize="6.5" fontFamily="monospace" fontWeight="bold">7TR-492</text>
          <rect x="10" y="10" width="96" height="14" fill="#18254A" />
          <text x="14" y="20" fill="#FFFDF5" fontSize="7.5" fontFamily="monospace">ALPR • SILVER SEDAN</text>
        </svg>
      );

    case 'location':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Harbor Pier 4 location photo">
          <rect width="240" height="170" fill="#22354D" />
          {/* Warehouse silhouette */}
          <rect x="20" y="54" width="120" height="72" fill="#172334" stroke="#4D6687" strokeWidth="1" />
          <polygon points="15,54 80,26 145,54" fill="#1E2D42" />
          <rect x="52" y="84" width="34" height="42" fill="#F5D547" fillOpacity="0.28" />
          {/* Crane */}
          <line x1="175" y1="126" x2="175" y2="28" stroke="#C9382B" strokeWidth="3" />
          <line x1="145" y1="42" x2="225" y2="30" stroke="#C9382B" strokeWidth="2.5" />
          {/* Water reflection */}
          <rect x="0" y="126" width="240" height="44" fill="#121E2D" />
          <line x1="30" y1="140" x2="110" y2="140" stroke="#F5D547" strokeOpacity="0.4" strokeWidth="2" />
          <line x1="140" y1="152" x2="210" y2="152" stroke="#79C9C5" strokeOpacity="0.35" strokeWidth="1.5" />
          {/* GPS pin */}
          <circle cx="195" cy="96" r="9" fill="#C9382B" stroke="#FFFDF5" strokeWidth="1.5" />
          <text x="12" y="20" fill="#FFFDF5" fontSize="8" fontFamily="monospace">LOC: PIER 4 WAREHOUSE</text>
          <text x="12" y="160" fill="#79C9C5" fontSize="7.5" fontFamily="monospace">47.6062° N, 122.3321° W</text>
        </svg>
      );

    case 'newspaper':
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Newspaper clipping">
          <rect width="240" height="170" fill="#EFE9D8" />
          <line x1="12" y1="20" x2="228" y2="20" stroke="#242424" strokeWidth="2" />
          <text x="16" y="16" fill="#242424" fontSize="8" fontFamily="serif" fontWeight="bold">THE HARBOR CHRONICLE • NOV 19</text>
          <text x="14" y="42" fill="#18254A" fontSize="14" fontFamily="serif" fontWeight="bold">PORT DATA BREACH</text>
          <text x="14" y="57" fill="#C9382B" fontSize="11" fontFamily="serif" fontWeight="bold">LEAVES TERMINAL DARK</text>
          <line x1="14" y1="64" x2="226" y2="64" stroke="#868682" strokeWidth="1" />
          {/* Two columns */}
          <rect x="14" y="72" width="100" height="84" fill="#FFFDF5" stroke="#C6C6C2" />
          <text x="20" y="86" fill="#242424" fontSize="7" fontFamily="serif">Authorities confirmed a</text>
          <text x="20" y="97" fill="#242424" fontSize="7" fontFamily="serif">midnight breach at Pier 4</text>
          <text x="20" y="108" fill="#242424" fontSize="7" fontFamily="serif">involving an unlogged</text>
          <text x="20" y="119" fill="#C9382B" fontSize="7" fontFamily="serif" fontWeight="bold">silver sedan (7TR-492)</text>
          <text x="20" y="130" fill="#242424" fontSize="7" fontFamily="serif">and cloned keycard access.</text>
          {/* Right photo box */}
          <rect x="124" y="72" width="102" height="60" fill="#3B4258" />
          <rect x="134" y="84" width="82" height="36" fill="#18254A" />
          <text x="142" y="105" fill="#EAE3D2" fontSize="7" fontFamily="monospace">[ARCHIVE PHOTO]</text>
          <text x="124" y="146" fill="#242424" fontSize="6.8" fontFamily="serif">Fig 2. North gate terminal</text>
        </svg>
      );

    case 'folder':
    default:
      return (
        <svg viewBox="0 0 240 170" className={`w-full h-full ${className}`} aria-label="Investigation case folder">
          <rect width="240" height="170" fill="#EAE3D2" />
          <path d="M18 32 H92 L106 46 H222 V154 H18 Z" fill="#E3C88B" stroke="#8A6D3B" strokeWidth="1.5" />
          <rect x="26" y="54" width="188" height="90" fill="#FFFDF5" stroke="#C6C6C2" />
          <rect x="128" y="64" width="76" height="22" fill="none" stroke="#C9382B" strokeWidth="2" transform="rotate(-6 166 75)" />
          <text x="134" y="79" fill="#C9382B" fontSize="9" fontFamily="monospace" fontWeight="bold" transform="rotate(-6 166 75)">CONFIDENTIAL</text>
          <text x="36" y="74" fill="#18254A" fontSize="11" fontFamily="monospace" fontWeight="bold">CASE #TRX-001</text>
          <text x="36" y="92" fill="#242424" fontSize="8" fontFamily="monospace">OP: HARBOR SIGNAL</text>
          <text x="36" y="108" fill="#555" fontSize="7.5" fontFamily="monospace">EVIDENCE: 9 ITEMS</text>
          <text x="36" y="122" fill="#555" fontSize="7.5" fontFamily="monospace">SUSPECTS: 4 LINKED</text>
        </svg>
      );
  }
};
