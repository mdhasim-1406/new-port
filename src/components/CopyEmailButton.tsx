import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export interface CopyEmailButtonProps {
  email: string;
  variant?: 'default' | 'primary';
  className?: string;
}

function fallbackCopyText(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

export function CopyEmailButton({ email, variant = 'default', className = '' }: CopyEmailButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    let ok = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(email);
        ok = true;
      } else {
        ok = fallbackCopyText(email);
      }
    } catch {
      ok = fallbackCopyText(email);
    }

    if (ok) {
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 2200);
    }
  };

  const baseStyles =
    variant === 'primary'
      ? 'border border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:border-[var(--signal-accent)] hover:bg-[var(--signal-accent)]'
      : 'border border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]';

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      className={`inline-flex cursor-pointer items-center gap-2 px-4 py-2.5 min-h-11 rounded-full font-mono text-[11px] uppercase tracking-[0.12em] transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)] ${baseStyles} ${className}`}
    >
      {copied ? (
        <>
          <span>Copied ✓</span>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </>
      ) : (
        <>
          <span>Copy email</span>
          <Copy className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
        </>
      )}
    </button>
  );
}
