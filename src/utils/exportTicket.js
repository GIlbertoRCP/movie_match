// 1-Click High-DPI (1200×675) Dark Obsidian & Warm Tungsten Cinema Ticket PNG Exporter.
// Inspired by F1-Prediction's export-card.js — renders directly on an offscreen HTML5 Canvas
// for instant download and sharing into group chats (zero external libraries).

const AXES_FALLBACK = [
  { label: 'ATMOSPHERE', value: 50 },
  { label: 'PACING', value: 50 },
  { label: 'REALITY', value: 50 },
  { label: 'EDGE', value: 50 },
  { label: 'SCALE', value: 50 },
  { label: 'ERA', value: 50 },
];

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let linesDrawn = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + linesDrawn * lineHeight);
      linesDrawn++;
      if (linesDrawn >= maxLines) return linesDrawn;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line && linesDrawn < maxLines) {
    ctx.fillText(line, x, y + linesDrawn * lineHeight);
    linesDrawn++;
  }
  return linesDrawn;
}

function drawRadar(ctx, cx, cy, R, datasets) {
  const axes = datasets[0]?.axes?.length === 6 ? datasets[0].axes : AXES_FALLBACK;
  const ptAt = (i, val) => {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
    const r = (Math.max(14, val) / 100) * R;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };

  // Concentric hexagon grid
  for (const lvl of [35, 68, 100]) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const [x, y] = ptAt(i, lvl);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = lvl === 100 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Spokes + Labels
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#a8a29e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 6; i++) {
    const [sx, sy] = ptAt(i, 100);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, sy);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.stroke();

    const [lx, ly] = ptAt(i, 124);
    const ax = axes[i];
    const lbl = (ax.value >= 55 && ax.posLabel ? ax.posLabel : ax.value <= 45 && ax.negLabel ? ax.negLabel : ax.label || '').toUpperCase();
    ctx.fillText(lbl, lx, ly);
  }

  // Draw each dataset polygon
  for (const ds of datasets) {
    if (!ds.axes || ds.axes.length !== 6) continue;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const [x, y] = ptAt(i, ds.axes[i].value ?? 50);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = ds.fill || 'rgba(229, 154, 77, 0.22)';
    ctx.fill();
    ctx.strokeStyle = ds.stroke || '#E59A4D';
    ctx.lineWidth = ds.dashed ? 2.2 : 2;
    if (ds.dashed) ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function exportScreeningTicketPNG({
  eyebrow = 'TONIGHT’S SCREENING PROGRAMME',
  recommendations = [],
  fingerprint = null,
  chemistry = null,
  roomCode = null,
  isMultiplayer = false,
}) {
  if (!recommendations.length) return;
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Obsidian screening-room ground
  ctx.fillStyle = '#0E0D0B';
  ctx.fillRect(0, 0, W, H);

  // Warm Tungsten top-left radial glow
  const glow = ctx.createRadialGradient(260, 80, 20, 260, 80, 560);
  glow.addColorStop(0, 'rgba(229, 154, 77, 0.14)');
  glow.addColorStop(1, 'rgba(14, 13, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let x = 120; x < W; x += 240) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Outer perimeter frame + Tungsten 35mm film-gate L-brackets
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = '#E59A4D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 72);
  ctx.lineTo(28, 28);
  ctx.lineTo(72, 28);
  ctx.moveTo(W - 72, H - 28);
  ctx.lineTo(W - 28, H - 28);
  ctx.lineTo(W - 28, H - 72);
  ctx.stroke();

  // Perforated vertical ticket tear line separating Feature (left) & Taste Fingerprint (right)
  const tearX = 760;
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = 'rgba(229, 154, 77, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tearX, 42);
  ctx.lineTo(tearX, H - 42);
  ctx.stroke();
  ctx.restore();

  // Semicircular punch notches
  ctx.fillStyle = '#0E0D0B';
  for (const ny of [28, H - 28]) {
    ctx.beginPath();
    ctx.arc(tearX, ny, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Header brand line
  ctx.fillStyle = '#E59A4D';
  ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  const badge = roomCode ? `MOVIE MATCH  //  ROOM ${roomCode}  ·  ${eyebrow}` : `MOVIE MATCH  //  ${eyebrow}`;
  ctx.fillText(badge, 62, 74);

  const [hero, ...runners] = recommendations;
  const heroMovie = hero.movie;
  const heroPct = isMultiplayer ? hero.groupScore : hero.matchPct;

  // Feature Presentation #1
  ctx.fillStyle = '#A8A29E';
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('FEATURE PRESENTATION  ·  #1 PICK', 62, 122);

  ctx.fillStyle = '#FAFAF9';
  ctx.font = '500 46px Georgia, "Newsreader", serif';
  const titleLines = wrapText(ctx, heroMovie.title, 62, 174, 520, 52, 2);
  const metaY = 174 + titleLines * 52 - 14;

  // Match Medallion on top-right of left column
  ctx.fillStyle = '#E59A4D';
  ctx.beginPath();
  ctx.roundRect(615, 114, 110, 74, 16);
  ctx.fill();
  ctx.fillStyle = '#141210';
  ctx.font = '600 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${heroPct}%`, 670, 155);
  ctx.font = '700 10px ui-monospace, monospace';
  ctx.fillText(isMultiplayer ? 'GROUP FIT' : 'MATCH', 670, 174);
  ctx.textAlign = 'left';

  // Meta line
  ctx.fillStyle = '#D6D3D1';
  ctx.font = '400 17px system-ui, -apple-system, sans-serif';
  const metaParts = [
    heroMovie.year || '—',
    heroMovie.runtime ? `${heroMovie.runtime}m` : null,
    heroMovie.voteAverage ? `★ ${heroMovie.voteAverage.toFixed(1)}` : null,
    heroMovie.directors?.[0] ? `Dir. ${heroMovie.directors[0]}` : null,
  ].filter(Boolean);
  ctx.fillText(metaParts.join(' · '), 62, metaY);

  // Why it won / summary
  if (hero.whyItWon?.summary) {
    ctx.fillStyle = '#A8A29E';
    ctx.font = '400 15px system-ui, -apple-system, sans-serif';
    wrapText(ctx, hero.whyItWon.summary, 62, metaY + 34, 650, 22, 2);
  }

  // Group compatibility bars (if multiplayer)
  let nextY = metaY + 102;
  if (isMultiplayer && hero.playerScores?.length) {
    ctx.fillStyle = '#E59A4D';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('ROOM COMPATIBILITY', 62, nextY);
    nextY += 18;
    const shown = hero.playerScores.slice(0, 4);
    for (const ps of shown) {
      ctx.fillStyle = '#E7E5E4';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText(ps.name.slice(0, 14), 62, nextY + 12);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.roundRect(190, nextY + 2, 430, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#E59A4D';
      ctx.beginPath();
      ctx.roundRect(190, nextY + 2, Math.max(12, (430 * ps.matchPct) / 100), 10, 5);
      ctx.fill();
      ctx.fillStyle = '#FAFAF9';
      ctx.font = '600 14px Georgia, serif';
      ctx.fillText(`${ps.matchPct}%`, 634, nextY + 12);
      nextY += 28;
    }
  }

  // Runners-up strip (#2 & #3)
  if (runners.length > 0) {
    const ry = Math.max(nextY + 24, 482);
    ctx.fillStyle = '#78716C';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('ALSO ON TONIGHT’S PROGRAMME', 62, ry);
    runners.slice(0, 2).forEach((item, i) => {
      const bx = 62 + i * 336;
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      ctx.roundRect(bx, ry + 14, 320, 74, 14);
      ctx.fill();
      ctx.fillStyle = '#E59A4D';
      ctx.font = '700 11px ui-monospace, monospace';
      const pct = isMultiplayer ? item.groupScore : item.matchPct;
      ctx.fillText(`PICK #${i + 2} · ${pct}%`, bx + 16, ry + 36);
      ctx.fillStyle = '#FAFAF9';
      ctx.font = '500 19px Georgia, serif';
      ctx.fillText(item.movie.title.slice(0, 25), bx + 16, ry + 62);
      ctx.fillStyle = '#A8A29E';
      ctx.font = '400 12px system-ui, sans-serif';
      ctx.fillText(
        `${item.movie.year ?? '—'}${item.movie.runtime ? ` · ${item.movie.runtime}m` : ''}`,
        bx + 16,
        ry + 80
      );
    });
  }

  // Right Ticket Stub: Taste Fingerprint Radar (Single or Multi-Player Overlaid!)
  ctx.fillStyle = '#E59A4D';
  ctx.font = '700 12px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    isMultiplayer ? 'GROUP TASTE CONSTELLATION' : 'TONIGHT’S TASTE FINGERPRINT',
    975,
    84
  );

  const datasets = [];
  if (chemistry?.playerFingerprints?.length) {
    chemistry.playerFingerprints.forEach((pf) => {
      datasets.push({
        axes: pf.fingerprint,
        stroke: pf.color,
        fill: `${pf.color}22`,
      });
    });
    if (chemistry.consensusFingerprint?.length === 6) {
      datasets.push({
        axes: chemistry.consensusFingerprint,
        stroke: '#FAFAF9',
        fill: 'rgba(250,250,249,0.07)',
        dashed: true,
      });
    }
  } else if (fingerprint?.length === 6) {
    datasets.push({
      axes: fingerprint,
      stroke: '#E59A4D',
      fill: 'rgba(229, 154, 77, 0.25)',
    });
  }

  drawRadar(ctx, 975, 290, 128, datasets);

  // Legend / Chemistry Callout on Right Stub
  ctx.textAlign = 'center';
  if (chemistry?.soulmates) {
    ctx.fillStyle = '#FAFAF9';
    ctx.font = '500 17px Georgia, serif';
    ctx.fillText(
      `${chemistry.soulmates.names[0]} & ${chemistry.soulmates.names[1]}`,
      975,
      482
    );
    ctx.fillStyle = '#E59A4D';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(`${chemistry.soulmates.similarityPct}% CINEMA SOULMATES`, 975, 502);
  }
  if (chemistry?.playerFingerprints?.length) {
    const namesLine = chemistry.playerFingerprints
      .slice(0, 4)
      .map((p) => p.name)
      .join('  ·  ');
    ctx.fillStyle = '#A8A29E';
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillText(namesLine, 975, 540);
  } else {
    ctx.fillStyle = '#A8A29E';
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillText('384D BGE-SMALL · ACTIVE LEARNING', 975, 504);
  }

  // Footer Stamp
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(168,162,158,0.6)';
  ctx.font = '500 11px ui-monospace, monospace';
  ctx.fillText('MOVIE MATCH V2 · THE LATE SCREENING PROGRAMME · DATA FROM TMDB', 62, H - 46);

  const safeSlug = heroMovie.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  const a = document.createElement('a');
  a.download = `movie-match-${safeSlug || 'programme'}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}
