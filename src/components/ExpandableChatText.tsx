import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import type { Language } from '../types/auth';

export function ExpandableChatText({ text, language }: { text: string; language: Language }) {
  const id = useId();
  const content = useRef<HTMLParagraphElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [measure, setMeasure] = useState<{ full: number; preview: number }>();
  const long = measure !== undefined && measure.full > measure.preview + 1;
  const ru = language === 'ru';

  useLayoutEffect(() => {
    const paragraph = content.current;
    if (!paragraph) return;
    function measureText() {
      if (!paragraph || !paragraph.getClientRects().length) return;
      const full = paragraph.getBoundingClientRect().height;
      if (!full) return;
      const preview = Number.parseFloat(getComputedStyle(paragraph).lineHeight) * 5;
      setMeasure(previous => previous?.full === full && previous.preview === preview ? previous : { full, preview });
    }
    measureText();
    const observer = new ResizeObserver(measureText);
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, [text]);

  function keepToggleVisible() {
    const button = toggle.current;
    if (!button || document.activeElement !== button) return;
    const panel = button.closest('.overflow-y-auto');
    if (panel && button.getBoundingClientRect().bottom < panel.getBoundingClientRect().top) {
      button.scrollIntoView({ block: 'nearest' });
    }
  }

  return (
    <div className="min-w-0" style={{ colorScheme: 'light' }}>
      <div
        className="overflow-clip transition-[height] duration-200 ease-in-out motion-reduce:transition-none"
        style={{ height: measure ? (long && !expanded ? measure.preview : measure.full) : undefined }}
        onTransitionEnd={event => {
          if (event.target === event.currentTarget && event.propertyName === 'height' && !expanded) keepToggleVisible();
        }}
        onFocusCapture={event => {
          if (long && !expanded && event.target.getBoundingClientRect().bottom > event.currentTarget.getBoundingClientRect().bottom) {
            setExpanded(true);
          }
        }}
      >
        <MessageText id={id} text={text} content={content} />
      </div>
      {long && (
        <button
          type="button"
          ref={toggle}
          aria-controls={id}
          aria-expanded={expanded}
          className="mt-1 block min-h-8 rounded px-0.5 text-xs font-semibold text-emerald-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700"
          onClick={() => {
            setExpanded(!expanded);
            if (expanded && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
              requestAnimationFrame(keepToggleVisible);
            }
          }}
        >
          {expanded ? (ru ? 'Свернуть' : 'Qisqartirish') : (ru ? 'Подробнее' : 'Batafsil')}
        </button>
      )}
    </div>
  );
}

function MessageText({ text, id, content }: { text: string; id: string; content: RefObject<HTMLParagraphElement | null> }) {
  const parts = text.split(/((?:https?:\/\/|www\.)[^\s<>"']+|(?<![\w/])\/products\/[\w.-]+)/gi);
  const linkStyle = 'break-all font-medium text-green-800 underline underline-offset-2';
  return (
    <p id={id} ref={content} className="m-0 select-text whitespace-pre-wrap [overflow-wrap:anywhere]" style={{ lineHeight: 1.5 }}>
      {parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const value = part.replace(/[.,!?;:)\]}…]+$/u, '');
        const suffix = part.slice(value.length);
        let url: URL;
        try {
          url = new URL(/^www\./i.test(value) ? `https://${value}` : value, window.location.origin);
        } catch {
          return part;
        }
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return part;
        const productPath = url.pathname.startsWith('/products/') && (
          url.origin === window.location.origin || url.hostname === 'osonmarket24.uz'
          || url.hostname === 'www.osonmarket24.uz'
        );
        return (
          <span key={index}>
            {productPath
              ? <Link className={linkStyle} to={url.pathname + url.search + url.hash}>{value}</Link>
              : <a href={url.href} className={linkStyle} target="_blank" rel="noopener noreferrer"
                  onClick={event => {
                    if (!Capacitor.isNativePlatform()) return;
                    event.preventDefault();
                    void Browser.open({ url: url.href }).catch(() => window.open(url.href, '_blank', 'noopener'));
                  }}>{value}</a>}
            {suffix}
          </span>
        );
      })}
    </p>
  );
}

