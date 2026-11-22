import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { IconZoomIn, IconZoomOut } from '../../shared/ui/icons.tsx';
import { Spinner } from '../../shared/ui/Spinner.tsx';
import styles from './ImagePreviewDialog.module.css';

/** Zoom factors are relative to the "fit" size: `1` shows the whole image inside the viewer. */
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
/** Factor applied by the zoom buttons and keyboard shortcuts. */
const ZOOM_STEP = 1.5;
/** Zoom reached when the image is clicked while it fits. */
const CLICK_ZOOM = 2.5;
/** Pixels the pointer must travel before a press becomes a drag instead of a click. */
const DRAG_THRESHOLD = 4;

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Point of the viewer that must stay still while zooming, as viewport coordinates. */
interface ZoomAnchor {
  readonly clientX: number;
  readonly clientY: number;
}

/** Where the anchor was, so the scroll position can be restored after the zoom changes. */
interface PendingAnchor {
  /** Anchor position inside the visible area of the viewer. */
  readonly x: number;
  readonly y: number;
  /** Anchor position as a fraction of the image size. */
  readonly fx: number;
  readonly fy: number;
}

/** Props of {@link ZoomableImage}. */
export interface ZoomableImageProps {
  readonly src: string;
  readonly alt: string;
}

/**
 * Enlarged image of the preview dialog. It always fits the viewer at first, so the whole image
 * is visible, and it can be zoomed with the buttons, a click, Ctrl + wheel (or a trackpad pinch)
 * and the `+`, `-` and `0` keys. A zoomed image is panned by scrolling or by dragging it.
 * Re-mount it (with a `key`) for every image, so the zoom starts again from "fit".
 */
