import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import './MathText.css'

/** Render untrusted tutor text without raw HTML, external images or clickable links. */
export default function MathTextRenderer({ text }: { text: string }) {
  return (
    <div className="eb-math-text">
      <ReactMarkdown
        skipHtml
        disallowedElements={['img', 'a']}
        unwrapDisallowed
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 200, maxSize: 10 }]]}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}
