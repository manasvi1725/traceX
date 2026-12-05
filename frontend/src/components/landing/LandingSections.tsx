import React from 'react';
import {
  DetectiveMagnifier,
  PixelCassetteIcon,
  PixelFloppyIcon,
  PixelFolderIcon,
  PixelInfoIcon,
  PixelJpegIcon,
  PixelMonitorIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
  PixelWarningIcon,
  RedPushpin,
} from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';

interface LandingSectionsProps {
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'COLLECT',
    desc: 'Upload digital evidence from different sources — audio intercepts, CCTV frames, chat exports, and carrier logs.',
    icon: <PixelFolderIcon size={30} />,
    note: 'Multi-format intake',
  },
  {
    step: '02',
    title: 'ANALYSE',
    desc: 'AI extracts meaningful leads: transcripts, OCR text, detected objects, timestamps, and structured entity tags.',
    icon: <PixelMonitorIcon size={30} />,
    note: 'Lead extraction',
  },
  {
    step: '03',
    title: 'CORRELATE',
    desc: 'Connect people, phone numbers, locations, vehicles, and overlapping timestamps across separate files.',
    icon: <PixelPhoneIcon size={30} />,
    note: 'Cross-file matching',
  },
  {
    step: '04',
    title: 'INVESTIGATE',
    desc: 'Explore verified and unverified relationships through an interactive crime-board Knowledge Graph.',
    icon: <DetectiveMagnifier size={30} />,
    note: 'Human-verified graph',
  },
];

const CORE_FEATURES = [
  {
    title: 'Multi-Format Evidence Analysis',
    desc: 'Inspect audio, images, video frames, call logs, chat exports, and documents inside one unified forensic archive.',
    icon: <PixelFloppyIcon size={28} />,
    variant: 'navy' as const,
  },
  {
    title: 'AI-Powered Information Extraction',
    desc: 'Surface transcripts, OCR strings, timestamps, and candidate entities clearly marked for human review.',
    icon: <PixelMonitorIcon size={28} />,
    variant: 'purple' as const,
  },
  {
    title: 'Intelligent Evidence Correlation',
    desc: 'Detect shared burner numbers, recurring license plates, and overlapping time windows across independent files.',
    icon: <PixelPhoneIcon size={28} />,
    variant: 'crimson' as const,
  },
  {
    title: 'Dynamic Knowledge Graph',
    desc: 'Visualize suspects, vehicles, locations, and files on an interactive red-string graph that updates as new evidence arrives.',
    icon: <DetectiveMagnifier size={28} />,
    variant: 'navy' as const,
  },
  {
    title: 'Investigation Gap Detection',
    desc: 'Spot missing CCTV windows, unverified faces, and unresolved entity links before they stall a case.',
    icon: <PixelWarningIcon size={28} />,
    variant: 'purple' as const,
  },
  {
    title: 'Centralized Evidence Repository',
    desc: 'Organize active case files, filter by category, and trace every insight directly back to its source file.',
    icon: <PixelFolderIcon size={28} />,
    variant: 'blue' as const,
  },
];

const EVIDENCE_TYPES = [
  {
    name: 'Audio Recordings',
    formats: 'MP3 • WAV • OGG',
    detail: 'Speech-to-text transcripts, speaker segments & timestamp markers.',
    icon: <PixelCassetteIcon size={34} />,
  },
  {
    name: 'Images',
    formats: 'JPG • JPEG • PNG',
    detail: 'Object bounding checks, OCR text capture & manual face review.',
    icon: <PixelJpegIcon size={34} />,
  },
  {
    name: 'Videos',
    formats: 'MP4 • MOV',
    detail: 'Keyframe extraction, activity timestamps & vehicle tracking.',
    icon: <PixelMovieIcon size={34} />,
  },
  {
    name: 'Call Logs',
    formats: 'CSV • JSON',
    detail: 'Caller/receiver pairs, cell towers & call frequency bursts.',
    icon: <PixelPhoneIcon size={34} />,
  },
  {
    name: 'Text Messages & Chats',
    formats: 'TXT • JSON',
    detail: 'Participant mapping, keyword flags & message timelines.',
    icon: <PixelInfoIcon size={34} />,
  },
  {
    name: 'Documents',
    formats: 'PDF • TXT',
    detail: 'Audit log parsing, press excerpts & entity highlighting.',
    icon: <PixelNotepadIcon size={34} />,
  },
];

