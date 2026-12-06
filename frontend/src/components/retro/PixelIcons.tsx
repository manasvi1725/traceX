import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

/** 3D Red Pushpin matching crime bulletin board references */
export const RedPushpin: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <ellipse cx="17" cy="28" rx="6" ry="2.2" fill="rgba(0,0,0,0.22)" />
    <path d="M16 18L15 28L17 28L16 18Z" fill="#7D8590" />
    <ellipse cx="16" cy="14" rx="8.5" ry="5" fill="#9E261B" />
    <ellipse cx="15.5" cy="13" rx="8" ry="4.5" fill="#C9382B" />
    <rect x="12" y="6" width="7" height="7" rx="1.5" fill="#B52B1F" />
    <ellipse cx="15.5" cy="6" rx="6.5" ry="3.6" fill="#E34B3E" />
    <ellipse cx="13.5" cy="5.2" rx="2.3" ry="1.1" fill="#FFB3AC" opacity="0.75" />
  </svg>
);

/** Classic Windows 95 Yellow Pixel Folder (Reference 4) */
export const PixelFolderIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <path d="M2 5H9L11 7H21V19H2V5Z" fill="#E8C84A" stroke="#242424" strokeWidth="1.5" />
    <path d="M3 8H22V19H3V8Z" fill="#F8DF72" stroke="#242424" strokeWidth="1.5" />
    <rect x="4" y="9" width="16" height="1.5" fill="#FFF7C2" />
  </svg>
);

/** Classic Blue Floppy Disk Icon (Reference 4) */
export const PixelFloppyIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <path d="M3 3H18L21 6V21H3V3Z" fill="#243F88" stroke="#18254A" strokeWidth="1.5" />
    <rect x="6" y="3" width="9" height="6" fill="#E2E2DE" stroke="#18254A" strokeWidth="1" />
    <rect x="11" y="4" width="2.5" height="4" fill="#C9382B" />
    <rect x="5.5" y="12" width="13" height="8" fill="#FFFDF5" stroke="#18254A" strokeWidth="1" />
    <line x1="7.5" y1="15" x2="16.5" y2="15" stroke="#868682" strokeWidth="1.2" />
    <line x1="7.5" y1="17.5" x2="14" y2="17.5" stroke="#868682" strokeWidth="1.2" />
  </svg>
);

/** Pixel Cassette Tape Icon (Reference 5 - Audio) */
export const PixelCassetteIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <rect x="2" y="5" width="20" height="14" rx="1" fill="#3B3B38" stroke="#18254A" strokeWidth="1.5" />
    <rect x="4" y="7" width="16" height="7" fill="#FFFDF5" />
    <rect x="4" y="7" width="16" height="2" fill="#C9382B" />
    <circle cx="8" cy="11.5" r="1.8" fill="#242424" />
    <circle cx="16" cy="11.5" r="1.8" fill="#242424" />
    <rect x="9.8" y="10.8" width="4.4" height="1.4" fill="#868682" />
    <path d="M6 19L7.5 16H16.5L18 19H6Z" fill="#868682" />
  </svg>
);

/** Pixel CRT Monitor with Green Waveform (Reference 5) */
export const PixelMonitorIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <rect x="3" y="3" width="18" height="13" fill="#C6C6C2" stroke="#242424" strokeWidth="1.5" />
    <rect x="5" y="5" width="14" height="9" fill="#18254A" />
    <polyline points="6,10 8.5,10 10,6.5 12,12.5 13.5,8.5 15,10 18,10" stroke="#4CE07A" strokeWidth="1.5" fill="none" />
    <rect x="8" y="16" width="8" height="2" fill="#868682" />
    <rect x="5" y="18" width="14" height="3" fill="#C6C6C2" stroke="#242424" strokeWidth="1.5" />
  </svg>
);

/** Pixel MOVIE Film Reel Icon (Reference 5 - Video) */
export const PixelMovieIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <rect x="3" y="3" width="18" height="18" fill="#242424" stroke="#18254A" strokeWidth="1.2" />
    <rect x="4" y="5" width="2" height="2" fill="#FFFDF5" />
    <rect x="4" y="9" width="2" height="2" fill="#FFFDF5" />
    <rect x="4" y="13" width="2" height="2" fill="#FFFDF5" />
    <rect x="18" y="5" width="2" height="2" fill="#FFFDF5" />
    <rect x="18" y="9" width="2" height="2" fill="#FFFDF5" />
    <rect x="18" y="13" width="2" height="2" fill="#FFFDF5" />
    <circle cx="12" cy="10" r="4.5" fill="#7136B8" stroke="#FFFDF5" strokeWidth="1" />
    <polygon points="11,8 14.5,10 11,12" fill="#FFFDF5" />
    <rect x="4" y="16.5" width="16" height="3.5" fill="#C9382B" />
  </svg>
);

