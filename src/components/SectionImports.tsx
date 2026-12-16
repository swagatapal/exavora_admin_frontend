import { useGet } from '../api/hooks';
import { bullets, JsonImport, ListPreview, useCategoryPaths, type ImportConfig, type ListReport } from './JsonImport';

/**
 * Paste-JSON importers for current affairs, exam opportunities and flashcards. Each has its own JSON shape and its
 * own ChatGPT prompt, built from what exists here (exam names, subjects, allowed sites), so the reply matches.
 */

const list = (noun: string, key: string, rest: Omit<ImportConfig<ListReport>, 'listKey' | 'newCount' | 'renderPreview' | 'listErrors' | 'successText'>): ImportConfig<ListReport> => ({
  ...rest,
  listKey: key,
  listErrors: false,
  newCount: (r) => r.summary.new,
  successText: (r) => `Imported ${r.summary.new} ${noun}${r.summary.existing ? ` (${r.summary.existing} already existed and were skipped)` : ''}`,
  renderPreview: (r) => <ListPreview r={r} noun={noun} />,
});

const host = (domains: string[] | undefined, fallback: string) => domains?.find((d) => d.includes('.')) ?? fallback;

// ---------- current affairs ----------

const STORIES = list('stories', 'stories', {
  title: 'Import current affairs stories',
  endpoint: '/admin/current-affairs/import',
  intro: 'Paste the real articles (link, date and text) into ChatGPT with the prompt; it only restructures them. Every story is saved as a draft and still needs a second person’s review before publishing.',
  invalidate: ['/admin/current-affairs'],
  useGuide: () => {
    const { paths, loading } = useCategoryPaths(true);
    const { data: settings, isLoading } = useGet<any>('/admin/settings');
    const domains: string[] = settings?.currentAffairs?.allowedDomains ?? [];
    const site = host(domains, 'pib.gov.in');
    const example = {
      stories: [{
        title: 'RBI keeps the repo rate unchanged at 6.5%',
        facts: 'The Reserve Bank of India’s Monetary Policy Committee kept the repo rate at 6.5% for the sixth meeting in a row.',
        background: 'The repo rate is the rate at which the RBI lends to banks; it is a frequent question in banking exams.',
        topic: 'Economy',
        sourceUrl: `https://${site}/article-link`,
        sourceName: 'PIB',
        sourcePublishedAt: '2026-12-06',
        eventDate: '2026-12-06',
        targets: paths.slice(0, 1),
      }],
    };
    const prompt = `Turn the news articles I paste below into JSON for my exam-prep app's current affairs importer. Reply with only the JSON, no explanation.

Format:
${JSON.stringify(example, null, 2)}

Rules:
- One story per article. Use only facts that are in the article text I paste; add nothing from memory. If something is not in the article, leave that field out.
- "title": at most 200 characters. "facts": what happened, in your own words (no copied sentences), at most 1500 characters.
- "background" (optional): context and why it matters for exams, at most 1500. "commentary" (optional): opinion, only if the article gives one, at most 1000.
- "titleHi" and "factsHi" (optional): the title and facts in Hindi.
- "sourceUrl": the article's exact https link, from one of these sites:
${bullets(domains, '  (ask your admin which sites are allowed)')}
- "sourceName": the publisher, e.g. "PIB". "sourcePublishedAt": the article's publication date as "YYYY-MM-DD". "eventDate" (optional): when it happened, "YYYY-MM-DD".
- "topic" (optional): a short subject such as "Economy", "Science", "Polity", at most 60 characters.
- "targets": the exams the story matters for, copied exactly from this list, at most 10. Use [] for all students.
${bullets(paths, '  (no exams yet)')}
- Use no other fields.

Articles:
<paste each article's link, date and text here>`;
    return { prompt, example, loading: loading || isLoading };
  },
});

// ---------- exam opportunities ----------

