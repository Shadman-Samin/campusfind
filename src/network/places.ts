export const places = [
    { id: 'metro-farmgate', name: 'Farmgate Metro Station', category: 'Metro', area: 'Dhaka', mode: 'Community', partnership: 'Community-listed location', lat: 23.758, lng: 90.390, parent: 'dhaka', x: 130, y: 200 },
    { id: 'metro-agargaon', name: 'Agargaon Metro Station', category: 'Metro', area: 'Dhaka', mode: 'Community', partnership: 'Community-listed location', lat: 23.779, lng: 90.380, parent: 'dhaka', x: 110, y: 100 },
    { id: 'diu', name: 'Daffodil International University', category: 'Campus', area: 'Birulia, Savar', mode: 'Authority', partnership: 'Simulated organization / simulated partnership', lat: 23.877, lng: 90.321, parent: 'dhaka', x: 50, y: 45 },
    { id: 'diu-library', name: 'DIU Central Library', category: 'Campus', area: 'Birulia, Savar', mode: 'Hybrid', partnership: 'Simulated organization / simulated partnership', lat: 23.877, lng: 90.322, parent: 'diu', x: 100, y: 50 },
    { id: 'bashundhara', name: 'Bashundhara City', category: 'Mall', area: 'Panthapath', mode: 'Community', partnership: 'Community-listed location', lat: 23.751, lng: 90.390, parent: 'dhaka', x: 240, y: 220 },
    { id: 'hospital', name: 'Dhaka Medical College Hospital', category: 'Hospital', area: 'Bakshibazar', mode: 'Community', partnership: 'Community-listed location', lat: 23.726, lng: 90.397, parent: 'dhaka', x: 240, y: 300 },
];
export function locationRelevance(a: string, b: string): number {
    if (!a || !b)
        return 0;
    if (a === b)
        return 1;
    const ancestry = (id: string) => { const result: string[] = []; for (let i = 0; id && i < 5; i++) {
        result.push(id);
        id = places.find(p => p.id === id)?.parent || "";
    } return result; };
    const x = ancestry(a), y = ancestry(b);
    if (x.includes(b) || y.includes(a))
        return .75;
    return x.some(id => y.includes(id)) ? .25 : 0;
}
