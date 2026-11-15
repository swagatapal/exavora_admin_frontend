import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

/** Same content rules as the student app: Markdown (tables, lists, images) + LaTeX in $…$ / $$…$$. */
export function RichPreview({ text }: { text?: string }) {
  if (!text) return null;
  return <div className="rich-preview"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{text}</ReactMarkdown></div>;
}