const NOTICES = list('notices', 'notices', {
  title: 'Import exam opportunities',
  endpoint: '/admin/opportunities/import',
  intro: 'Paste the official notifications into ChatGPT with the prompt; it only restructures them. Every notice is saved as a draft and still needs a second person’s review before publishing.',
  invalidate: ['/admin/opportunities'],
  useGuide: () => {
    const { paths, loading } = useCategoryPaths(true);
    const { data: settings, isLoading } = useGet<any>('/admin/settings');
    const domains: string[] = settings?.radar?.allowedDomains ?? [];
    const quals: string[] = settings?.radar?.qualifications ?? [];
    const site = host(domains, 'ssc.gov.in');
    const example = {
      notices: [{
        title: 'Combined Graduate Level Examination 2027',
        authority: 'Staff Selection Commission',
        noticeId: 'F. No. HQ-PPII03/1/2027',
        jurisdiction: 'All India',
        target: paths[0] ?? 'SSC > CGL',
        sourceUrl: `https://${site}/notice.pdf`,
        applyUrl: `https://${site}/apply`,
        sourcePublishedAt: '2027-01-02',
        dates: [
          { kind: 'notification', at: '2027-01-02' },
          { kind: 'application_start', at: '2027-01-02' },
          { kind: 'application_end', at: '2027-01-31 23:00' },
          { kind: 'exam', tentative: true, note: 'Expected in April' },
        ],
        criteria: { minAge: 18, maxAge: 32, ageAsOn: '2027-08-01', qualifications: quals.slice(0, 1), relaxations: [{ category: 'OBC', years: 3 }], otherConditions: 'Final-year students may apply.' },
      }],
    };
    const prompt = `Turn the official exam notifications I paste below into JSON for my exam-prep app's exam opportunities importer. Reply with only the JSON, no explanation.

Format:
${JSON.stringify(example, null, 2)}

Rules:
- One notice per exam. If one notification covers several exams from the list below, make one notice for each.
- Use only what the notification says; never guess. A date that is not announced yet: keep its row with no "at".
- "title": at most 200 characters. "authority": who issued it, at most 120. "noticeId" (optional): the advertisement or notice number. "jurisdiction" (optional): "All India" or the state.
- "target": the exam, copied exactly from this list:
${bullets(paths, '  (no exams yet)')}
- "sourceUrl": the official notification's https link, and "applyUrl" (optional) the official apply link, both on one of these sites:
${bullets(domains, '  (ask your admin which sites are allowed)')}
- "sourcePublishedAt" (optional): "YYYY-MM-DD".
- "dates": each kind at most once. "kind" is one of: notification, application_start, application_end, admit_card, exam, result. "at": "YYYY-MM-DD" or "YYYY-MM-DD HH:mm" in Indian time; a last date without a time counts until 23:59. "tentative": true when the date is expected or may change. "note" (optional): at most 200 characters.
- "criteria" (optional): "minAge" and "maxAge" in years, "ageAsOn" ("YYYY-MM-DD"), "qualifications" using only these codes: ${quals.join(', ') || '(none set)'}; "relaxations": [{ "category": "OBC", "years": 3 }]; "otherConditions": other rules in one text, at most 2000.
- Use no other fields.

Notifications:
<paste each notification's link and text here>`;
    return { prompt, example, loading: loading || isLoading };
  },
});

// ---------- flashcards ----------

const DECKS = list('decks', 'decks', {
  title: 'Import flashcard decks',
  endpoint: '/admin/flashcards/import',
  intro: 'Paste your notes or syllabus into ChatGPT with the prompt. Subjects and topics must already exist (import them under Subjects & topics first).',
  invalidate: ['/admin/flashcards'],
  useGuide: () => {
    const { paths, loading } = useCategoryPaths();
    const { data: subjects, isLoading } = useGet<any[]>('/admin/subjects');
    const subjectLines = (subjects ?? []).map((s) => `${s.name}${s.topics?.length ? `: ${s.topics.map((t: any) => t.name).join(', ')}` : ''}`);
    const first = subjects?.find((s) => s.topics?.length) ?? subjects?.[0];
    const example = {
      decks: [{
        title: `${first?.topics?.[0]?.name ?? 'Algebra'} formulas`,
        description: 'Key identities to revise before the exam.',
        subject: first?.name, // only names that exist, so the example previews cleanly
        topic: first?.topics?.[0]?.name,
        categories: paths.slice(0, 1),
        cards: [
          { front: '(a + b)²', back: 'a² + 2ab + b²' },
          { front: '(a − b)²', back: 'a² − 2ab + b²' },
          { front: 'a² − b²', back: '(a + b)(a − b)' },
        ],
      }],
    };
    const prompt = `Make flashcard decks as JSON for my exam-prep app's flashcard importer, from the material I paste below. Reply with only the JSON, no explanation.

Format:
${JSON.stringify(example, null, 2)}

Rules:
- One deck per topic, usually 10 to 40 cards (at most 500). A deck title is short and unique within its subject.
- Each card has "front" (a question, term or formula, at most 1000 characters) and "back" (the answer, at most 3000). No two cards in a deck with the same front. Plain text only.
- Use only facts from the material I paste or standard textbook facts; keep answers short and exact.
- "subject" and "topic" (optional) copied exactly from this list (subject: topics):
${bullets(subjectLines, '  (no subjects yet: leave both out)')}
- "categories" (optional): the exams the deck is for, copied exactly from this list. Leave it out for all students.
${bullets(paths, '  (no categories yet)')}
- "description" (optional): one sentence. Use no other fields.

Material:
<paste your notes, syllabus or topic list here>`;
    return { prompt, example, loading: loading || isLoading };
  },
});

export const StoriesImport = () => <JsonImport cfg={STORIES} />;
export const NoticesImport = () => <JsonImport cfg={NOTICES} />;
export const DecksImport = () => <JsonImport cfg={DECKS} />;
