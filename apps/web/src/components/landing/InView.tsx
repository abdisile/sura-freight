'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/*
 * Marks a landing section with data-inview="true" while it is on screen and "false" when it is not.
 * The section's looping CSS animations run only while it is "true" (landing.css, .l-loop), so nothing
 * moves off screen. Every loop starts and ends on its finished drawing, so before this runs (or
 * without JavaScript) a section shows its complete, readable state. One observer for the whole page.
 */
let observer: IntersectionObserver | null = null;

function shared() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) (entry.target as HTMLElement).dataset.inview = String(entry.isIntersecting);
    },
    { rootMargin: '0px 0px -6% 0px' },
  );
  return observer;
}

type Tag = 'div' | 'section' | 'li' | 'article' | 'ul';

export function InView({
  as: Tag = 'div',
  id,
  className,
  style,
  children,
  'aria-labelledby': labelledBy,
  'aria-label': label,
}: {
  as?: Tag;
  id?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  'aria-labelledby'?: string;
  'aria-label'?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = shared();
    io.observe(el);
    return () => io.unobserve(el);
  }, []);

  return (
    <Tag
      // A union of element tags cannot type a single ref; every one of them is an HTMLElement.
      ref={ref as never}
      id={id}
      className={className}
      style={style}
      aria-labelledby={labelledBy}
      aria-label={label}
    >
      {children}
    </Tag>
  );
}
