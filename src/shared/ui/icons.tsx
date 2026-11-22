import type { ReactNode, SVGProps } from 'react';

/** Props shared by every icon. Icons are decorative: label the control that contains them. */
type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

/** Common frame: 24×24 grid with 2 px strokes that follow the current text colour. */
function Icon({ children, ...props }: IconProps & { readonly children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Check mark (selected state). */
export function IconCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  );
}

/** Two diagonal arrows (enlarge a preview). */
export function IconEnlarge(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </Icon>
  );
}

/** Box with an outgoing arrow (open in a new tab). */
export function IconOpen(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 4h7v7M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Icon>
  );
}

/** Chain links (copy a link). */
export function IconLink(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </Icon>
  );
}

/** Arrow into a tray (download). */
export function IconDownload(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
    </Icon>
  );
}

/** Cross (close or dismiss). */
export function IconClose(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  );
}

/** Chevron pointing left (previous). */
export function IconChevronLeft(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15 5l-7 7 7 7" />
    </Icon>
  );
}

/** Chevron pointing right (next). */
export function IconChevronRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 5l7 7-7 7" />
    </Icon>
  );
}

/** Globe (language). */
export function IconGlobe(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5s1.2-6.2 3.6-8.5z" />
    </Icon>
  );
}

/** Product mark: a framed picture with a download badge, drawn with theme colours. */
export function AppMark(props: IconProps) {
  return (
    <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true" focusable="false" {...props}>
      <rect x="4" y="8" width="56" height="44" rx="10" fill="var(--color-accent)" />
      <path d="M14 42l11-13 8 9 6-7 11 11z" fill="var(--color-accent-ink)" opacity="0.92" />
      <circle cx="44" cy="22" r="5" fill="var(--color-accent-ink)" opacity="0.92" />
      <circle cx="48" cy="48" r="13" fill="var(--color-ink)" />
      <path
        d="M48 40v13m0 0l-5-5m5 5l5-5"
        stroke="var(--color-canvas)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

/** Magnifying glass with a plus sign (zoom in). */
export function IconZoomIn(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2M11 8.5v5M8.5 11h5" />
    </Icon>
  );
}

/** Magnifying glass with a minus sign (zoom out). */
export function IconZoomOut(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2M8.5 11h5" />
    </Icon>
  );
}

/** Two equal overlapping frames (identical copies). */
export function IconCopies(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </Icon>
  );
}

/** A large frame and a small one (copies at a lower resolution). */
export function IconCopiesSmaller(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="9" y="3" width="12" height="12" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <path d="M9.5 14.5l2-2" />
    </Icon>
  );
}

/** Sliders (preferences). */
export function IconSettings(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </Icon>
  );
}

/** Chevron pointing down (an unfolded section). */
export function IconChevronDown(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 9l7 7 7-7" />
    </Icon>
  );
}

/** Arrow leaving a box (share a link). */
export function IconShare(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3v12M7 8l5-5 5 5" />
      <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </Icon>
  );
}

/** Two panels side by side (compare). */
export function IconCompare(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="5" width="7.5" height="14" rx="1.5" />
      <rect x="13.5" y="5" width="7.5" height="14" rx="1.5" />
    </Icon>
  );
}

/** List with bullets (index of sections). */
export function IconList(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="3" />
    </Icon>
  );
}

/** Horizontal line (a group partly selected). */
export function IconMinus(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 12h12" />
    </Icon>
  );
}

/** Clock with a backwards arrow (an archived version of a page). */
export function IconHistory(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3 4v4h4" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}
