// The logo of each social network on its brand color (icons: Bootstrap Icons, MIT; see
// src/renderer/assets/social/README.md). Local files, read as text and drawn inline.
import instagram from '../assets/social/instagram.svg?raw';
import tiktok from '../assets/social/tiktok.svg?raw';
import facebook from '../assets/social/facebook.svg?raw';
import linkedin from '../assets/social/linkedin.svg?raw';
import type { Network } from '@shared/adCopy';
import { cx } from './ui';

const SVG: Record<Network, string> = { instagram, tiktok, facebook, linkedin };

const BG: Record<Network, string> = {
  instagram: 'bg-gradient-to-br from-[#feda75] via-[#d62976] to-[#4f5bd5]',
  tiktok: 'bg-black ring-1 ring-white/15',
  facebook: 'bg-[#1877F2]',
  linkedin: 'bg-[#0A66C2]',
};

/** The network's logo in a rounded square of its color. */
export function SocialIcon({ network, size = 'md', className }: { network: Network; size?: 'sm' | 'md'; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid shrink-0 place-items-center text-white [&>svg]:size-full',
        size === 'sm' ? 'size-5 rounded-md p-[3px]' : 'size-7 rounded-lg p-[6px]',
        BG[network],
        className,
      )}
      dangerouslySetInnerHTML={{ __html: SVG[network] }}
    />
  );
}
