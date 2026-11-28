'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { navigationItems } from '@/components/layout/navigation';
import { cn } from '@/lib/utils';

export function MainNavigation() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        'order-last flex h-11 w-full [scrollbar-width:none] items-stretch justify-between gap-1 overflow-x-auto border-t',
        'md:order-none md:h-full md:w-auto md:justify-start md:gap-5 md:overflow-visible md:border-t-0',
      )}
    >
      {navigationItems.map(({ href, label, shortLabel }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            aria-label={label}
            className={cn(
              'relative inline-flex shrink-0 items-center px-1 text-[13px] font-medium whitespace-nowrap transition-colors hover:text-foreground md:text-sm',
              'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors',
              active
                ? 'text-foreground after:bg-brand'
                : 'text-muted-foreground after:bg-transparent',
            )}
          >
            <span className="hidden xl:inline">{label}</span>
            <span className="xl:hidden">{shortLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}
