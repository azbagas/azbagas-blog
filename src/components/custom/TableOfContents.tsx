import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, ListTree } from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

export interface TocHeading {
  readonly depth: number;
  readonly slug: string;
  readonly text: string;
}

interface TableOfContentsProps {
  readonly headings: readonly TocHeading[];
}

function filterTocHeadings(headings: readonly TocHeading[]): TocHeading[] {
  const visible = headings.filter((h) => h.slug !== 'footnote-label');
  const filtered = visible.filter((h) => h.depth >= 2 && h.depth <= 3);
  return filtered.length > 0 ? filtered : visible;
}

function ProgressRing({
  progress,
  size = 18,
  strokeWidth = 2.25,
  className,
}: {
  readonly progress: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly className?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, progress));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn('-rotate-90 shrink-0', className)}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-border"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="text-foreground transition-[stroke-dashoffset] duration-150 ease-out"
      />
    </svg>
  );
}

function useTocScrollSpy(headings: readonly TocHeading[]) {
  const [activeSlug, setActiveSlug] = useState<string>(headings[0]?.slug ?? '');
  const [progress, setProgress] = useState<number>(0);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const lockedSlugRef = useRef<string | null>(null);
  const lockTimeoutRef = useRef<number | null>(null);

  const lockActiveSlug = useCallback((slug: string) => {
    lockedSlugRef.current = slug;
    setActiveSlug(slug);
    if (lockTimeoutRef.current !== null) {
      window.clearTimeout(lockTimeoutRef.current);
    }
    lockTimeoutRef.current = window.setTimeout(() => {
      lockedSlugRef.current = null;
      lockTimeoutRef.current = null;
    }, 800);
  }, []);

  useEffect(() => {
    if (headings.length === 0) return;

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const scrollY = window.scrollY;
      setIsScrolled(scrollY > 220);

      // Compute reading progress scoped to <article> when available
      const article = document.querySelector('article');
      if (article) {
        const rect = article.getBoundingClientRect();
        const articleTop = rect.top + scrollY;
        const articleHeight = article.offsetHeight;
        const viewportHeight = window.innerHeight;
        const scrollableDistance = Math.max(1, articleHeight - viewportHeight * 0.65);
        const raw = ((scrollY - articleTop + viewportHeight * 0.15) / scrollableDistance) * 100;
        setProgress(Math.round(Math.min(100, Math.max(0, raw))));
      } else {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        const raw = docHeight > 0 ? (scrollY / docHeight) * 100 : 0;
        setProgress(Math.round(Math.min(100, Math.max(0, raw))));
      }

      if (lockedSlugRef.current !== null) {
        return;
      }

      // If near the very bottom of the page, activate the last heading
      const nearBottom =
        window.innerHeight + scrollY >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        const last = headings[headings.length - 1];
        if (last) setActiveSlug(last.slug);
        return;
      }

      // Find the last heading whose top is above the activation threshold
      const threshold = 132;
      let current = headings[0]?.slug ?? '';
      for (const heading of headings) {
        const el = document.getElementById(heading.slug);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          current = heading.slug;
        } else {
          break;
        }
      }
      setActiveSlug(current);
    };

    const scheduleUpdate = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (lockTimeoutRef.current !== null) window.clearTimeout(lockTimeoutRef.current);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [headings]);

  const scrollToHeading = useCallback(
    (slug: string) => {
      const target = document.getElementById(slug);
      if (!target) return;
      lockActiveSlug(slug);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', `#${slug}`);
    },
    [lockActiveSlug],
  );

  const scrollToTop = useCallback(() => {
    lockedSlugRef.current = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  return { activeSlug, progress, isScrolled, scrollToHeading, scrollToTop };
}

export function InlineTableOfContents({ headings }: TableOfContentsProps) {
  const items = useMemo(() => filterTocHeadings(headings), [headings]);
  const [isOpen, setIsOpen] = useState(false);

  if (items.length === 0) return null;

  const minDepth = Math.min(...items.map((h) => h.depth));

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, slug: string) => {
    e.preventDefault();
    const target = document.getElementById(slug);
    if (!target) return;
    setIsOpen(false);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.history.replaceState(null, '', `#${slug}`);
  };

  return (
    <div className="not-prose xl:hidden my-8 rounded-xl border border-border/80 bg-card/60 backdrop-blur-sm transition-colors">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="inline-toc-list"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/40 rounded-xl"
      >
        <span className="flex items-center gap-2.5 text-sm font-medium text-foreground">
          <ListTree className="h-4 w-4 text-muted-foreground" />
          <span>Table of Contents</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {items.length}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 text-muted-foreground transition-transform duration-200',
            isOpen && 'rotate-180',
          )}
        />
      </button>

      <div
        id="inline-toc-list"
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <nav
            aria-label="Table of contents"
            className="border-t border-border/60 px-4 py-3"
          >
            <ul className="space-y-1">
              {items.map((heading) => {
                const isNested = heading.depth > minDepth;
                return (
                  <li key={heading.slug}>
                    <a
                      href={`#${heading.slug}`}
                      data-toc-link="true"
                      onClick={(e) => handleLinkClick(e, heading.slug)}
                      className={cn(
                        'block rounded-md py-1.5 pr-2 text-sm leading-snug text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground',
                        isNested ? 'pl-6 text-[13px]' : 'pl-2.5 font-medium text-foreground/85',
                      )}
                    >
                      {heading.text}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>
    </div>
  );
}

export default function TableOfContents({ headings }: TableOfContentsProps) {
  const items = useMemo(() => filterTocHeadings(headings), [headings]);
  const { activeSlug, progress, isScrolled, scrollToHeading, scrollToTop } =
    useTocScrollSpy(items);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const listRef = useRef<HTMLUListElement | null>(null);
  const linkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const [indicator, setIndicator] = useState<{ top: number; height: number } | null>(null);

  const minDepth = useMemo(
    () => (items.length > 0 ? Math.min(...items.map((h) => h.depth)) : 2),
    [items],
  );

  // Measure active link position for the sliding rail indicator
  useEffect(() => {
    const activeEl = linkRefs.current.get(activeSlug);
    const listEl = listRef.current;
    if (!activeEl || !listEl) return;

    const updateIndicator = () => {
      const top = activeEl.offsetTop;
      const height = activeEl.offsetHeight;
      setIndicator({ top, height });

      // Keep the active item gently visible if the desktop TOC itself scrolls
      const container = listEl.parentElement;
      if (container && container.scrollHeight > container.clientHeight) {
        const itemTop = activeEl.offsetTop;
        const itemBottom = itemTop + activeEl.offsetHeight;
        if (itemTop < container.scrollTop + 24) {
          container.scrollTo({ top: Math.max(0, itemTop - 24), behavior: 'smooth' });
        } else if (itemBottom > container.scrollTop + container.clientHeight - 24) {
          container.scrollTo({
            top: itemBottom - container.clientHeight + 24,
            behavior: 'smooth',
          });
        }
      }
    };

    updateIndicator();
    window.addEventListener('resize', updateIndicator, { passive: true });
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeSlug, items]);

  if (items.length === 0) return null;

  const activeHeading = items.find((h) => h.slug === activeSlug) ?? items[0];

  return (
    <>
      {/* Desktop Sticky Right-Rail TOC (xl and up) */}
      <aside
        aria-label="Table of contents"
        className="pointer-events-none hidden xl:block absolute top-0 left-full ml-8 2xl:ml-12 h-full w-56 2xl:w-64"
      >
        <div className="pointer-events-auto sticky top-28 flex flex-col">
          {/* Header with circular progress ring */}
          <div className="mb-3 flex items-center justify-between gap-2 pr-1">
            <div className="flex items-center gap-2">
              <ProgressRing progress={progress} size={17} strokeWidth={2.25} />
              <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                On this page
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground/80">
              {progress}%
            </span>
          </div>

          {/* Scrollable TOC rail with animated sliding indicator */}
          <div className="toc-scrollbar relative max-h-[calc(100vh-14rem)] overflow-y-auto pr-1">
            <div className="relative border-l border-border/70">
              {indicator && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[1.5px] w-[2px] rounded-full bg-foreground transition-all duration-300 ease-out"
                  style={{
                    transform: `translateY(${indicator.top + 4}px)`,
                    height: `${Math.max(12, indicator.height - 8)}px`,
                  }}
                />
              )}

              <ul ref={listRef} className="space-y-0.5 py-0.5">
                {items.map((heading) => {
                  const isActive = heading.slug === activeSlug;
                  const isNested = heading.depth > minDepth;
                  return (
                    <li key={heading.slug}>
                      <a
                        ref={(el) => {
                          if (el) {
                            linkRefs.current.set(heading.slug, el);
                          } else {
                            linkRefs.current.delete(heading.slug);
                          }
                        }}
                        href={`#${heading.slug}`}
                        data-toc-link="true"
                        aria-current={isActive ? 'location' : undefined}
                        onClick={(e) => {
                          e.preventDefault();
                          scrollToHeading(heading.slug);
                        }}
                        className={cn(
                          'block rounded-r-md py-1.5 pr-2 text-[13px] leading-snug transition-colors duration-150',
                          isNested ? 'pl-6 text-xs' : 'pl-3.5',
                          isActive
                            ? 'bg-accent/60 font-medium text-foreground'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {heading.text}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Subtle Back to Top action */}
          <div
            className={cn(
              'mt-3 border-t border-border/60 pt-3 transition-all duration-200',
              isScrolled
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-1 opacity-0',
            )}
          >
            <button
              type="button"
              onClick={scrollToTop}
              className="group inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowUp className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
              <span>Back to top</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet Floating Glassmorphic Pill + Vaul Drawer (< xl) */}
      <div
        className={cn(
          'fixed bottom-5 right-5 z-40 xl:hidden transition-all duration-300 ease-out',
          isScrolled
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-4 opacity-0',
        )}
      >
        <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DrawerTrigger asChild>
            <button
              type="button"
              aria-label="Open table of contents"
              className="flex max-w-[calc(100vw-2.5rem)] items-center gap-2.5 rounded-full border border-border/90 bg-background/80 px-3.5 py-2 text-xs font-medium text-foreground shadow-lg shadow-black/10 backdrop-blur-xl transition-transform active:scale-95 dark:shadow-black/40"
            >
              <ProgressRing progress={progress} size={18} strokeWidth={2.25} />
              <span className="max-w-[175px] truncate sm:max-w-[260px]">
                {activeHeading?.text ?? 'Contents'}
              </span>
              <ListTree className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DrawerTrigger>

          <DrawerContent className="max-h-[82vh]">
            <DrawerHeader className="pb-2 text-left">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ProgressRing progress={progress} size={18} strokeWidth={2.25} />
                  <DrawerTitle className="text-base">On this page</DrawerTitle>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {progress}% read
                </span>
              </div>
              <DrawerDescription className="sr-only">
                Jump to a section in this page
              </DrawerDescription>
              {/* Thin reading progress bar */}
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-foreground transition-[width] duration-150 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </DrawerHeader>

            <nav
              aria-label="Table of contents"
              className="overflow-y-auto px-4 pb-4 pt-1"
            >
              <ul className="space-y-1 border-l border-border/70">
                {items.map((heading) => {
                  const isActive = heading.slug === activeSlug;
                  const isNested = heading.depth > minDepth;
                  return (
                    <li key={heading.slug} className="relative">
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute -left-[1.5px] top-1.5 bottom-1.5 w-[2px] rounded-full bg-foreground"
                        />
                      )}
                      <a
                        href={`#${heading.slug}`}
                        data-toc-link="true"
                        aria-current={isActive ? 'location' : undefined}
                        onClick={(e) => {
                          e.preventDefault();
                          setDrawerOpen(false);
                          window.setTimeout(() => {
                            scrollToHeading(heading.slug);
                          }, 180);
                        }}
                        className={cn(
                          'block rounded-r-lg py-2 pr-3 text-sm leading-snug transition-colors',
                          isNested ? 'pl-7 text-[13px]' : 'pl-4',
                          isActive
                            ? 'bg-accent font-medium text-foreground'
                            : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                        )}
                      >
                        {heading.text}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="border-t border-border/70 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  window.setTimeout(scrollToTop, 180);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-secondary/50 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>Back to top</span>
              </button>
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </>
  );
}
