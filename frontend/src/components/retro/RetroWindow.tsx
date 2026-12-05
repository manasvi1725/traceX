import React from 'react';
import { cn } from '@/lib/utils';

interface RetroWindowProps {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  titleBarVariant?: 'navy' | 'purple' | 'blue' | 'crimson';
  onClose?: () => void;
  showMenuBar?: boolean;
  menuItems?: string[];
  statusText?: string;
  rightHeaderSlot?: React.ReactNode;
}

const titleBarStyles: Record<NonNullable<RetroWindowProps['titleBarVariant']>, string> = {
  navy: 'bg-gradient-to-r from-[#18254A] to-[#243F88]',
  purple: 'bg-gradient-to-r from-[#53228F] to-[#7136B8]',
  blue: 'bg-gradient-to-r from-[#243F88] to-[#3B5BB5]',
  crimson: 'bg-gradient-to-r from-[#8D1E15] to-[#C9382B]',
};

export const RetroWindow: React.FC<RetroWindowProps> = ({
  title,
  icon,
  children,
  className,
  bodyClassName,
  titleBarVariant = 'navy',
  onClose,
  showMenuBar = false,
  menuItems = ['File', 'Edit', 'View', 'Help'],
  statusText,
  rightHeaderSlot,
}) => {
  return (
    <div
      className={cn(
        'win95-panel flex flex-col overflow-hidden text-[#242424] shadow-win95',
        className
      )}
    >
      {/* Title Bar */}
      <div
        className={cn(
          'flex items-center justify-between px-2 py-1.5 text-white select-none',
          titleBarStyles[titleBarVariant]
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="shrink-0 flex items-center">{icon}</span>}
          <span className="font-mono text-xs sm:text-sm font-semibold tracking-wide truncate">
            {title}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {rightHeaderSlot}
          <span
            className="win95-btn w-4 h-4 flex items-center justify-center text-[10px] font-bold text-[#242424] leading-none"
            aria-hidden="true"
          >
            _
          </span>
          <span
            className="win95-btn w-4 h-4 flex items-center justify-center text-[10px] font-bold text-[#242424] leading-none"
            aria-hidden="true"
          >
            □
          </span>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="win95-btn w-4 h-4 flex items-center justify-center text-[11px] font-bold text-[#242424] leading-none hover:bg-[#EA55B5] hover:text-white"
            >
              ×
            </button>
          ) : (
            <span
              className="win95-btn w-4 h-4 flex items-center justify-center text-[11px] font-bold text-[#242424] leading-none"
              aria-hidden="true"
            >
              ×
            </span>
          )}
        </div>
      </div>

      {/* Optional Classic Menu Bar */}
      {showMenuBar && (
        <div className="flex items-center gap-3 px-2.5 py-1 bg-[#E2E2DE] border-b border-[#868682] text-xs font-mono text-[#242424]">
          {menuItems.map((item) => (
            <span key={item} className="hover:bg-[#18254A] hover:text-white px-1.5 py-0.5 cursor-default">
              <span className="underline">{item[0]}</span>
              {item.slice(1)}
            </span>
          ))}
        </div>
      )}

      {/* Body */}
      <div className={cn('p-3 sm:p-4 flex-1', bodyClassName)}>{children}</div>

      {/* Optional Status Bar */}
      {statusText && (
        <div className="px-2.5 py-1 bg-[#C6C6C2] border-t border-[#868682] flex items-center justify-between text-[11px] font-mono text-[#242424]">
          <span className="win95-inset px-2 py-0.5 bg-[#E2E2DE] flex-1 truncate">
            {statusText}
          </span>
        </div>
      )}
    </div>
  );
};

interface RetroButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger' | 'purple' | 'paper';
  size?: 'sm' | 'md' | 'lg';
}

export const RetroButton: React.FC<RetroButtonProps> = ({
  variant = 'default',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const variantClasses: Record<NonNullable<RetroButtonProps['variant']>, string> = {
    default: 'win95-btn text-[#242424] hover:bg-[#D8D8D4]',
    primary:
      'bg-[#18254A] text-[#FFFDF5] border-2 border-[#18254A] shadow-[2px_2px_0_#C9382B] hover:bg-[#243F88] active:translate-x-[1px] active:translate-y-[1px]',
    danger:
      'bg-[#C9382B] text-[#FFFDF5] border-2 border-[#7A1B13] shadow-[2px_2px_0_#18254A] hover:bg-[#B22D21] active:translate-x-[1px] active:translate-y-[1px]',
    purple:
      'bg-[#7136B8] text-[#FFFDF5] border-2 border-[#3E186E] shadow-[2px_2px_0_#EA55B5] hover:bg-[#5E2A9D] active:translate-x-[1px] active:translate-y-[1px]',
    paper:
      'bg-[#FFFDF5] text-[#242424] border-2 border-[#18254A] shadow-[3px_3px_0_#18254A] hover:bg-[#F3F0E8] active:translate-x-[1px] active:translate-y-[1px]',
  };

  const sizeClasses: Record<NonNullable<RetroButtonProps['size']>, string> = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-4 py-2 text-xs sm:text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-mono font-semibold tracking-wide transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};
