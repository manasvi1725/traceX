import React, { useState } from 'react';
import { ArtworkKey, EvidenceArtwork } from '@/components/evidence/EvidenceArtwork';
import {
  DetectiveMagnifier,
  PixelCassetteIcon,
  PixelCursorIcon,
  PixelFolderIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
  RedPushpin,
} from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { Clock, Camera, Paperclip, Sparkles } from 'lucide-react';

interface BoardCard {
  id: string;
  evidenceCode: string;
  title: string;
  caption: string;
  typeLabel: string;
  artwork: ArtworkKey;
  timestamp: string;
  summary: string;
  entities: string[];
  // Percentage coordinates on the 1200x760 board
  xPct: number;
  yPct: number;
  pinXPct: number;
  pinYPct: number;
  rotate: string;
  tapeStyle?: 'top' | 'corner';
}

interface BoardConnection {
  id: string;
  from: string;
  to: string;
  label: string;
  evidenceNote: string;
}

const BOARD_CARDS: BoardCard[] = [
  {
    id: 'suspect',
    evidenceCode: 'EV-101',
    title: 'Suspect Photo (CCTV-07)',
    caption: 'Unidentified subject — Gate 07',
    typeLabel: 'IMAGE / FACE',
    artwork: 'suspect',
    timestamp: '23:14:09',
    summary: 'Surveillance still capturing individual in dark cap near Restricted Zone 4B. Manual verification pending.',
    entities: ['UNIDENTIFIED-04', 'Pier 4 Warehouse'],
    xPct: 3,
    yPct: 6,
    pinXPct: 12,
    pinYPct: 7,
    rotate: '-4deg',
    tapeStyle: 'top',
  },
  {
    id: 'audio',
    evidenceCode: 'EV-102',
    title: 'Voicemail Intercept',
    caption: '"Meet at Pier 4 at 23:30..."',
    typeLabel: 'AUDIO / WAV',
    artwork: 'audio',
    timestamp: '22:51:12',
    summary: '47-second voicemail left on burner +1-555-0194 mentioning silver sedan and badge #884-K.',
    entities: ['+1-555-0194', 'Silver Sedan', 'Victor Mercer'],
    xPct: 28,
    yPct: 3,
    pinXPct: 36,
    pinYPct: 4,
    rotate: '2.5deg',
    tapeStyle: 'corner',
  },
  {
    id: 'call_log',
    evidenceCode: 'EV-104',
    title: 'Carrier Subpoena #449-B',
    caption: '5 calls on Pier4-Microcell',
    typeLabel: 'CALL LOG / CSV',
    artwork: 'call_log',
    timestamp: '23:04 – 00:08',
    summary: 'Telecom records showing 4m 09s call between +1-555-0194 and +1-555-0882 inside Pier 4 cell sector.',
    entities: ['+1-555-0194', '+1-555-0882', '+1-555-0147'],
    xPct: 55,
    yPct: 4,
    pinXPct: 63,
    pinYPct: 5,
    rotate: '-2deg',
  },
  {
    id: 'cctv',
    evidenceCode: 'EV-103',
    title: 'Dock Gate 03 Night CCTV',
    caption: 'Sedan parks by Bay B-12',
    typeLabel: 'VIDEO / MP4',
    artwork: 'cctv',
    timestamp: '23:28:41',
    summary: '2m 14s video showing silver sedan arrival and satchel exchange near Pier 4 side entrance.',
    entities: ['Silver Sedan (7TR-492)', 'Pier 4 Warehouse'],
    xPct: 79,
    yPct: 8,
    pinXPct: 87,
    pinYPct: 9,
    rotate: '4deg',
    tapeStyle: 'top',
  },
  {
    id: 'chat',
    evidenceCode: 'EV-105',
    title: 'Recovered Signal Thread',
    caption: 'Keycard #884-K cleared gate',
    typeLabel: 'CHAT / TXT',
    artwork: 'chat',
    timestamp: '23:12 – 23:41',
    summary: 'Messaging export between Victor Mercer (+1-555-0194) and Unknown-04 coordinating dock entry.',
    entities: ['Victor Mercer', 'Keycard #884-K', 'Dock 4'],
    xPct: 2,
    yPct: 44,
    pinXPct: 11,
    pinYPct: 45,
    rotate: '3deg',
  },
  {
    id: 'vehicle',
    evidenceCode: 'EV-106',
    title: 'ALPR Toll Capture',
    caption: 'Plate 7TR-492 northbound',
    typeLabel: 'VEHICLE / PNG',
    artwork: 'vehicle',
    timestamp: '23:54:12',
    summary: 'Automated license plate reader on Highway 99 confirmed silver sedan departing harbor district.',
    entities: ['Silver Sedan (7TR-492)', 'Julian Vance-Kerr'],
    xPct: 78,
    yPct: 45,
    pinXPct: 87,
    pinYPct: 46,
    rotate: '-3.5deg',
    tapeStyle: 'corner',
  },
  {
    id: 'location',
    evidenceCode: 'EV-107',
    title: 'Pier 4 Warehouse Survey',
    caption: '47.6062° N, 122.3321° W',
    typeLabel: 'LOCATION / JPG',
    artwork: 'location',
    timestamp: 'Site File',
    summary: 'Geotagged site photograph confirming line-of-sight between Gate 07 camera and Server Annex.',
    entities: ['Pier 4 Warehouse'],
    xPct: 7,
    yPct: 73,
    pinXPct: 16,
    pinYPct: 74,
    rotate: '-2.5deg',
    tapeStyle: 'top',
  },
  {
    id: 'newspaper',
    evidenceCode: 'EV-108',
    title: 'Harbor Chronicle Clipping',
    caption: '"Port Data Breach Leaves Terminal Dark"',
    typeLabel: 'PRESS / PDF',
    artwork: 'newspaper',
    timestamp: 'Nov 19 Edition',
    summary: 'Press archive corroborating midnight terminal outage and witness sighting of silver sedan.',
    entities: ['Pier 4 Terminal', 'Silver Sedan'],
    xPct: 37,
    yPct: 74,
    pinXPct: 47,
    pinYPct: 75,
    rotate: '1.5deg',
  },
  {
    id: 'folder',
    evidenceCode: 'EV-109',
    title: 'Case Dossier #TRX-001',
    caption: 'Badge #884-K Audit File',
    typeLabel: 'CASE FOLDER',
    artwork: 'folder',
    timestamp: '23:29:04',
    summary: 'Physical access audit tying missing badge #884-K (Nadia Kestrel) to the 23:29 server annex breach.',
    entities: ['Nadia Kestrel', 'Keycard #884-K'],
    xPct: 68,
    yPct: 73,
    pinXPct: 77,
    pinYPct: 74,
    rotate: '3.5deg',
  },
];

