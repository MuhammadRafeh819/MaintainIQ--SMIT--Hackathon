import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// shadcn/ui convention: merge conditional classes, later Tailwind
// utilities win over earlier conflicting ones.
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
