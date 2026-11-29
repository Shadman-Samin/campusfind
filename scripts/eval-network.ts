import { readFile, writeFile } from 'node:fs/promises';
import { evidenceFor } from '../src/network/matching';
const data = JSON.parse(await readFile(new URL('../tests/fixtures/matching-eval.json', import.meta.url), 'utf8'));
const project = (r: any) => ({ id: r.id, type: r.type || 'lost', title: r.title, description: r.description, category: r.category, place_id: r.zone, occurred_at: r.occurredAt || 0, color: '', brand: '', model: '', size: '' });
const found = data.found.map(project), failures: any[] = [];
let positive = 0, top1 = 0, top3 = 0, returned = 0, truePositive = 0, queries = 0;
for (const c of data.cases)
    for (const q of c.queries) {
        queries++;
        const ranked = found.filter((f: any) => f.category === q.category).map((f: any) => ({ id: f.id, e: evidenceFor(project(q), f) })).filter((m: any) => m.e.score >= 40).sort((a: any, b: any) => b.e.score - a.e.score || a.id.localeCompare(b.id));
        const gold = new Set(c.relevantFoundIds);
        if (gold.size) {
            positive++;
            if (gold.has(ranked[0]?.id))
                top1++;
            if (ranked.slice(0, 3).some((m: any) => gold.has(m.id)))
                top3++;
        }
        for (const m of ranked) {
            returned++;
            if (gold.has(m.id))
                truePositive++;
        }
        if (gold.size && !gold.has(ranked[0]?.id))
            failures.push({ query: q.id, expected: [...gold], first: ranked[0]?.id || null });
    }
const result = { synthetic: true, queries, foundRecords: found.length, positiveQueries: positive, threshold: 40, top1: top1 / positive, top3: top3 / positive, precision: returned ? truePositive / returned : null, returnedCandidates: returned, failures, limitations: 'Small synthetic bilingual corpus, not field accuracy. No image pairs are labeled here. Image fingerprint quality is not evaluated. No private fields or image guesses are used.' };
console.log(JSON.stringify(result, null, 2));
await writeFile(new URL('../docs/network-matching-results.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