const BOARD_CONNECTIONS: BoardConnection[] = [
  {
    id: 'conn-1',
    from: 'suspect',
    to: 'audio',
    label: 'Same Time Window (23:14 ↔ 23:30)',
    evidenceNote: 'CCTV-07 sighting occurs 16 minutes prior to the Pier 4 rendezvous named in voicemail.',
  },
  {
    id: 'conn-2',
    from: 'audio',
    to: 'call_log',
    label: 'Shared Burner +1-555-0194',
    evidenceNote: 'Voicemail inbox +1-555-0194 matches all 5 subpoenaed carrier call records.',
  },
  {
    id: 'conn-3',
    from: 'call_log',
    to: 'cctv',
    label: 'Pier4-Microcell Ping ↔ Arrival',
    evidenceNote: '23:31 call occurs 2 minutes after Dock Gate 03 video shows sedan parking.',
  },
  {
    id: 'conn-4',
    from: 'suspect',
    to: 'chat',
    label: 'Possible Unknown-04 Match',
    evidenceNote: 'Encrypted chat sender Unknown-04 aligns with unidentified CCTV-07 figure.',
  },
  {
    id: 'conn-5',
    from: 'chat',
    to: 'location',
    label: 'Explicit Dock 4 Reference',
    evidenceNote: 'Signal message instructs waiting at Dock 4 beside Pier 4 Warehouse.',
  },
  {
    id: 'conn-6',
    from: 'cctv',
    to: 'vehicle',
    label: 'Silver Sedan Exit (7TR-492)',
    evidenceNote: 'Sedan leaves Gate 03 at 23:30 and hits Highway 99 ALPR toll at 23:54.',
  },
  {
    id: 'conn-7',
    from: 'vehicle',
    to: 'newspaper',
    label: 'Witness Sighting Match',
    evidenceNote: 'Harbor Chronicle press report independently cites departing silver sedan.',
  },
  {
    id: 'conn-8',
    from: 'chat',
    to: 'folder',
    label: 'Keycard #884-K @ 23:29:04',
    evidenceNote: 'Chat message "Keycard #884-K cleared gate" matches audit log within 4 seconds.',
  },
  {
    id: 'conn-9',
    from: 'location',
    to: 'newspaper',
    label: 'Breach Perimeter',
    evidenceNote: 'Site survey confirms Terminal B annex reported in morning press edition.',
  },
];

