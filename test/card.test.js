import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawCard } from '../js/card.js';

// Minimal fake 2D context: records text positions, measures 0.55em per character.
function fakeCanvas() {
  const texts = [];
  let size = 16;
  const ctx = new Proxy({
    texts,
    set font(f) { size = Number(/(\d+)px/.exec(f)?.[1] || 16); },
    get font() { return `${size}px`; },
    measureText: (s) => ({ width: String(s).length * size * 0.55 }),
    fillText: (t, x, y) => texts.push({ t, x, y, size }),
    createLinearGradient: () => ({ addColorStop() {} }),
  }, {
    get(target, prop) { return prop in target ? target[prop] : () => {}; },
    set(target, prop, value) { if (prop === 'font') target.font = value; return true; },
  });
  return { width: 0, height: 0, getContext: () => ctx, ctx };
}

const longResult = {
  verdict: 'MOSTLY FALSE', heat: 88,
  ruling: 'The numbers point the other way on almost every measure that matters for this argument here.',
  statsFor: [{ stat: '402 made threes in a single regular season, the most ever recorded', meaning: 'Shows unmatched volume when the team leaned on the shot every single night of the season' }],
  statsAgainst: [{ stat: '38.1% from three across the full career sample and playoffs', meaning: 'Others hit at a higher rate over a long stretch, which weakens the claim of being clearly the best' }],
  realAnswer: 'x', unsure: false,
};

for (const size of ['tall', 'square']) {
  test(`card (${size}) draws inside the canvas with long text`, () => {
    const c = fakeCanvas();
    const sources = [{ uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', title: 'basketball-reference.com' }, { uri: 'https://x.test/', title: 'x.test' }];
    drawCard(c, { take: 'word '.repeat(60).trim(), result: longResult, seasonLabel: 'Career', size, sources });
    assert.equal(c.width, 1080);
    assert.equal(c.height, size === 'tall' ? 1350 : 1080);
    const footer = c.ctx.texts.find((t) => t.t === 'Checked free at Hot Take Check');
    assert.ok(footer, 'footer drawn');
    const src = c.ctx.texts.find((t) => t.t.startsWith('Based on 2 web sources'));
    assert.ok(src, 'source line drawn');
    assert.match(src.t, /basketball-reference\.com/);
    const mark = c.ctx.texts.find((t) => t.t === 'by5.app');
    assert.ok(mark, 'corner mark drawn');
    const footerRow = new Set([footer, src, mark]);
    // Footer row texts use a bottom baseline: their top edge is y - size.
    const footerTopEdge = Math.min(...[...footerRow].map((t) => t.y - t.size));
    const others = c.ctx.texts.filter((t) => !footerRow.has(t) && t.t !== longResult.verdict);
    for (const t of others) assert.ok(t.y + t.size <= footerTopEdge - 4, `"${t.t}" at y=${t.y} overlaps the footer`);
    assert.ok(c.ctx.texts.some((t) => t.t === 'MOSTLY FALSE'));
  });
}

test('card says when no search was used', () => {
  const c = fakeCanvas();
  drawCard(c, { take: 'Defense wins', result: longResult, size: 'square', sources: [], searched: false });
  assert.ok(c.ctx.texts.some((t) => /No web search used/.test(t.t)));
});
