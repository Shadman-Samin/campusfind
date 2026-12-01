// Server-only fixtures. Never serve verification answers or handover tokens as script data.
import { fixturePhoto } from '../db/fixture-photo';
import { DEMO_CLOCK } from './store';
type Result = Record<string, any>;
export type Step = {
    label: string;
    persona: string;
    screen: string;
    path: string | ((r: Result) => string);
    body?: object | ((r: Result) => object);
    save?: string;
};
export function scenarioSteps(scenario: string): Step[] {
    const place = scenario === 'authority' || scenario === 'competing' ? 'diu' : scenario === 'hybrid' ? 'diu-library' : scenario === 'sighting' ? 'metro-agargaon' : 'metro-farmgate';
    const staff = ['authority', 'hybrid', 'competing'].includes(scenario), reviewer = staff ? 'staff' : 'finder';
    const report = (type: string) => ({ type, title: 'Light grey canvas backpack', description: 'Light grey canvas backpack with red brand patch and front pocket. Public description for comparison.', category: 'Bag', place_id: place, zone_id: scenario === 'hero' ? (type === 'lost' ? 'concourse' : 'gates') : ['authority','competing'].includes(scenario) ? (type === 'lost' ? 'ab4-knowledge-tower' : 'central-field') : null, color: 'grey', brand: '', model: '', size: 'medium', answer: 'violet paper crane', occurred_at: DEMO_CLOCK - (type === 'lost' ? 7200000 : 3600000) });
    const base: Step[] = [
        { label: 'Owner publishes a lost backpack', persona: 'owner', screen: 'reports', path: '/reports', body: report('lost'), save: 'lost' },
    ];
    if (scenario === 'sighting')
        return [...base, { label: 'Community adds a sighting; report stays open', persona: 'finder', screen: 'places', path: '/sightings', body: r => ({ report_id: r.lost.report.id, place_id: place, text: 'A similar backpack was seen near the public entrance. This is a sighting, not a found report.' }), save: 'sighting' }];
    base.push({ label: 'Finder publishes a similar backpack', persona: 'finder', screen: 'reports', path: '/reports', body: report('found'), save: 'found' }, { label: 'Real matching persists evidence and an inbox alert', persona: 'finder', screen: 'matches', path: '/matches/compute', body: {} }, { label: 'Owner files a claim linked to their lost report', persona: 'owner', screen: 'activity', path: '/claims', body: r => ({ found_id: r.found.report.id, lost_id: r.lost.report.id }), save: 'claim' }, { label: 'Simulated owner submits a private answer; server returns pass/fail', persona: 'owner', screen: 'activity', path: r => `/claims/${encodeURIComponent(r.claim.claim.id)}/verify`, body: { answer: 'violet paper crane' } }, { label: 'Owner coordinates a public meeting in protected messages', persona: 'owner', screen: 'activity', path: '/messages', body: r => ({ claim_id: r.claim.claim.id, text: 'Let us meet at the public service desk for a human ownership check.' }) });
    if (staff)
        base.push({ label: 'Authorized DIU staff registers custody', persona: 'staff', screen: 'activity', path: '/custody', body: r => ({ report_id: r.found.report.id }), save: 'custody' });
    if (scenario === 'competing')
        base.push({ label: 'A second claimant publishes their own lost report', persona: 'rival', screen: 'reports', path: '/reports', body: report('lost'), save: 'rivalLost' }, { label: 'Second claimant files a separate competing claim', persona: 'rival', screen: 'activity', path: '/claims', body: r => ({ found_id: r.found.report.id, lost_id: r.rivalLost.report.id }), save: 'rivalClaim' }, { label: 'Second claim enters the dispute queue', persona: 'rival', screen: 'activity', path: r => `/claims/${encodeURIComponent(r.rivalClaim.claim.id)}/dispute`, body: {}, save: 'dispute' }, { label: 'Staff opens an evidence review', persona: 'staff', screen: 'activity', path: r => `/disputes/${encodeURIComponent(r.dispute.id)}/state`, body: { state: 'evidence_review' } }, { label: 'Human decision is recorded in the audit trail', persona: 'staff', screen: 'activity', path: r => `/disputes/${encodeURIComponent(r.dispute.id)}/state`, body: { state: 'decided', reason: 'Private verification and claimant evidence reviewed by the simulated desk.' } }, { label: 'Staff closes the reviewed dispute', persona: 'staff', screen: 'activity', path: r => `/disputes/${encodeURIComponent(r.dispute.id)}/state`, body: { state: 'closed' } });
    base.push({ label: 'Human reviewer approves the verified claim', persona: reviewer, screen: 'activity', path: r => `/claims/${encodeURIComponent(r.claim.claim.id)}/review`, body: { state: 'approved', reason: 'Human review of private verification and the item is complete.' } }, { label: 'Reviewer authorizes an ordinary handover', persona: reviewer, screen: 'activity', path: '/handovers', body: r => ({ claim_id: r.claim.claim.id }), save: 'handover' }, { label: 'Authorized handover completes; both reports become returned', persona: reviewer, screen: 'activity', path: r => `/handovers/${encodeURIComponent(r.handover.id)}/complete`, body: { authorized: true } });
    return base;
}
export async function playScenario(scenario: string, count: number, send: (persona: string, path: string, body: object) => Promise<any>) {
    const photo = (await fixturePhoto('backpack', false)).publicImageUrl;
    const results: Result = {};
    for (const s of scenarioSteps(scenario).slice(0, count)) {
        const payload = typeof s.body === 'function' ? s.body(results) : s.body || {};
        const result = await send(s.persona, typeof s.path === 'function' ? s.path(results) : s.path, s.path === '/reports' ? { ...payload, photo } : payload);
        if (s.save)
            results[s.save] = result;
    }
    return results;
}