/** Pixel JPEG Eye File Icon (Reference 5 - Images) */
export const PixelJpegIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <path d="M5 2H15L19 6V22H5V2Z" fill="#FFFDF5" stroke="#242424" strokeWidth="1.5" />
    <path d="M15 2V6H19" fill="#C6C6C2" stroke="#242424" strokeWidth="1.2" />
    <rect x="3" y="5" width="13" height="5" fill="#18254A" />
    <text x="4.5" y="9" fill="#FFFDF5" fontSize="4.2" fontFamily="monospace" fontWeight="bold">JPEG</text>
    <path d="M7 15.5C8.5 13 15.5 13 17 15.5C15.5 18 8.5 18 7 15.5Z" fill="#C6C6C2" stroke="#242424" strokeWidth="1.2" />
    <circle cx="12" cy="15.5" r="1.8" fill="#243F88" />
  </svg>
);

/** Pixel Notepad Document Icon (Reference 4 & 5 - Documents) */
export const PixelNotepadIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <rect x="4" y="4" width="15" height="17" fill="#FFFDF5" stroke="#242424" strokeWidth="1.5" />
    <path d="M6 3L17 3L19 7L4 7L6 3Z" fill="#79C9C5" stroke="#242424" strokeWidth="1.2" />
    <line x1="7" y1="11" x2="16" y2="11" stroke="#242424" strokeWidth="1.3" />
    <line x1="7" y1="14" x2="16" y2="14" stroke="#242424" strokeWidth="1.3" />
    <line x1="7" y1="17" x2="13" y2="17" stroke="#868682" strokeWidth="1.3" />
  </svg>
);

/** Retro Flip Phone Icon (Reference 5 - Chats & Call Logs) */
export const PixelPhoneIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} shapeRendering="crispEdges">
    <rect x="7" y="2" width="10" height="10" rx="1.5" fill="#C6C6C2" stroke="#242424" strokeWidth="1.4" />
    <rect x="9" y="4" width="6" height="6" fill="#243F88" />
    <rect x="10" y="5" width="4" height="1.5" fill="#79C9C5" />
    <rect x="6.5" y="12" width="11" height="10" rx="1.5" fill="#E2E2DE" stroke="#242424" strokeWidth="1.4" />
    <rect x="8.5" y="14" width="2" height="1.5" fill="#242424" />
    <rect x="11" y="14" width="2" height="1.5" fill="#242424" />
    <rect x="13.5" y="14" width="2" height="1.5" fill="#242424" />
    <rect x="8.5" y="16.5" width="2" height="1.5" fill="#242424" />
    <rect x="11" y="16.5" width="2" height="1.5" fill="#242424" />
    <rect x="13.5" y="16.5" width="2" height="1.5" fill="#242424" />
    <rect x="10" y="19" width="4" height="1.5" fill="#C9382B" />
  </svg>
);

/** Classic Windows 95 Warning Triangle (Reference 4) */
export const PixelWarningIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <polygon points="12,2 22,20 2,20" fill="#F5D547" stroke="#242424" strokeWidth="1.8" strokeLinejoin="round" />
    <rect x="11" y="8" width="2" height="6.5" fill="#242424" />
    <rect x="11" y="16" width="2" height="2" fill="#242424" />
  </svg>
);

/** Classic Windows 95 Info Speech Bubble (Reference 4) */
export const PixelInfoIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <path d="M3 11C3 6.5 7 3 12 3C17 3 21 6.5 21 11C21 15.5 17 19 12 19C10.5 19 9 18.7 7.8 18L4 20.5L5.2 16.4C3.8 14.9 3 13.1 3 11Z" fill="#FFFDF5" stroke="#242424" strokeWidth="1.6" />
    <circle cx="12" cy="7.5" r="1.4" fill="#243F88" />
    <rect x="10.8" y="10.5" width="2.4" height="5.5" fill="#243F88" />
  </svg>
);

/** Detective Magnifying Glass (Reference 2 & 5) */
export const DetectiveMagnifier: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <circle cx="10.5" cy="10.5" r="6.5" fill="#FFFDF5" fillOpacity="0.65" stroke="#18254A" strokeWidth="2.2" />
    <circle cx="10.5" cy="10.5" r="4.5" stroke="#C6C6C2" strokeWidth="1" />
    <path d="M8 8.5C9 7.3 10.5 7 11.8 7.5" stroke="#243F88" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="15.3" y1="15.3" x2="21" y2="21" stroke="#4B2E1E" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

/** Pixel Pointer Arrow Cursor (Reference 4 & 5) */
export const PixelCursorIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} shapeRendering="crispEdges">
    <polygon points="3,2 3,16 7,12.5 10,18 12.2,16.8 9.2,11.5 14,11.5" fill="#FFFDF5" stroke="#18254A" strokeWidth="1.6" />
  </svg>
);

/** Classic Windows 4-pane Start Flag */
export const PixelStartFlag: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={className} shapeRendering="crispEdges">
    <rect x="2" y="3" width="6" height="5" fill="#C9382B" />
    <rect x="9" y="2" width="6" height="5" fill="#4CE07A" />
    <rect x="2" y="9" width="6" height="5" fill="#243F88" />
    <rect x="9" y="8" width="6" height="5" fill="#F5D547" />
  </svg>
);
