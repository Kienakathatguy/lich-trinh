import 'server-only';

export type PlanningSource = { url: string; title: string; content: string };

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function matchPlanningSource(place: string, suggested: string, sources: PlanningSource[]) {
  const name = normalize(place);
  if (name.length < 6 || name.split(' ').length < 2) return '';
  const generic = /^(?:au|an trua|an toi|nha hang|quan an|quan ca phe|khach san|trung tam)(?: gan| khu vuc|$)/;
  if (generic.test(name)) return '';
  const phrase = ' ' + name + ' ';
  const ranked = sources.map((source) => {
    const direct = (' ' + normalize(source.title) + ' ').includes(phrase)
      || (' ' + normalize(new URL(source.url).pathname) + ' ').includes(phrase);
    const excerpt = normalize(source.content);
    const mentioned = (' ' + excerpt + ' ').includes(phrase);
    const venueDetails = /gio mo cua|gio dong cua|gia ve|ve vao cua|thuc don/.test(excerpt);
    const score = direct ? 4 : mentioned && venueDetails ? 2 : 0;
    return { url: source.url, score: score && score + Number(source.url === suggested) };
  }).filter(({ score }) => score > 0);
  ranked.sort((a, b) => b.score - a.score);
  return ranked[0]?.url ?? '';
}