export const LandingSections: React.FC<LandingSectionsProps> = ({ onOpenAuth }) => {
  return (
    <div className="space-y-20 pb-16">
      {/* HOW IT WORKS */}
      <section id="how-it-works" className="pt-12 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-block px-3 py-1 bg-[#18254A] text-[#FFFDF5] font-mono text-xs uppercase tracking-widest mb-3">
            Investigation Workflow
          </span>
          <h2 className="font-serif font-extrabold text-3xl sm:text-4xl text-[#18254A]">
            How TraceX Connects the Dots
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[#555551]">
            From raw digital artifacts to verified investigative leads in four structured stages.
          </p>
        </div>

        <div className="relative">
          {/* Connecting red string line on desktop */}
          <div
            className="hidden lg:block absolute top-14 left-[10%] right-[10%] h-[3px] bg-[#C9382B] z-0"
            style={{ backgroundImage: 'repeating-linear-gradient(90deg, #C9382B 0 12px, transparent 12px 16px)' }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative z-10">
            {HOW_IT_WORKS.map((stage, idx) => (
              <div
                key={stage.step}
                className={`bg-[#FFFDF5] border-2 border-[#18254A] p-5 shadow-polaroid relative ${
                  idx % 2 === 0 ? '-rotate-1' : 'rotate-1'
                } hover:rotate-0 transition-transform`}
              >
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <RedPushpin size={24} />
                </div>

                <div className="flex items-center justify-between pt-2 mb-3">
                  <span className="font-pixel text-3xl text-[#C9382B] leading-none">
                    {stage.step}
                  </span>
                  <div className="win95-panel p-1.5">{stage.icon}</div>
                </div>

                <h3 className="font-mono font-bold text-base text-[#18254A] tracking-wider">
                  {stage.step} — {stage.title}
                </h3>
                <p className="mt-2 text-sm text-[#242424] leading-relaxed">{stage.desc}</p>
                <p className="mt-3 font-hand text-lg text-[#243F88] font-bold">{stage.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CORE FEATURES */}
      <section id="features" className="px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-block px-3 py-1 bg-[#C9382B] text-[#FFFDF5] font-mono text-xs uppercase tracking-widest mb-2">
              System Capabilities
            </span>
            <h2 className="font-serif font-extrabold text-3xl sm:text-4xl text-[#18254A]">
              Core Forensics Modules
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#555551]">
            Built with vintage OS clarity and modern investigation rigor — every AI lead stays
            transparent and human-verifiable.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {CORE_FEATURES.map((feat) => (
            <RetroWindow
              key={feat.title}
              title={feat.title}
              icon={feat.icon}
              titleBarVariant={feat.variant}
              className="h-full"
              bodyClassName="bg-[#FFFDF5] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <div className="win95-panel p-2.5 shrink-0">{feat.icon}</div>
                  <h3 className="font-serif font-bold text-lg text-[#18254A] leading-snug">
                    {feat.title}
                  </h3>
                </div>
                <p className="text-sm text-[#242424] leading-relaxed">{feat.desc}</p>
              </div>
              <div className="mt-4 pt-2 border-t border-dashed border-[#C6C6C2] flex items-center justify-between text-[11px] font-mono text-[#555551]">
                <span>MODULE READY</span>
                <span className="text-[#243F88] font-semibold">TRACE-X OS</span>
              </div>
            </RetroWindow>
          ))}
        </div>
      </section>

      {/* SUPPORTED EVIDENCE TYPES */}
      <section className="px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="bg-[#EAE3D2] border-2 border-[#18254A] p-6 sm:p-10 shadow-polaroid relative">
          <div className="masking-tape w-32 h-5 mx-auto -mt-9 mb-5" />
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="font-serif font-extrabold text-2xl sm:text-3xl text-[#18254A]">
              Supported Digital Evidence Formats
            </h2>
            <p className="mt-2 text-sm text-[#242424]">
              Every file enters the repository as a structured evidence card with traceable metadata.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {EVIDENCE_TYPES.map((item) => (
              <div
                key={item.name}
                className="bg-[#FFFDF5] border border-[#868682] p-4 flex items-start gap-3.5 shadow-sm hover:border-[#C9382B] transition-colors"
              >
                <div className="win95-panel p-2 shrink-0">{item.icon}</div>
                <div>
                  <h3 className="font-serif font-bold text-base text-[#18254A]">{item.name}</h3>
                  <span className="inline-block my-1 px-1.5 py-0.5 bg-[#18254A] text-[#FFFDF5] font-mono text-[10px]">
                    {item.formats}
                  </span>
                  <p className="text-xs text-[#555551] leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT & RESPONSIBLE FORENSICS */}
      <section id="about" className="px-4 sm:px-6 max-w-5xl mx-auto">
        <RetroWindow
          title="README.TXT — About TraceX & Responsible AI Policy"
          icon={<PixelNotepadIcon size={16} />}
          titleBarVariant="navy"
          showMenuBar
          menuItems={['File', 'Policy', 'Architecture', 'Help']}
          statusText="Human-in-the-loop verification enforced across all suspect & graph modules"
        >
          <div className="bg-[#FFFDF5] win95-inset p-5 sm:p-6 grid md:grid-cols-3 gap-6 items-center">
            <div className="md:col-span-2 space-y-3">
              <h2 className="font-serif font-extrabold text-2xl text-[#18254A]">
                Built for Real-World Investigative Clarity
              </h2>
              <p className="text-sm text-[#242424] leading-relaxed">
                TraceX combines the tactile intuition of a detective&apos;s physical evidence wall with
                the structured discipline of a vintage forensics workstation. AI assists with triage,
                transcription, and cross-file correlation — while investigators retain full authority
                over identity verification and case conclusions.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="px-2.5 py-1 bg-[#FCE8E6] border border-[#C9382B] font-mono text-xs text-[#C9382B] font-semibold">
                  No Auto-Identification of Faces
                </span>
                <span className="px-2.5 py-1 bg-[#EAE3D2] border border-[#18254A] font-mono text-xs text-[#18254A] font-semibold">
                  Source-Linked Graph Edges
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <RetroButton variant="danger" size="md" onClick={() => onOpenAuth('signup')}>
                Create Investigator Account
              </RetroButton>
              <RetroButton variant="default" size="md" onClick={() => onOpenAuth('login')}>
                Sign In to Existing Case
              </RetroButton>
            </div>
          </div>
        </RetroWindow>
      </section>

      {/* FOOTER */}
      <footer className="border-t-2 border-[#18254A] bg-[#18254A] text-[#FFFDF5] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-2.5">
            <div className="flex items-center gap-2">
              <DetectiveMagnifier size={22} />
              <span className="font-serif font-extrabold text-2xl tracking-tight">
                TRACE<span className="text-[#EA55B5]">X</span>
              </span>
            </div>
            <p className="text-sm text-[#E2E2DE] max-w-md leading-relaxed">
              AI-Powered Digital Evidence Intelligence Platform. Unifying scattered files, call
              records, chats, and media into a transparent investigation board.
            </p>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#EA55B5] mb-3">
              Navigation
            </h4>
            <ul className="space-y-1.5 text-sm font-mono text-[#E2E2DE]">
              <li><a href="#top" className="hover:text-white">Home</a></li>
              <li><a href="#how-it-works" className="hover:text-white">How It Works</a></li>
              <li><a href="#features" className="hover:text-white">Features</a></li>
              <li><a href="#about" className="hover:text-white">About</a></li>
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#EA55B5] mb-3">
              Contact & Archive
            </h4>
            <p className="text-xs font-mono text-[#E2E2DE]">forensics-desk@tracex.local</p>
            <p className="text-xs font-mono text-[#C6C6C2] mt-1">Hackathon Prototype Build • v2.4</p>
            <p className="text-xs font-mono text-[#C6C6C2] mt-4">
              © 2026 TraceX Intelligence. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
