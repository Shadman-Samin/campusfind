import { locationRelevance } from './places';
import { computeMatch } from '../ai/matcher';
export const WEIGHTS = { text: .44, attributes: .16, location: .16, time: .14, image: .10 };
export interface PublicReport {
    id: string;
    type: string;
    title: string;
    description: string;
    category: string;
    place_id: string;
    occurred_at: number;
    color: string;
    brand: string;
    model: string;
    size: string;
    image_feature?: string;
}
export function evidenceFor(lost: PublicReport, found: PublicReport, options: {
    image?: boolean;
} = {}) {
    // Explicit projection: private verification material never enters the matcher.
    const project = (r: PublicReport) => ({ title: r.title, description: r.description, category: r.category, zone: r.place_id, occurredAt: r.occurred_at });
    const base = computeMatch(project(lost), project(found));
    const attributes = (['color', 'brand', 'model', 'size'] as const).map(key => ({
        key, lost: lost[key], found: found[key], status: !lost[key] || !found[key] ? 'unknown' : lost[key].toLowerCase() === found[key].toLowerCase() ? 'matched' : 'mismatched',
    }));
    const known = attributes.filter(a => a.status !== 'unknown');
    const delta = found.occurred_at - lost.occurred_at;
    const imageAvailable = options.image !== false && /^[01]{64}$/.test(lost.image_feature || '') && /^[01]{64}$/.test(found.image_feature || '');
    const imageScore = imageAvailable ? 1 - [...lost.image_feature!].filter((bit, i) => bit !== found.image_feature![i]).length / 64 : 0;
    const raw = { text: base.breakdown.text / 100, attributes: known.length ? known.filter(a => a.status === 'matched').length / known.length : 0,
        location: locationRelevance(lost.place_id, found.place_id), time: delta >= 0 ? Math.exp(-delta / (7 * 86400000)) : 0, image: imageScore };
    const signals = Object.entries(WEIGHTS).map(([key, weight]) => ({ key, raw: raw[key as keyof typeof raw], normalized: raw[key as keyof typeof raw], weight,
        contribution: raw[key as keyof typeof raw] * weight * 100, flag: key === 'image' && !imageAvailable ? 'missing public photo or image signal disabled' : key === 'attributes' && !known.length ? 'missing data' : raw[key as keyof typeof raw] === 0 ? 'mismatch or missing data' : null }));
    const contradiction = attributes.some(a => ['color', 'model'].includes(a.key) && a.status === 'mismatched');
    const score = base.score === 0 || contradiction ? 0 : Math.round(signals.reduce((s, x) => s + x.contribution, 0));
    return { version: 1, score, signals, attributes, reasons: [lost.place_id === found.place_id ? 'Same place' : 'Different places', delta < 0 ? 'Found before loss: check dates' : 'Found after loss', 'Public details only'],
        mode: 'Deterministic lexical fallback', image: imageAvailable ? 'Public-photo perceptual fingerprint; not semantic image model inference' : 'Image signal unavailable or disabled; contributes zero',
        whyNotHigher: contradiction ? 'Public attributes conflict' : imageAvailable ? 'A perceptual fingerprint compares appearance, not identity; missing public attributes earn no points' : 'Public image signal is missing or disabled; missing attributes earn no points',
        humanVerification: 'Possible match. Humans verify ownership.' };
}
