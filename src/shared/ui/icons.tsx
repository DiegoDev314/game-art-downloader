/**
 * Icons of the interface. Each one is an SVG file of `./icons/`, drawn on a 24 × 24 grid with
 * 2 px strokes that follow the current text colour; the product mark uses the theme colours.
 * To add an icon, add its SVG file and export it here.
 */
import appMark from './icons/app-mark.svg?raw';
import check from './icons/check.svg?raw';
import chevronDown from './icons/chevron-down.svg?raw';
import chevronLeft from './icons/chevron-left.svg?raw';
import chevronRight from './icons/chevron-right.svg?raw';
import close from './icons/close.svg?raw';
import compare from './icons/compare.svg?raw';
import copiesSmaller from './icons/copies-smaller.svg?raw';
import copies from './icons/copies.svg?raw';
import download from './icons/download.svg?raw';
import enlarge from './icons/enlarge.svg?raw';
import globe from './icons/globe.svg?raw';
import history from './icons/history.svg?raw';
import link from './icons/link.svg?raw';
import list from './icons/list.svg?raw';
import minus from './icons/minus.svg?raw';
import moon from './icons/moon.svg?raw';
import open from './icons/open.svg?raw';
import settings from './icons/settings.svg?raw';
import share from './icons/share.svg?raw';
import sun from './icons/sun.svg?raw';
import zoomIn from './icons/zoom-in.svg?raw';
import zoomOut from './icons/zoom-out.svg?raw';
import {createSvgIcon} from './svgAsset.tsx';

export type {IconProps} from './svgAsset.tsx';

/** Check mark (selected state). */
export const IconCheck = createSvgIcon(check);
/** Two diagonal arrows (enlarge a preview). */
export const IconEnlarge = createSvgIcon(enlarge);
/** Box with an outgoing arrow (open in a new tab). */
export const IconOpen = createSvgIcon(open);
/** Chain links (copy a link; the store of the link). */
export const IconLink = createSvgIcon(link);
/** Arrow into a tray (download). */
export const IconDownload = createSvgIcon(download);
/** Cross (close or dismiss). */
export const IconClose = createSvgIcon(close);
/** Chevron pointing left (previous). */
export const IconChevronLeft = createSvgIcon(chevronLeft);
/** Chevron pointing right (next). */
export const IconChevronRight = createSvgIcon(chevronRight);
/** Chevron pointing down (an unfolded section). */
export const IconChevronDown = createSvgIcon(chevronDown);
/** Globe (language). */
export const IconGlobe = createSvgIcon(globe);
/** Product mark: a framed picture with a download badge, drawn with theme colours. */
export const AppMark = createSvgIcon(appMark);
/** Magnifying glass with a plus sign (zoom in). */
export const IconZoomIn = createSvgIcon(zoomIn);
/** Magnifying glass with a minus sign (zoom out). */
export const IconZoomOut = createSvgIcon(zoomOut);
/** Two equal overlapping frames (identical copies). */
export const IconCopies = createSvgIcon(copies);
/** A large frame and a small one (copies at a lower resolution). */
export const IconCopiesSmaller = createSvgIcon(copiesSmaller);
/** Sliders (preferences). */
export const IconSettings = createSvgIcon(settings);
/** Arrow leaving a box (share a link). */
export const IconShare = createSvgIcon(share);
/** Two panels side by side (compare). */
export const IconCompare = createSvgIcon(compare);
/** List with bullets (index of sections). */
export const IconList = createSvgIcon(list);
/** Horizontal line (a group partly selected). */
export const IconMinus = createSvgIcon(minus);
/** Clock with a backwards arrow (an archived version of a page). */
export const IconHistory = createSvgIcon(history);
/** Sun (switch to the light theme). */
export const IconSun = createSvgIcon(sun);
/** Crescent moon (switch to the dark theme). */
export const IconMoon = createSvgIcon(moon);