export function ZoomableImage({ src, alt }: ZoomableImageProps) {
  const { t, intl } = useTranslation();
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [natural, setNatural] = useState<Size | null>(null);
  const [viewport, setViewport] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [isDragging, setIsDragging] = useState(false);
  const pendingAnchorRef = useRef<PendingAnchor | null>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  // Track the available space, so the "fit" size follows window and dialog resizes. It measures
  // the outer viewer, whose size does not change when the scroll bars of a zoomed image appear.
  useLayoutEffect(() => {
    const element = viewportRef.current?.parentElement;
    if (!element) return;
    const update = () => setViewport({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Never enlarge beyond the real pixels at "fit"; zooming in is what enlarges the image.
  const fitScale = natural && viewport ? Math.min(viewport.width / natural.width, viewport.height / natural.height, 1) : null;
  const displayed =
    natural && fitScale !== null ? { width: natural.width * fitScale * zoom, height: natural.height * fitScale * zoom } : null;
  const isZoomed = zoom > MIN_ZOOM;
  const canZoom = isLoaded && displayed !== null;

  // Event listeners registered once read the latest zoom from here.
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const zoomTo = useCallback((next: number, anchor?: ZoomAnchor) => {
    const element = viewportRef.current;
    const image = imageRef.current;
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    if (!element || !image || clamped === zoomRef.current) return;
    const viewportBox = element.getBoundingClientRect();
    const imageBox = image.getBoundingClientRect();
    const clientX = anchor?.clientX ?? viewportBox.left + viewportBox.width / 2;
    const clientY = anchor?.clientY ?? viewportBox.top + viewportBox.height / 2;
    pendingAnchorRef.current = {
      x: clientX - viewportBox.left,
      y: clientY - viewportBox.top,
      fx: clamp01((clientX - imageBox.left) / imageBox.width),
      fy: clamp01((clientY - imageBox.top) / imageBox.height),
    };
    zoomRef.current = clamped;
    setZoom(clamped);
  }, []);

  // Keep the anchor point under the pointer (or the centre) after the image changes size.
  // It runs after every render, but only does work when `zoomTo` left a pending anchor.
  useLayoutEffect(() => {
    const anchor = pendingAnchorRef.current;
    const element = viewportRef.current;
    const image = imageRef.current;
    pendingAnchorRef.current = null;
    if (!anchor || !element || !image) return;
    const viewportBox = element.getBoundingClientRect();
    const imageBox = image.getBoundingClientRect();
    const imageLeft = imageBox.left - viewportBox.left + element.scrollLeft;
    const imageTop = imageBox.top - viewportBox.top + element.scrollTop;
    element.scrollLeft = imageLeft + anchor.fx * imageBox.width - anchor.x;
    element.scrollTop = imageTop + anchor.fy * imageBox.height - anchor.y;
  });

  // Ctrl + wheel (also sent by trackpad pinches). It needs a non-passive listener to stop the page zoom.
  useEffect(() => {
    const element = viewportRef.current;
    if (!element || !canZoom) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      zoomTo(zoomRef.current * Math.exp(-event.deltaY * 0.01), event);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [canZoom, zoomTo]);

  // Keyboard shortcuts, anywhere in the dialog except in form fields.
  useEffect(() => {
    const dialog = viewportRef.current?.closest('dialog');
    if (!dialog || !canZoom) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '+' || event.key === '=') zoomTo(zoomRef.current * ZOOM_STEP);
      else if (event.key === '-') zoomTo(zoomRef.current / ZOOM_STEP);
      else if (event.key === '0') zoomTo(MIN_ZOOM);
      else return;
      event.preventDefault();
    };
    dialog.addEventListener('keydown', onKeyDown);
    return () => dialog.removeEventListener('keydown', onKeyDown);
  }, [canZoom, zoomTo]);

  const onImageClick = (event: MouseEvent<HTMLImageElement>) => {
    if (!canZoom || suppressClickRef.current) return;
    if (isZoomed) zoomTo(MIN_ZOOM, event);
    else zoomTo(Math.max(CLICK_ZOOM, fitScale ? 1 / fitScale : CLICK_ZOOM), event);
  };

  // Drag to pan with the mouse. Touch screens pan natively by scrolling the viewer.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    suppressClickRef.current = false;
    const element = viewportRef.current;
    if (!element || !isZoomed || event.pointerType !== 'mouse' || event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop, moved: false };
    element.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const element = viewportRef.current;
    if (!drag || !element) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!drag.moved) setIsDragging(true);
    drag.moved = true;
    element.scrollLeft = drag.left - dx;
    element.scrollTop = drag.top - dy;
  };

  const onPointerEnd = () => {
    suppressClickRef.current = dragRef.current?.moved ?? false;
    dragRef.current = null;
    setIsDragging(false);
  };

  const percent = intl.formatNumber(zoom, { style: 'percent', maximumFractionDigits: 0 });

  return (
    <div className={styles.viewer}>
      <div
        ref={viewportRef}
        className={styles.viewport}
        data-zoomed={isZoomed}
        data-dragging={isDragging}
        tabIndex={isZoomed ? 0 : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {!isLoaded && (
          <span className={styles.loading}>
            <Spinner size={28} />
          </span>
        )}
        <img
          ref={imageRef}
          className={styles.image}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          draggable={false}
          data-loaded={isLoaded}
          data-zoomable={canZoom && !isZoomed}
          style={displayed ? { width: displayed.width, height: displayed.height } : undefined}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth > 0 && naturalHeight > 0) setNatural({ width: naturalWidth, height: naturalHeight });
            setIsLoaded(true);
          }}
          onError={() => setIsLoaded(true)}
          onClick={onImageClick}
        />
      </div>

      {canZoom && (
        <div className={styles.zoomControls} role="group" aria-label={t('preview.zoomLevel', { percent })}>
          <Button
            variant="ghost"
            size="sm"
            className={styles.onDark}
            icon={<IconZoomOut width={18} height={18} />}
            aria-label={t('preview.zoomOut')}
            title={t('preview.zoomOut')}
            disabled={zoom <= MIN_ZOOM}
            onClick={() => zoomTo(zoom / ZOOM_STEP)}
          />
          <Button
            variant="ghost"
            size="sm"
            className={`${styles.onDark} ${styles.zoomLevel}`}
            aria-label={t('preview.zoomReset')}
            title={t('preview.zoomReset')}
            disabled={!isZoomed}
            onClick={() => zoomTo(MIN_ZOOM)}
          >
            {percent}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={styles.onDark}
            icon={<IconZoomIn width={18} height={18} />}
            aria-label={t('preview.zoomIn')}
            title={t('preview.zoomIn')}
            disabled={zoom >= MAX_ZOOM}
            onClick={() => zoomTo(zoom * ZOOM_STEP)}
          />
        </div>
      )}
    </div>
  );
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
}
