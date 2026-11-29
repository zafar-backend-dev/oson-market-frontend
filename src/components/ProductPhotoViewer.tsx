import { productImageUrl } from './SwipeableProductGallery';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import { resolveCatalogMediaUrl } from '../services/catalogApi';
import type { Language } from '../types/auth';
import type { CatalogProductImage } from '../types/catalog';
import './ProductPhotoViewer.css';

type Point = { x: number; y: number };
type View = Point & { scale: number };
const initialView: View = { x: 0, y: 0, scale: 1 };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const center = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function ProductPhotoViewer({ images, initialIndex, title, language, onClose, subscribeBack }: {
  images: CatalogProductImage[];
  initialIndex: number;
  title: string;
  language: Language;
  onClose: () => void;
  subscribeBack?: (close: () => void) => () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const activeThumbnail = useRef<HTMLButtonElement>(null);
  const points = useRef(new Map<number, Point>());
  const start = useRef<Point | undefined>(undefined);
  const pinched = useRef(false);
  const closing = useRef(false);
  const closeCallback = useRef(onClose);
  closeCallback.current = onClose;
  const view = useRef(initialView);
  const [transform, setTransform] = useState(initialView);
  const [index, setIndex] = useState(initialIndex);
  const [imageFailed, setImageFailed] = useState(false);
  const ru = language === 'ru';
  const image = images[index];
  const closeLabel = ru ? 'Закрыть просмотр' : 'Rasm ko‘rishni yopish';
  const previousLabel = ru ? 'Предыдущее фото' : 'Oldingi rasm';
  const nextLabel = ru ? 'Следующее фото' : 'Keyingi rasm';

  function update(next: View) {
    const bounds = stage.current?.getBoundingClientRect();
    const img = picture.current;
    const maxX = Math.max(0, ((img?.offsetWidth ?? 0) * next.scale - (bounds?.width ?? 0)) / 2);
    const maxY = Math.max(0, ((img?.offsetHeight ?? 0) * next.scale - (bounds?.height ?? 0)) / 2);
    const clamp = (position: number, limit: number) => Math.max(-limit, Math.min(limit, position));
    view.current = next.scale === 1 ? initialView
      : { scale: next.scale, x: clamp(next.x, maxX), y: clamp(next.y, maxY) };
    setTransform(view.current);
  }

  function zoom(scale: number, from?: Point, to = from) {
    const next = Math.max(1, Math.min(4, scale));
    const current = view.current;
    const bounds = stage.current?.getBoundingClientRect();
    const origin = bounds ? { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 } : { x: 0, y: 0 };
    const anchor = from ?? origin;
    const target = to ?? origin;
    const ratio = next / current.scale;
    update({
      scale: next,
      x: target.x - origin.x - (anchor.x - origin.x - current.x) * ratio,
      y: target.y - origin.y - (anchor.y - origin.y - current.y) * ratio,
    });
  }

  function select(next: number) {
    if (next < 0 || next >= images.length || next === index) return;
    update(initialView);
    setImageFailed(false);
    setIndex(next);
  }

  const dismiss = useRef(() => {});
  dismiss.current = () => {
    if (closing.current || !dialog.current) return;
    closing.current = true;
    const element = dialog.current;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = () => {
      element.close();
      closeCallback.current();
    };
    if (reducedMotion || !element.animate) finish();
    else void element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(finish, finish);
  };

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    const unsubscribe = subscribeBack?.(() => dismiss.current());
    return () => {
      unsubscribe?.();
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [subscribeBack]);

  useEffect(() => {
    activeThumbnail.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index]);

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const point = { x: event.clientX, y: event.clientY };
    if (points.current.size === 0) {
      start.current = point;
      pinched.current = false;
    } else pinched.current = true;
    points.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const last = points.current.get(event.pointerId);
    if (!last) return;
    const before = [...points.current.values()];
    const point = { x: event.clientX, y: event.clientY };
    points.current.set(event.pointerId, point);
    const after = [...points.current.values()];
    if (after.length === 2) {
      const previousDistance = distance(before[0], before[1]);
      if (previousDistance > 0) zoom(view.current.scale * distance(after[0], after[1]) / previousDistance,
        center(before[0], before[1]), center(after[0], after[1]));
    } else if (after.length === 1 && view.current.scale > 1) {
      update({ scale: view.current.scale, x: view.current.x + point.x - last.x, y: view.current.y + point.y - last.y });
    }
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!points.current.delete(event.pointerId) || points.current.size) return;
    if (start.current && !pinched.current && view.current.scale === 1) {
      const dx = event.clientX - start.current.x;
      const dy = event.clientY - start.current.y;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) select(index + (dx < 0 ? 1 : -1));
    }
  }

  return <dialog ref={dialog} className="product-photo-viewer" aria-label={title}
    onCancel={event => { event.preventDefault(); dismiss.current(); }}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); select(index - 1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); select(index + 1); }
    }}>
    <header className="product-photo-toolbar">
      <button type="button" aria-label={ru ? 'Уменьшить' : 'Kichraytirish'} disabled={transform.scale <= 1}
        onClick={() => zoom(view.current.scale - 0.5)}><Minus /></button>
      <button type="button" aria-label={ru ? 'Увеличить' : 'Kattalashtirish'} disabled={transform.scale >= 4 || imageFailed}
        onClick={() => zoom(view.current.scale + 0.5)}><Plus /></button>
      <button type="button" autoFocus aria-label={closeLabel} onClick={() => dismiss.current()}><X /></button>
    </header>
    <div ref={stage} className="product-photo-stage" onPointerDown={pointerDown} onPointerMove={pointerMove}
      onPointerUp={pointerUp} onPointerCancel={event => points.current.delete(event.pointerId)}
      onLostPointerCapture={event => points.current.delete(event.pointerId)}
      onDoubleClick={() => zoom(view.current.scale === 1 ? 2 : 1)}>
      {imageFailed
        ? <p role="status">{ru ? 'Не удалось загрузить фото' : 'Rasmni yuklab bo‘lmadi'}</p>
        : <div key={image?.id} className="product-photo-frame">
            <img ref={picture} src={resolveCatalogMediaUrl(image?.imageUrl) ?? undefined} alt={title} draggable={false}
              onError={() => setImageFailed(true)}
              style={{ transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})` }} />
          </div>}
    </div>
    {images.length > 1 && <>
      <button type="button" className="product-photo-prev" aria-label={previousLabel} disabled={index === 0}
        onClick={() => select(index - 1)}><ChevronLeft /></button>
      <button type="button" className="product-photo-next" aria-label={nextLabel} disabled={index === images.length - 1}
        onClick={() => select(index + 1)}><ChevronRight /></button>
    </>}
    <footer className="product-photo-footer">
      <span aria-live="polite">{index + 1}/{images.length}</span>
      <div className="product-photo-thumbnails">
        {images.map((item, i) => <button key={item.id} ref={i === index ? activeThumbnail : undefined}
          type="button" aria-current={i === index ? 'true' : undefined}
          aria-label={`${ru ? 'Фото' : 'Rasm'} ${i + 1}`} onClick={() => select(i)}>
          <img src={productImageUrl(item.imageUrl, 'card') ?? undefined} alt="" loading="lazy" />
        </button>)}
      </div>
    </footer>
  </dialog>;
}
