import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import axios from 'axios';
import { API_URL } from '../api/client';

/** Public, no-login CMS page (e.g. /privacy-policy for the Play Store listing). Reads GET /cms/pages/:slug. */
export function PublicPage({ slug }: { slug: string }) {
  const [page, setPage] = useState<{ title: string; content: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    axios.get(`${API_URL}/cms/pages/${slug}`).then((r) => { setPage(r.data); document.title = `${r.data.title} – Exvora`; }).catch(() => setFailed(true));
  }, [slug]);
  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '32px 20px 64px', lineHeight: 1.7, color: '#1f2933' }}>
      {failed ? <p>This page could not be loaded. Please try again later.</p> : !page ? <p>Loading…</p> : <ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown>}
    </main>
  );
}