interface CrimeBoardProps {
  onStartInvestigating: () => void;
  onExplorePlatform: () => void;
}

export const CrimeBoard: React.FC<CrimeBoardProps> = ({
  onStartInvestigating,
  onExplorePlatform,
}) => {
  const [selectedCard, setSelectedCard] = useState<BoardCard | null>(null);
  const [activeConnection, setActiveConnection] = useState<BoardConnection | null>(
    BOARD_CONNECTIONS[1]
  );

  const highlightedCardIds = activeConnection
    ? new Set([activeConnection.from, activeConnection.to])
    : new Set<string>();

  const cardById = Object.fromEntries(BOARD_CARDS.map((c) => [c.id, c]));

  const getCategoryIcon = (artwork: ArtworkKey) => {
    switch (artwork) {
      case 'audio':
        return <PixelCassetteIcon size={16} />;
      case 'cctv':
        return <PixelMovieIcon size={16} />;
      case 'call_log':
      case 'chat':
        return <PixelPhoneIcon size={16} />;
      case 'newspaper':
        return <PixelNotepadIcon size={16} />;
      case 'folder':
        return <PixelFolderIcon size={16} />;
      default:
        return <PixelJpegIcon size={16} />;
    }
  };

  return (
    <section id="top" className="relative py-6 sm:py-10 px-3 sm:px-6">
      <div className="max-w-7xl mx-auto">
        {/* Investigator's green cutting-mat desk frame */}
        <div className="cutting-mat-surface p-2.5 sm:p-4 rounded-sm shadow-polaroid border-2 border-[#18254A]">
          {/* Paper corkboard sheet */}
          <div className="paper-texture relative border-2 border-[#C6C6C2] shadow-inner overflow-hidden">
            {/* Subtle top desk-bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#EAE3D2]/90 border-b border-[#C6C6C2]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#C9382B] text-[#FFFDF5] font-mono text-[11px] font-bold tracking-wider uppercase shadow-sm">
                  CASE #TRX-001
                </span>
                <span className="px-2 py-0.5 bg-[#18254A] text-[#FFFDF5] font-mono text-[11px] tracking-wider uppercase">
                  EVIDENCE FOUND: 9
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 bg-[#FFFDF5] border border-[#18254A] text-[#18254A] font-mono text-[11px] uppercase">
                  UNDER ANALYSIS
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-[#242424]">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#FCE8E6] border border-[#C9382B] text-[#C9382B] font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#C9382B] animate-pulse" />
                  CONNECTION DETECTED
                </span>
                <span className="hidden md:inline text-[#555551]">
                  Click any card or red string to inspect
                </span>
              </div>
            </div>

            {/* DESKTOP INTERACTIVE BULLETIN BOARD (lg+) */}
            <div className="hidden lg:block relative w-full h-[800px] select-none">
              {/* Decorative Desk Props (non-interactive for visual balance) */}
              <div className="absolute left-[22%] top-[33%] opacity-80 pointer-events-none rotate-[-14deg]">
                <Paperclip className="w-7 h-7 text-[#18254A]" />
              </div>
              <div className="absolute right-[23%] top-[32%] opacity-80 pointer-events-none rotate-[12deg]">
                <Clock className="w-8 h-8 text-[#18254A]" />
              </div>
              <div className="absolute left-[25%] bottom-[21%] opacity-85 pointer-events-none rotate-[-8deg]">
                <Camera className="w-8 h-8 text-[#243F88]" />
              </div>
              <div className="absolute right-[24%] bottom-[22%] opacity-90 pointer-events-none">
                <DetectiveMagnifier size={36} />
              </div>
              <div className="absolute left-[49%] top-[24%] pointer-events-none z-20">
                <PixelCursorIcon size={22} />
              </div>

              {/* Floating sticky-note investigation labels */}
              <div className="absolute left-[24%] top-[23%] z-10 -rotate-3 bg-[#FFF8C5] border border-[#D4B85A] px-2.5 py-1 shadow-sm pointer-events-none">
                <span className="font-hand text-base font-bold text-[#C9382B]">
                  23:29 Badge Overlap!
                </span>
              </div>
              <div className="absolute right-[22%] bottom-[28%] z-10 rotate-2 bg-[#FFFDF5] border border-[#18254A] px-2.5 py-1 shadow-sm pointer-events-none">
                <span className="font-mono text-[10px] font-bold text-[#18254A] uppercase">
                  ALPR MATCH: 7TR-492
                </span>
              </div>

              {/* SVG Red Strings Layer */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full z-10 pointer-events-none"
              >
                {BOARD_CONNECTIONS.map((conn) => {
                  const a = cardById[conn.from];
                  const b = cardById[conn.to];
                  if (!a || !b) return null;
                  const isActive = activeConnection?.id === conn.id;
                  return (
                    <g key={conn.id} className="pointer-events-auto cursor-pointer" onClick={() => setActiveConnection(conn)}>
                      {/* Invisible thicker hit area */}
                      <line
                        x1={a.pinXPct}
                        y1={a.pinYPct}
                        x2={b.pinXPct}
                        y2={b.pinYPct}
                        stroke="transparent"
                        strokeWidth="1.8"
                      />
                      {/* String shadow */}
                      <line
                        x1={a.pinXPct}
                        y1={a.pinYPct + 0.4}
                        x2={b.pinXPct}
                        y2={b.pinYPct + 0.4}
                        stroke="rgba(24, 37, 74, 0.18)"
                        strokeWidth={isActive ? '0.65' : '0.35'}
                      />
                      {/* Actual red yarn string */}
                      <line
                        x1={a.pinXPct}
                        y1={a.pinYPct}
                        x2={b.pinXPct}
                        y2={b.pinYPct}
                        stroke={isActive ? '#EA55B5' : '#C9382B'}
                        strokeWidth={isActive ? '0.52' : '0.32'}
                        strokeDasharray={isActive ? undefined : '0.9 0.25'}
                        className={isActive ? 'red-string-active' : ''}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Central Torn Grid-Notebook Card (Inspired by Reference 1) */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[430px] z-20">
                {/* Masking tape at top */}
                <div className="masking-tape w-28 h-6 mx-auto -mb-3 relative z-30 -rotate-1" />
                <div className="notebook-grid torn-edge-bottom border border-[#C6C6C2] shadow-polaroid px-7 pt-7 pb-9 text-center relative">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    <RedPushpin size={22} />
                    <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#243F88] font-bold">
                      Digital Forensics Wall
                    </span>
                    <RedPushpin size={22} />
                  </div>

                  <h1 className="font-serif font-extrabold text-5xl tracking-tight text-[#18254A]">
                    TRACE<span className="text-[#C9382B]">X</span>
                  </h1>
                  <p className="font-hand text-2xl text-[#C9382B] font-bold mt-1">
                    &ldquo;Every piece of evidence tells a story.&rdquo;
                  </p>
                  <p className="mt-3 text-sm text-[#242424] leading-relaxed">
                    Transform scattered digital evidence into connected intelligence. Analyse,
                    correlate, and uncover potential investigation leads with AI.
                  </p>

                  {/* Hero CTAs */}
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <RetroButton variant="danger" size="md" onClick={onStartInvestigating}>
                      START INVESTIGATING
                    </RetroButton>
                    <RetroButton variant="paper" size="md" onClick={onExplorePlatform}>
                      EXPLORE THE PLATFORM
                    </RetroButton>
                  </div>

                  {/* Active Connection Readout Strip */}
                  {activeConnection && (
                    <div className="mt-4 win95-inset bg-[#F3F0E8] px-3 py-2 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase text-[#C9382B] flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Active Red String Link
                        </span>
                        <span className="font-mono text-[10px] text-[#243F88]">
                          {cardById[activeConnection.from]?.evidenceCode} ↔{' '}
                          {cardById[activeConnection.to]?.evidenceCode}
                        </span>
                      </div>
                      <p className="font-mono text-xs font-semibold text-[#18254A] mt-0.5">
                        {activeConnection.label}
                      </p>
                      <p className="text-[11px] text-[#555551] mt-0.5 leading-snug">
                        {activeConnection.evidenceNote}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* 9 Evidence Cards around the center */}
              {BOARD_CARDS.map((card) => {
                const isHighlighted = highlightedCardIds.has(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setSelectedCard(card)}
                    style={{
                      left: `${card.xPct}%`,
                      top: `${card.yPct}%`,
                      transform: `rotate(${card.rotate})`,
                    }}
                    className={`group absolute w-[205px] bg-[#FFFDF5] p-2 pb-3 text-left shadow-polaroid border transition-all duration-200 hover:scale-105 hover:z-30 focus:outline-none ${
                      isHighlighted
                        ? 'z-20 ring-2 ring-[#C9382B] border-[#C9382B]'
                        : 'z-10 border-[#D8D1C0]'
                    }`}
                  >
                    {/* Masking tape or pushpin */}
                    {card.tapeStyle === 'top' && (
                      <div className="masking-tape w-16 h-4 mx-auto -mt-4 mb-1 rotate-1" />
                    )}
                    {card.tapeStyle === 'corner' && (
                      <div className="masking-tape w-12 h-3.5 absolute -top-2 right-2 rotate-12" />
                    )}
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 drop-shadow">
                      <RedPushpin size={24} />
                    </div>

                    {/* Top mini label */}
                    <div className="flex items-center justify-between gap-1 mb-1.5 pt-1">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#18254A]">
                        {getCategoryIcon(card.artwork)}
                        {card.evidenceCode}
                      </span>
                      <span className="font-mono text-[9px] px-1 bg-[#EAE3D2] text-[#242424] border border-[#C6C6C2]">
                        {card.timestamp}
                      </span>
                    </div>

                    {/* Visual Evidence Frame */}
                    <div className="w-full h-[108px] overflow-hidden border border-[#C6C6C2] bg-[#18254A]">
                      <EvidenceArtwork kind={card.artwork} />
                    </div>

                    {/* Polaroid Handwritten Caption */}
                    <p className="mt-2 font-serif text-xs font-bold text-[#18254A] truncate">
                      {card.title}
                    </p>
                    <p className="font-hand text-base text-[#242424] leading-tight truncate">
                      {card.caption}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* MOBILE & TABLET RESPONSIVE CRIME BOARD (< lg) */}
            <div className="lg:hidden p-4 sm:p-6 space-y-6">
              {/* Central Note Card */}
              <div className="notebook-grid border-2 border-[#18254A] shadow-polaroid p-5 text-center max-w-xl mx-auto">
                <span className="font-mono text-[11px] uppercase tracking-widest text-[#243F88] font-bold">
                  Digital Forensics Wall • CASE #TRX-001
                </span>
                <h1 className="font-serif font-extrabold text-4xl text-[#18254A] mt-1">
                  TRACE<span className="text-[#C9382B]">X</span>
                </h1>
                <p className="font-hand text-xl text-[#C9382B] font-bold mt-1">
                  &ldquo;Every piece of evidence tells a story.&rdquo;
                </p>
                <p className="mt-2 text-sm text-[#242424]">
                  Transform scattered digital evidence into connected intelligence. Analyse,
                  correlate, and uncover potential investigation leads with AI.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <RetroButton variant="danger" size="md" onClick={onStartInvestigating}>
                    START INVESTIGATING
                  </RetroButton>
                  <RetroButton variant="paper" size="md" onClick={onExplorePlatform}>
                    EXPLORE THE PLATFORM
                  </RetroButton>
                </div>
              </div>

              {/* Connection selector bar */}
              <div className="win95-panel p-3">
                <p className="font-mono text-xs font-bold text-[#18254A] mb-2">
                  RED STRING CONNECTIONS ({BOARD_CONNECTIONS.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {BOARD_CONNECTIONS.slice(0, 5).map((conn) => (
                    <button
                      key={conn.id}
                      type="button"
                      onClick={() => setActiveConnection(conn)}
                      className={`px-2 py-1 text-[11px] font-mono border ${
                        activeConnection?.id === conn.id
                          ? 'bg-[#C9382B] text-white border-[#7A1B13]'
                          : 'bg-[#FFFDF5] text-[#242424] border-[#868682]'
                      }`}
                    >
                      {cardById[conn.from]?.evidenceCode} ↔ {cardById[conn.to]?.evidenceCode}
                    </button>
                  ))}
                </div>
                {activeConnection && (
                  <p className="mt-2 text-xs font-mono text-[#242424]">
                    <strong className="text-[#C9382B]">{activeConnection.label}:</strong>{' '}
                    {activeConnection.evidenceNote}
                  </p>
                )}
              </div>

              {/* Staggered Polaroid Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {BOARD_CARDS.map((card, i) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setSelectedCard(card)}
                    className={`relative bg-[#FFFDF5] p-2.5 pb-3 text-left shadow-polaroid border transition-transform hover:scale-[1.02] ${
                      highlightedCardIds.has(card.id)
                        ? 'ring-2 ring-[#C9382B] border-[#C9382B]'
                        : 'border-[#D8D1C0]'
                    } ${i % 2 === 0 ? '-rotate-1' : 'rotate-1'}`}
                  >
                    <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                      <RedPushpin size={20} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#18254A] mb-1.5 pt-1">
                      <span className="font-bold">{card.evidenceCode}</span>
                      <span>{card.typeLabel}</span>
                    </div>
                    <div className="h-32 border border-[#C6C6C2] overflow-hidden">
                      <EvidenceArtwork kind={card.artwork} />
                    </div>
                    <p className="mt-2 font-serif text-sm font-bold text-[#18254A]">{card.title}</p>
                    <p className="font-hand text-base text-[#242424]">{card.caption}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Retro Evidence Preview Modal */}
      {selectedCard && (
        <div
          className="fixed inset-0 z-50 bg-[#18254A]/60 flex items-center justify-center p-4"
          onClick={() => setSelectedCard(null)}
        >
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <RetroWindow
              title={`Evidence Preview — ${selectedCard.evidenceCode} (${selectedCard.typeLabel})`}
              icon={getCategoryIcon(selectedCard.artwork)}
              onClose={() => setSelectedCard(null)}
              showMenuBar
              menuItems={['File', 'Inspect', 'Links', 'Help']}
              statusText={`Case #TRX-001 • Timestamp: ${selectedCard.timestamp}`}
            >
              <div className="space-y-3">
                <div className="h-48 border-2 border-[#18254A] overflow-hidden bg-[#18254A]">
                  <EvidenceArtwork kind={selectedCard.artwork} />
                </div>

                <div className="win95-inset p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif font-bold text-lg text-[#18254A]">
                      {selectedCard.title}
                    </h3>
                    <span className="px-2 py-0.5 bg-[#FCE8E6] border border-[#C9382B] font-mono text-[10px] font-bold text-[#C9382B]">
                      {selectedCard.evidenceCode}
                    </span>
                  </div>
                  <p className="text-sm text-[#242424]">{selectedCard.summary}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {selectedCard.entities.map((ent) => (
                      <span
                        key={ent}
                        className="px-2 py-0.5 bg-[#EAE3D2] border border-[#868682] font-mono text-[11px] text-[#18254A]"
                      >
                        {ent}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <RetroButton variant="default" size="sm" onClick={() => setSelectedCard(null)}>
                    Close Preview
                  </RetroButton>
                  <RetroButton
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setSelectedCard(null);
                      onStartInvestigating();
                    }}
                  >
                    Open Full Case →
                  </RetroButton>
                </div>
              </div>
            </RetroWindow>
          </div>
        </div>
      )}
    </section>
  );
};
