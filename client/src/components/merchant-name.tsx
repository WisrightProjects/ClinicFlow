// The merchant's registered name, rendered the way the card schemes require it.

import { cn } from "@/lib/utils";
import { LEGAL_ENTITY_NAME } from "@/lib/brand";

const SIZE_CLASSES = {
  sm: "text-sm",
  md: "text-sm sm:text-base",
  lg: "text-base sm:text-lg",
  xl: "text-base sm:text-xl",
} as const;

interface MerchantNameProps {
  size: keyof typeof SIZE_CLASSES;
  /** Short prefix rendered in normal weight on the same line, e.g. "Merchant". */
  label?: string;
  className?: string;
}

/**
 * Bold and full-contrast, always. See `@/lib/brand` for why the bank rejected
 * the alternatives. Every placement goes through this component so the weight
 * and the contrast are decided in one file rather than at ten call sites.
 */
export function MerchantName({ size, label, className }: MerchantNameProps) {
  // leading-tight goes AFTER the size class: twMerge treats a font-size utility as
  // owning line-height, so a leading-* placed before it is silently stripped.
  return (
    <p className={cn("font-bold text-foreground", SIZE_CLASSES[size], "leading-tight", className)}>
      {label ? <span className="font-normal text-muted-foreground">{label}: </span> : null}
      {LEGAL_ENTITY_NAME}
    </p>
  );
}
