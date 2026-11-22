import type { ComponentProps } from 'react';
import type { DuplicateReason } from '../../core/services/ImageAnalysisService.ts';
import { IconCopies, IconCopiesSmaller } from '../../shared/ui/icons.tsx';

/** Props of {@link DuplicateIcon}. */
export interface DuplicateIconProps extends ComponentProps<typeof IconCopies> {
  /** Reasons of the copies the icon stands for. */
  readonly reasons: readonly DuplicateReason[];
}

/**
 * Icon that tells why images are copies: two equal frames for identical copies, a large and a
 * small frame when every copy has a lower resolution. Mixed reasons use the equal frames.
 */
export function DuplicateIcon({ reasons, ...props }: DuplicateIconProps) {
  const isLowerResolution = reasons.length > 0 && reasons.every((reason) => reason === 'lowerResolution');
  return isLowerResolution ? <IconCopiesSmaller {...props} /> : <IconCopies {...props} />;
}
