import { useEffect, useRef, useState } from 'react';
import type { Attack, Startup } from '../types';
import CatSensei from './CatSensei';
import HpBar from './HpBar';

/**
 * Manga-style share card for one attack (PRD MVP: "Manga-style image of an
 * attack, with link"). Step 4: real attack/startup data and real share
 * URL; copy uses the clipboard when available, download is a generated
 * SVG (dependency-light) — PNG export is backlog.
 */

function shareUrl(startupId: string): string {
  const base = window.location.href.split('#')[0];
  return `${base}#/startup/${startupId}`;
}

export function shareText(attack: Attack, startup: Startup, url: string = shareUrl(startup.id)): string {
  return [
    `⚔️ ${startup.name} got roasted on Roast My Startup (${startup.hp} HP left)`,
    `🔥 The burn: ${attack.burn}`,
    `🎯 The real problem: ${attack.real_problem}`,
    `⚡ The power-up: ${attack.power_up}`,
    `— @${attack.sensei_handle} · ${url}`,
  ].join('\n');
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/…?$/, '…');
  }
  return lines;
}

/** Standalone SVG version of the card — what the download button saves. */
export function shareCardSvg(attack: Attack, startup: Startup, url: string = shareUrl(startup.id)): string {
  const sections: { title: string; body: string; fill: string }[] = [
    { title: 'THE BURN', body: attack.burn, fill: '#ffe3ef' },
    { title: 'THE REAL PROBLEM', body: attack.real_problem, fill: '#e3fbff' },
    { title: 'THE POWER-UP', body: attack.power_up, fill: '#fff3c4' },
  ];
  let y = 168;
  const blocks = sections
    .map((s) => {
      const lines = wrap(s.body, 52, 8);
      const height = 44 + lines.length * 24;
      const block = [
        `<rect x="36" y="${y}" width="728" height="${height}" rx="14" fill="${s.fill}" stroke="#14102e" stroke-width="4"/>`,
        `<text x="58" y="${y + 30}" font-family="Arial, sans-serif" font-size="17" font-weight="bold" fill="#14102e">${s.title}</text>`,
        ...lines.map(
          (line, i) =>
            `<text x="58" y="${y + 60 + i * 24}" font-family="Arial, sans-serif" font-size="19" fill="#1c1838">${escapeXml(line)}</text>`,
        ),
      ].join('');
      y += height + 18;
      return block;
    })
    .join('');
  const height = y + 78;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}" viewBox="0 0 800 ${height}">`,
    `<rect width="800" height="${height}" fill="#1d1747"/>`,
    `<rect x="14" y="14" width="772" height="${height - 28}" rx="20" fill="#fff7e6" stroke="#14102e" stroke-width="6"/>`,
    `<rect x="14" y="14" width="772" height="104" fill="#ff2e88"/>`,
    `<text x="40" y="66" font-family="Arial Black, Arial, sans-serif" font-size="40" fill="#ffffff">${escapeXml(startup.name)} — ROASTED</text>`,
    `<text x="40" y="98" font-family="Arial, sans-serif" font-size="19" font-weight="bold" fill="#ffffff">${startup.hp} HP left · attack by @${escapeXml(attack.sensei_handle)} </text>`,
    blocks,
    `<text x="40" y="${y + 34}" font-family="Arial Black, Arial, sans-serif" font-size="26" fill="#14102e">Roast My Startup by Zelo</text>`,
    `<text x="40" y="${y + 60}" font-family="Arial, sans-serif" font-size="16" fill="#4a4470">${escapeXml(url)}</text>`,
    `</svg>`,
  ].join('');
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function ShareCardModal({
  attack,
  startup,
  onClose,
}: {
  attack: Attack;
  startup: Startup;
  onClose: () => void;
}) {
  const [status, setStatus] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && modalRef.current) {
        // Keep Tab inside the dialog while it is open (aria-modal promise).
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const doCopy = async (kind: 'link' | 'text') => {
    const ok = await copyToClipboard(kind === 'link' ? shareUrl(startup.id) : shareText(attack, startup));
    setStatus(
      ok
        ? kind === 'link'
          ? 'Link copied.'
          : 'Share text copied.'
        : 'Copy failed in this browser — select the link text below and copy it manually.',
    );
  };

  const doDownload = () => {
    const blob = new Blob([shareCardSvg(attack, startup)], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roast-my-startup-${startup.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-attack.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus('SVG card downloaded. PNG export is in the backlog.');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-card-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="share-card-title" className="modal-title">Share this attack</h2>
          <button ref={closeRef} type="button" className="btn btn-secondary modal-close" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <article className="share-card" aria-label={`Share card: attack on ${startup.name} by @${attack.sensei_handle}`}>
          <header className="share-card-head">
            <CatSensei size={52} />
            <div>
              <p className="share-card-brand">Roast My <span>Startup</span></p>
              <p className="share-card-sub">{startup.name} — roasted ⚔️</p>
            </div>
            <span className="share-card-hp">{startup.hp} HP</span>
          </header>
          <div className="share-card-hpbar">
            <HpBar hp={startup.hp} />
          </div>
          <div className="field field-burn">
            <h4>🔥 The burn</h4>
            <p>{attack.burn}</p>
          </div>
          <div className="field field-problem">
            <h4>🎯 The real problem</h4>
            <p>{attack.real_problem}</p>
          </div>
          <div className="field field-powerup">
            <h4>⚡ The power-up</h4>
            <p>{attack.power_up}</p>
          </div>
          <footer className="share-card-foot">
            <span>🥋 @{attack.sensei_handle}</span>
            <span className="share-card-link">{shareUrl(startup.id)}</span>
          </footer>
        </article>

        <div className="share-actions">
          <button type="button" className="btn btn-primary" onClick={() => doCopy('link')}>
            🔗 Copy link
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => doCopy('text')}>
            📋 Copy share text
          </button>
          <button type="button" className="btn btn-secondary" onClick={doDownload}>
            ⬇ Download SVG card
          </button>
        </div>
        <p className="fine-note" aria-live="polite">
          {status || 'Copy the link or download the card — the link opens this startup in the arena.'}
        </p>
      </div>
    </div>
  );
}
