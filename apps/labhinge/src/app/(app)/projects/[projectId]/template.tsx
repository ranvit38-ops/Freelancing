import { ViewTransition } from 'react';
import { SLIDE } from '@/lib/slide';

/** Moving along the project's tabs slides the page the way you went. Every other visit is plain. */
export default function ProjectTemplate({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
