import { lazy, Suspense } from 'react'

const MathTextRenderer = lazy(() => import('./MathTextRenderer'))

/** Load the Markdown and KaTeX engine only when mathematical text is needed. */
export default function MathText({ text }: { text: string }) {
  return (
    <Suspense fallback={<span role="status">Rendering equations…</span>}>
      <MathTextRenderer text={text} />
    </Suspense>
  )
}
