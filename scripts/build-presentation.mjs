import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';

const ROOT = process.cwd();
const summaryPath = path.join(ROOT, 'data', 'basins_summary.json');
const manifestPath = path.join(ROOT, 'data', 'dataset_manifest.json');
const logPath = path.join(ROOT, 'logs', 'processing_pipeline.log');
const outPath = path.join(ROOT, 'docs', 'BasinWatch_Presentation.pptx');

const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const logLines = fs.readFileSync(logPath, 'utf8').trim().split('\n');
const basins = summary.basins;
const yamuna = basins.find((b) => b.id === 'yamuna-delhi') || basins[0];

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.333" x 7.5"
pptx.author = 'BasinWatch Project';
pptx.title = 'BasinWatch — Interactive Flood Mapping & Hydrology Explorer';
pptx.subject = 'Flood Mapping Project Presentation';

// Design palette matching BasinWatch web UI
const C = {
  ink: '0F172A',
  inkSoft: '334155',
  muted: '64748B',
  border: 'CBD5E1',
  borderLight: 'E2E8F0',
  bg: 'F8FAFC',
  white: 'FFFFFF',
  blue: '0284C7',
  blueDark: '0369A1',
  bluePale: 'E0F2FE',
  teal: '0D9488',
  amber: 'D97706',
  red: 'DC2626',
  skyLight: '38BDF8',
};

const FONT = 'Calibri';
const MONO = 'Consolas';

// Reserved blank square at the bottom-right corner on EVERY slide (user requested)
function addBottomSquare(slide, dark = false) {
  slide.addShape(pptx.ShapeType.rect, {
    x: 11.78,
    y: 5.95,
    w: 1.15,
    h: 1.15,
    fill: { color: dark ? '1E293B' : C.white, transparency: dark ? 15 : 0 },
    line: { color: dark ? '64748B' : '94A3B8', width: 1.25, dashType: 'dash' },
  });
}

function addSlideChrome(slide, sectionTitle, slideTitle, slideNum) {
  slide.background = { color: C.bg };
  // Top thin accent bar
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.08,
    fill: { color: C.blue },
    line: { color: C.blue, width: 0 },
  });
  // Section kicker
  slide.addText(sectionTitle.toUpperCase(), {
    x: 0.65,
    y: 0.38,
    w: 9.0,
    h: 0.25,
    fontFace: MONO,
    fontSize: 10,
    bold: true,
    color: C.blueDark,
    charSpacing: 1.2,
  });
  // Main title
  slide.addText(slideTitle, {
    x: 0.65,
    y: 0.64,
    w: 11.5,
    h: 0.52,
    fontFace: FONT,
    fontSize: 26,
    bold: true,
    color: C.ink,
  });
  // Subtle divider
  slide.addShape(pptx.ShapeType.line, {
    x: 0.65,
    y: 1.24,
    w: 12.0,
    h: 0,
    line: { color: C.borderLight, width: 1 },
  });
  // Quiet footer (kept clear of the bottom-right reserved square at x=11.78)
  slide.addText(`BasinWatch  ·  Flood Mapping & Hydrology Explorer  ·  Slide ${slideNum} of 9`, {
    x: 0.65,
    y: 6.72,
    w: 10.6,
    h: 0.3,
    fontFace: MONO,
    fontSize: 8.5,
    color: C.muted,
  });
  // Reserved empty square in bottom corner
  addBottomSquare(slide, false);
}

// ============================================================
// SLIDE 1 — TITLE SLIDE
// ============================================================
{
  const s = pptx.addSlide();
  s.background = { color: C.ink };

  // Clean architectural accent bar on top & subtle right geometric contour bars
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.12, fill: { color: C.blue }, line: { color: C.blue, width: 0 } });
  s.addShape(pptx.ShapeType.rect, { x: 9.8, y: 1.4, w: 2.9, h: 0.06, fill: { color: C.blue }, line: { color: C.blue, width: 0 } });
  s.addShape(pptx.ShapeType.rect, { x: 10.4, y: 1.65, w: 2.3, h: 0.06, fill: { color: C.teal }, line: { color: C.teal, width: 0 } });
  s.addShape(pptx.ShapeType.rect, { x: 10.9, y: 1.9, w: 1.8, h: 0.06, fill: { color: C.amber }, line: { color: C.amber, width: 0 } });

  // Kicker
  s.addText('GIS HYDROLOGY & FLOOD HAZARD PROJECT', {
    x: 0.85,
    y: 1.95,
    w: 8.5,
    h: 0.35,
    fontFace: MONO,
    fontSize: 12,
    bold: true,
    color: C.skyLight,
    charSpacing: 1.5,
  });

  // Main Wordmark
  s.addText('BasinWatch', {
    x: 0.85,
    y: 2.35,
    w: 9.5,
    h: 1.15,
    fontFace: FONT,
    fontSize: 56,
    bold: true,
    color: C.white,
  });

  // Subtitle
  s.addText('Interactive Flood Mapping, River Discharge Monitoring & Auditable Data Explorer', {
    x: 0.85,
    y: 3.55,
    w: 8.8,
    h: 0.8,
    fontFace: FONT,
    fontSize: 20,
    color: 'CBD5E1',
  });

  // Key stats line
  const stats = [
    { val: '4', lbl: 'Global River Basins' },
    { val: '480', lbl: 'Copernicus DEM Cells' },
    { val: '84', lbl: 'GloFAS Flow Records' },
    { val: '0', lbl: 'API Keys Required' },
  ];
  stats.forEach((st, i) => {
    const x = 0.85 + i * 2.55;
    s.addShape(pptx.ShapeType.line, { x, y: 4.85, w: 2.1, h: 0, line: { color: '334155', width: 1 } });
    s.addText(st.val, { x, y: 4.98, w: 2.1, h: 0.5, fontFace: MONO, fontSize: 24, bold: true, color: C.white });
    s.addText(st.lbl, { x, y: 5.46, w: 2.1, h: 0.3, fontFace: FONT, fontSize: 11, color: '94A3B8' });
  });

  // Metadata footer left
  s.addText('Source: Open-Meteo Copernicus DEM 90m  ·  GloFAS Flood API  ·  CRS EPSG:4326', {
    x: 0.85,
    y: 6.65,
    w: 9.8,
    h: 0.3,
    fontFace: MONO,
    fontSize: 9.5,
    color: '94A3B8',
  });

  // Reserved blank square at bottom right
  addBottomSquare(s, true);
}

// ============================================================
// SLIDE 2 — PROBLEM STATEMENT & OBJECTIVES
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '01 · Context', 'Problem Statement & Project Objectives', 2);

  // Left card: The Challenge
  s.addShape(pptx.ShapeType.rect, { x: 0.65, y: 1.65, w: 5.75, h: 4.05, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
  s.addText('Why Flood Mapping Matters', { x: 1.0, y: 1.98, w: 5.0, h: 0.4, fontFace: FONT, fontSize: 18, bold: true, color: C.ink });
  s.addText(
    [
      { text: '• Rapid urban expansion into river floodplains increases exposure to extreme monsoon and storm-surge events.\n\n', options: { color: C.inkSoft } },
      { text: '• Traditional GIS flood maps are often locked inside heavy desktop tools, expensive APIs, or static PDF reports.\n\n', options: { color: C.inkSoft } },
      { text: '• Decision-makers, researchers, and students need an instant, transparent web tool where both maps and raw data files can be verified.', options: { color: C.inkSoft } },
    ],
    { x: 1.0, y: 2.55, w: 5.05, h: 2.8, fontFace: FONT, fontSize: 14, lineSpacingMultiple: 1.18, valign: 'top' }
  );

  // Right column: 3 crisp objective rows
  const objectives = [
    { num: '01', title: 'Live Interactive Simulation', desc: 'Adjust water stage rise (+0.0 m to +6.0 m) across 4 major river basins to recompute inundated area, depth tiers, and exposed population instantly.' },
    { num: '02', title: 'Verified Open Data & Logs', desc: 'Every GeoJSON, CSV, JSON, and pipeline log file uses real Copernicus DEM 90m elevations and GloFAS river discharge with SHA-256 checksums.' },
    { num: '03', title: 'Zero-Key Cloud Deployment', desc: 'Keyless Esri basemaps, Open-Meteo APIs, and static bundle output deploy directly on Vercel from GitHub with no paid API keys or backend needed.' },
  ];

  objectives.forEach((obj, i) => {
    const y = 1.65 + i * 1.4;
    s.addShape(pptx.ShapeType.rect, { x: 6.75, y, w: 5.9, h: 1.22, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
    s.addText(obj.num, { x: 7.05, y: y + 0.24, w: 0.6, h: 0.45, fontFace: MONO, fontSize: 20, bold: true, color: C.blue });
    s.addText(obj.title, { x: 7.72, y: y + 0.18, w: 4.65, h: 0.34, fontFace: FONT, fontSize: 14.5, bold: true, color: C.ink });
    s.addText(obj.desc, { x: 7.72, y: y + 0.54, w: 4.65, h: 0.56, fontFace: FONT, fontSize: 11.5, color: C.muted, lineSpacingMultiple: 1.15 });
  });
}

// ============================================================
// SLIDE 3 — SYSTEM ARCHITECTURE & PIPELINE
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '02 · Architecture', 'End-to-End Hydrological Data Pipeline', 3);

  const stages = [
    { step: 'STAGE 1', title: 'Open Data APIs', color: C.blueDark, items: ['Copernicus DEM 90m\n(Open-Meteo Elevation)', 'GloFAS Discharge m³/s\n(Main-stem snapped)', '14d Past + 7d Forecast\nPrecipitation Totals'] },
    { step: 'STAGE 2', title: 'Hydrological Model', color: C.teal, items: ['EPSG:4326 Study Grids\n(120 cells / basin)', 'Haversine River Distance\n& Local Datum Elev.', 'HAND-Proxy Depth &\nHazard Classification'] },
    { step: 'STAGE 3', title: 'Verified Outputs', color: C.amber, items: ['GeoJSON Polygons,\nRivers & Shelters', 'CSV Stations, DEM &\nHydrology Timeseries', 'SHA-256 Manifest &\nprocessing_pipeline.log'] },
    { step: 'STAGE 4', title: 'Web App (Vercel)', color: C.ink, items: ['React 19 + TypeScript\n+ Leaflet Mapping', 'Recharts Hydrographs &\nHypsometric Curves', 'In-Browser File Viewer\n& Live API Refresh'] },
  ];

  stages.forEach((st, idx) => {
    const x = 0.65 + idx * 3.06;
    s.addShape(pptx.ShapeType.rect, { x, y: 1.8, w: 2.75, h: 3.4, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
    s.addShape(pptx.ShapeType.rect, { x, y: 1.8, w: 2.75, h: 0.55, fill: { color: st.color }, line: { color: st.color, width: 0 } });
    s.addText(st.step, { x: x + 0.18, y: 1.93, w: 2.35, h: 0.28, fontFace: MONO, fontSize: 10.5, bold: true, color: C.white });
    s.addText(st.title, { x: x + 0.2, y: 2.55, w: 2.35, h: 0.38, fontFace: FONT, fontSize: 15, bold: true, color: C.ink });

    st.items.forEach((it, j) => {
      s.addText(`• ${it}`, {
        x: x + 0.2,
        y: 3.05 + j * 0.68,
        w: 2.35,
        h: 0.62,
        fontFace: FONT,
        fontSize: 11.2,
        color: C.inkSoft,
        lineSpacingMultiple: 1.15,
      });
    });

    if (idx < stages.length - 1) {
      s.addText('→', { x: x + 2.76, y: 3.25, w: 0.3, h: 0.45, fontFace: FONT, fontSize: 22, bold: true, color: C.muted, align: 'center' });
    }
  });

  // Bottom note strip
  s.addShape(pptx.ShapeType.rect, { x: 0.65, y: 5.55, w: 10.65, h: 0.72, fill: { color: C.bluePale }, line: { color: 'BAE6FD', width: 1 } });
  s.addText('Tech Stack:  React 19  ·  TypeScript  ·  Vite 8  ·  Tailwind CSS v4  ·  Leaflet  ·  Recharts  ·  Esri Keyless Tiles  ·  Open-Meteo APIs  ·  GitHub + Vercel', {
    x: 0.9,
    y: 5.75,
    w: 10.15,
    h: 0.34,
    fontFace: MONO,
    fontSize: 10,
    bold: true,
    color: C.blueDark,
  });
}

// ============================================================
// SLIDE 4 — SCIENTIFIC METHODOLOGY
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '03 · Methodology', 'HAND-Proxy Flood Depth Model & Hazard Ramp', 4);

  // Equation Box 1
  s.addShape(pptx.ShapeType.rect, { x: 0.65, y: 1.65, w: 5.8, h: 1.75, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
  s.addText('Height Above Nearest Drainage (HAND)', { x: 0.95, y: 1.88, w: 5.2, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: C.ink });
  s.addText('HAND = max(0, DEM_cell − DEM_river) + 0.28 × d_km', {
    x: 0.95,
    y: 2.34,
    w: 5.2,
    h: 0.44,
    fontFace: MONO,
    fontSize: 12.5,
    bold: true,
    color: C.blueDark,
  });
  s.addText('Combines real Copernicus DEM 90m relief above the nearest river node with Haversine distance decay (d_km) from the river centerline.', {
    x: 0.95,
    y: 2.8,
    w: 5.2,
    h: 0.48,
    fontFace: FONT,
    fontSize: 11,
    color: C.muted,
  });

  // Equation Box 2
  s.addShape(pptx.ShapeType.rect, { x: 6.8, y: 1.65, w: 5.85, h: 1.75, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
  s.addText('Simulated Flood Depth per Cell', { x: 7.1, y: 1.88, w: 5.2, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: C.ink });
  s.addText('depth(m) = max(0, S − k × HAND)', {
    x: 7.1,
    y: 2.34,
    w: 5.2,
    h: 0.44,
    fontFace: MONO,
    fontSize: 13.5,
    bold: true,
    color: C.teal,
  });
  s.addText('Where S is water stage rise (0–6 m) and attenuation k varies by return period: k = 0.82 (25-Yr), k = 0.72 (100-Yr), k = 0.65 (Extreme).', {
    x: 7.1,
    y: 2.8,
    w: 5.2,
    h: 0.48,
    fontFace: FONT,
    fontSize: 11,
    color: C.muted,
  });

  // Hazard ramp visual cards
  s.addText('Flood Depth Hazard Classification', { x: 0.65, y: 3.75, w: 6, h: 0.35, fontFace: FONT, fontSize: 15, bold: true, color: C.ink });

  const tiers = [
    { name: 'Dry', range: '≤ 0.05 m', color: 'CBD5E1', desc: 'Safe / Above flood stage' },
    { name: 'Low', range: '0.05 – 0.80 m', color: C.skyLight, desc: 'Street & crop ponding' },
    { name: 'Moderate', range: '0.80 – 2.00 m', color: C.blue, desc: 'Road closures & ground floors' },
    { name: 'High', range: '2.00 – 3.50 m', color: C.amber, desc: 'Evacuation & power disruption' },
    { name: 'Severe', range: '> 3.50 m', color: C.red, desc: 'Critical structural danger' },
  ];

  tiers.forEach((t, i) => {
    const x = 0.65 + i * 2.43;
    s.addShape(pptx.ShapeType.rect, { x, y: 4.2, w: 2.22, h: 1.5, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
    s.addShape(pptx.ShapeType.rect, { x, y: 4.2, w: 2.22, h: 0.22, fill: { color: t.color }, line: { color: t.color, width: 0 } });
    s.addText(t.name, { x: x + 0.16, y: 4.55, w: 1.9, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: C.ink });
    s.addText(t.range, { x: x + 0.16, y: 4.88, w: 1.9, h: 0.28, fontFace: MONO, fontSize: 11, color: C.blueDark });
    s.addText(t.desc, { x: x + 0.16, y: 5.2, w: 1.9, h: 0.42, fontFace: FONT, fontSize: 10.5, color: C.muted });
  });
}

// ============================================================
// SLIDE 5 — FOUR GLOBAL STUDY BASINS COMPARISON (CHART + TABLE)
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '04 · Global Study Basins', '100-Year Flood Extent Comparison (Real DEM Data)', 5);

  // Native editable PowerPoint Bar Chart
  s.addChart(
    pptx.ChartType.bar,
    [
      {
        name: 'Study Area (km²)',
        labels: basins.map((b) => b.name),
        values: basins.map((b) => b.stats.totalStudyAreaKm2),
      },
      {
        name: '100-Yr Inundated (km²)',
        labels: basins.map((b) => b.name),
        values: basins.map((b) => b.stats.inundated100yrKm2),
      },
    ],
    {
      x: 0.65,
      y: 1.65,
      w: 6.3,
      h: 4.35,
      barDir: 'col',
      barGrouping: 'clustered',
      chartColors: ['CBD5E1', C.blue],
      showLegend: true,
      legendPos: 't',
      legendFontSize: 10,
      showTitle: false,
      valAxisTitle: 'Area (km²)',
      valAxisTitleFontSize: 10,
      catAxisLabelFontSize: 10,
      valAxisLabelFontSize: 9.5,
      valGridLine: { color: C.borderLight, style: 'dash' },
      dataLabelPosition: 'outEnd',
      showValue: true,
      dataLabelFontSize: 8.5,
      dataLabelColor: C.inkSoft,
    }
  );

  // Summary Table on Right
  const rows = [
    [
      { text: 'Basin', options: { bold: true, fill: { color: C.ink }, color: C.white } },
      { text: 'DEM (m)', options: { bold: true, fill: { color: C.ink }, color: C.white, align: 'right' } },
      { text: '100-Yr\nkm²', options: { bold: true, fill: { color: C.ink }, color: C.white, align: 'right' } },
      { text: 'Flow\nm³/s', options: { bold: true, fill: { color: C.ink }, color: C.white, align: 'right' } },
    ],
    ...basins.map((b, i) => [
      { text: `${b.name}\n${b.country}`, options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, color: C.ink, fontSize: 10 } },
      { text: `${b.stats.minElevationM}–${b.stats.maxElevationM}`, options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, align: 'right', fontFace: MONO, fontSize: 10 } },
      { text: `${b.stats.inundated100yrKm2.toFixed(1)}`, options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, align: 'right', fontFace: MONO, fontSize: 10, bold: true, color: C.blueDark } },
      { text: `${b.stats.latestDischargeM3s}`, options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, align: 'right', fontFace: MONO, fontSize: 10 } },
    ]),
  ];

  s.addTable(rows, {
    x: 7.2,
    y: 1.9,
    w: 5.45,
    border: { type: 'solid', pt: 0.75, color: C.borderLight },
    colW: [2.15, 1.15, 1.05, 1.1],
    rowH: [0.55, 0.72, 0.72, 0.72, 0.72],
    valign: 'middle',
    fontFace: FONT,
    fontSize: 10,
  });

  s.addText('Note: River discharge values come from snapped GloFAS main-stem grid cells via Open-Meteo Flood API.', {
    x: 7.2,
    y: 5.42,
    w: 5.45,
    h: 0.45,
    fontFace: FONT,
    fontSize: 10,
    italic: true,
    color: C.muted,
  });
}

// ============================================================
// SLIDE 6 — CASE STUDY: YAMUNA FLOODPLAIN, DELHI
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '05 · Case Study', `${yamuna.name} — ${yamuna.region}`, 6);

  // 4 KPI Cards across top
  const kpis = [
    { label: 'DEM Elevation Range', val: `${yamuna.stats.minElevationM}–${yamuna.stats.maxElevationM} m`, sub: `Mean ${yamuna.stats.meanElevationM} m` },
    { label: '100-Yr Inundated Area', val: `${yamuna.stats.inundated100yrKm2.toFixed(1)} km²`, sub: `${((yamuna.stats.inundated100yrKm2 / yamuna.stats.totalStudyAreaKm2) * 100).toFixed(1)}% of study grid` },
    { label: 'Peak 100-Yr Depth', val: `${yamuna.stats.peakDepth100yrM.toFixed(2)} m`, sub: `Stage +${yamuna.returnStages['100yr']} m` },
    { label: 'Latest GloFAS Flow', val: `${yamuna.stats.latestDischargeM3s} m³/s`, sub: `21d peak ${yamuna.stats.peak21dDischargeM3s} m³/s` },
  ];

  kpis.forEach((k, i) => {
    const x = 0.65 + i * 3.06;
    s.addShape(pptx.ShapeType.rect, { x, y: 1.6, w: 2.82, h: 1.15, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
    s.addText(k.label, { x: x + 0.18, y: 1.76, w: 2.46, h: 0.25, fontFace: FONT, fontSize: 10.5, color: C.muted });
    s.addText(k.val, { x: x + 0.18, y: 2.02, w: 2.46, h: 0.38, fontFace: MONO, fontSize: 18, bold: true, color: C.ink });
    s.addText(k.sub, { x: x + 0.18, y: 2.4, w: 2.46, h: 0.24, fontFace: MONO, fontSize: 9.5, color: C.blueDark });
  });

  // Left: Stage vs Inundation Hypsometric Curve (native line chart)
  s.addText('Hypsometric Curve: Water Stage Rise vs. % Basin Inundated', {
    x: 0.65,
    y: 3.02,
    w: 6.2,
    h: 0.3,
    fontFace: FONT,
    fontSize: 12.5,
    bold: true,
    color: C.ink,
  });
  s.addChart(
    pptx.ChartType.line,
    [
      {
        name: 'Basin Inundated (%)',
        labels: yamuna.hypsometricCurve.map((p) => `+${p.stageM}m`),
        values: yamuna.hypsometricCurve.map((p) => p.percentBasin),
      },
    ],
    {
      x: 0.65,
      y: 3.35,
      w: 6.2,
      h: 2.85,
      chartColors: [C.blue],
      showLegend: false,
      valAxisTitle: '% Inundated',
      valAxisTitleFontSize: 9.5,
      catAxisLabelFontSize: 8.5,
      valAxisLabelFontSize: 9,
      valGridLine: { color: C.borderLight, style: 'dash' },
      lineSize: 2.5,
      showMarker: true,
      markerSize: 5,
    }
  );

  // Right: Land Cover Exposure Table
  s.addText('100-Year Land Cover Exposure Breakdown', {
    x: 7.15,
    y: 3.02,
    w: 5.5,
    h: 0.3,
    fontFace: FONT,
    fontSize: 12.5,
    bold: true,
    color: C.ink,
  });
  const lcRows = [
    [
      { text: 'Land Cover Class', options: { bold: true, fill: { color: C.ink }, color: C.white, fontSize: 9.5 } },
      { text: 'Area km²', options: { bold: true, fill: { color: C.ink }, color: C.white, align: 'right', fontSize: 9.5 } },
      { text: 'Share', options: { bold: true, fill: { color: C.ink }, color: C.white, align: 'right', fontSize: 9.5 } },
    ],
    ...yamuna.landCoverExposure.map((r, i) => [
      { text: r.land_cover, options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, fontSize: 9.5, color: C.ink } },
      { text: r.inundated_km2_100yr.toFixed(2), options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, align: 'right', fontFace: MONO, fontSize: 9.5 } },
      { text: `${r.share_pct.toFixed(1)}%`, options: { fill: { color: i % 2 === 0 ? C.white : C.bg }, align: 'right', fontFace: MONO, fontSize: 9.5, color: C.blueDark } },
    ]),
  ];
  s.addTable(lcRows, {
    x: 7.15,
    y: 3.4,
    w: 5.5,
    border: { type: 'solid', pt: 0.75, color: C.borderLight },
    colW: [3.2, 1.2, 1.1],
    rowH: [0.42, 0.44, 0.44, 0.44, 0.44, 0.44],
    valign: 'middle',
    fontFace: FONT,
  });
}

// ============================================================
// SLIDE 7 — APPLICATION MODULES & INTERACTIVE FEATURES
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '06 · Web Platform', 'Four Interactive Modules in BasinWatch', 7);

  const cards = [
    {
      num: '01',
      title: 'Flood Map Console',
      accent: C.blue,
      bullets: [
        'Keyless Esri basemaps: Light Gray Canvas, Satellite & Topo',
        'Return scenarios: Normal, 25-Yr, 100-Yr, Extreme + stage slider',
        'Layer toggles: inundation, rivers, gauges, shelters, DEM labels',
        'Click any cell to inspect DEM, HAND & depth; upload GeoJSON',
      ],
    },
    {
      num: '02',
      title: 'Hydrology Analytics',
      accent: C.teal,
      bullets: [
        '21-day GloFAS river discharge hydrograph & ensemble max',
        'Daily precipitation & 7-day rainfall forecast bar chart',
        'Interactive hypsometric curve computed from real DEM grid',
        'One-click live API refresh directly from Open-Meteo',
      ],
    },
    {
      num: '03',
      title: 'Data Files Explorer',
      accent: C.amber,
      bullets: [
        'Browse all verified files across data/, logs/, docs/ & scripts/',
        'Switch CSV files between formatted Table View and Raw text',
        'Copy full SHA-256 checksums for integrity verification',
        'Direct single-file downloads (GeoJSON, CSV, JSON, LOG, MD)',
      ],
    },
    {
      num: '04',
      title: 'Project Logs & Audit Trail',
      accent: C.ink,
      bullets: [
        'Real on-disk logs/processing_pipeline.log build execution record',
        'Live session log tracking API calls, computations & exports',
        'Filter by severity level (INFO, API, COMPUTE, EXPORT, ERROR)',
        'Export session or pipeline logs as .LOG or .JSON',
      ],
    },
  ];

  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 0.65 + col * 6.1;
    const y = 1.65 + row * 2.22;

    s.addShape(pptx.ShapeType.rect, { x, y, w: 5.8, h: 1.98, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
    s.addShape(pptx.ShapeType.rect, { x, y, w: 5.8, h: 0.08, fill: { color: c.accent }, line: { color: c.accent, width: 0 } });
    s.addText(`${c.num}  ·  ${c.title}`, { x: x + 0.28, y: y + 0.22, w: 5.2, h: 0.35, fontFace: FONT, fontSize: 15, bold: true, color: C.ink });
    s.addText(
      c.bullets.map((b) => ({ text: `• ${b}\n`, options: { color: C.inkSoft } })),
      { x: x + 0.28, y: y + 0.65, w: 5.25, h: 1.2, fontFace: FONT, fontSize: 11.2, lineSpacingMultiple: 1.25 }
    );
  });
}

// ============================================================
// SLIDE 8 — DATA INTEGRITY, FILES & LOGS
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '07 · Auditability', 'Verified Datasets, Checksums & Pipeline Logs', 8);

  const fileRows = [
    [
      { text: 'Dataset / File', options: { bold: true, fill: { color: C.ink }, color: C.white, fontSize: 9.5 } },
      { text: 'Format', options: { bold: true, fill: { color: C.ink }, color: C.white, fontSize: 9.5 } },
      { text: 'Records', options: { bold: true, fill: { color: C.ink }, color: C.white, align: 'right', fontSize: 9.5 } },
      { text: 'CRS', options: { bold: true, fill: { color: C.ink }, color: C.white, fontSize: 9.5 } },
    ],
    ['data/*_flood_zones.geojson (×4)', 'GeoJSON', '480', 'EPSG:4326'],
    ['data/elevation_grid_samples.csv', 'CSV', '480', 'EPSG:4326'],
    ['data/hydrology_timeseries.csv', 'CSV', '84', 'Tabular'],
    ['data/gauge_stations.csv', 'CSV', '14', 'EPSG:4326'],
    ['data/evacuation_shelters.geojson', 'GeoJSON', '13', 'EPSG:4326'],
    ['data/land_cover_exposure.csv', 'CSV', '20', 'Tabular'],
    ['data/river_networks.geojson', 'GeoJSON', '4', 'EPSG:4326'],
    ['logs/processing_pipeline.log', 'LOG', `${logLines.length}`, 'UTF-8'],
  ].map((row, rIdx) => {
    if (rIdx === 0) return row;
    const bg = rIdx % 2 === 1 ? C.white : C.bg;
    return [
      { text: row[0], options: { fill: { color: bg }, fontFace: MONO, fontSize: 9.2, color: C.ink } },
      { text: row[1], options: { fill: { color: bg }, fontSize: 9.2, color: C.blueDark } },
      { text: row[2], options: { fill: { color: bg }, align: 'right', fontFace: MONO, fontSize: 9.2 } },
      { text: row[3], options: { fill: { color: bg }, fontFace: MONO, fontSize: 9.2, color: C.muted } },
    ];
  });

  s.addTable(fileRows, {
    x: 0.65,
    y: 1.68,
    w: 6.55,
    border: { type: 'solid', pt: 0.75, color: C.borderLight },
    colW: [3.4, 1.0, 0.95, 1.2],
    rowH: [0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42],
    valign: 'middle',
  });

  // Right: Real Pipeline Log Excerpt Console
  s.addShape(pptx.ShapeType.rect, { x: 7.45, y: 1.68, w: 5.2, h: 3.78, fill: { color: C.ink }, line: { color: C.ink, width: 0 } });
  s.addText('logs/processing_pipeline.log (excerpt)', {
    x: 7.72,
    y: 1.88,
    w: 4.6,
    h: 0.3,
    fontFace: MONO,
    fontSize: 9.5,
    bold: true,
    color: C.skyLight,
  });

  const sampleLogs = [
    logLines[0] || '',
    logLines.find((l) => l.includes('DEM stats') && l.includes('yamuna')) || '',
    logLines.find((l) => l.includes('GLOFAS') && l.includes('latest=') && l.includes('yamuna')) || '',
    logLines.find((l) => l.includes('MODEL') && l.includes('yamuna')) || '',
    logLines.find((l) => l.includes('CHECKSUM') && l.includes('elevation_grid')) || '',
    logLines[logLines.length - 1] || '',
  ]
    .filter(Boolean)
    .map((l) => l.replace(/^\[[^\]]+\]\s*/, ''))
    .join('\n\n');

  s.addText(sampleLogs, {
    x: 7.72,
    y: 2.32,
    w: 4.65,
    h: 2.95,
    fontFace: MONO,
    fontSize: 8.6,
    color: 'E2E8F0',
    lineSpacingMultiple: 1.15,
    valign: 'top',
  });

  s.addText(`Manifest total: ${manifest.files.length} checksummed files  ·  Reproducible via: node scripts/build-datasets.mjs`, {
    x: 0.65,
    y: 5.72,
    w: 10.6,
    h: 0.35,
    fontFace: MONO,
    fontSize: 9.5,
    color: C.muted,
  });
}

// ============================================================
// SLIDE 9 — DEPLOYMENT, FUTURE SCOPE & THANK YOU
// ============================================================
{
  const s = pptx.addSlide();
  addSlideChrome(s, '08 · Deployment & Roadmap', 'Live Deployment & Future Enhancements', 9);

  // Left: Deployment Card
  s.addShape(pptx.ShapeType.rect, { x: 0.65, y: 1.7, w: 5.6, h: 3.1, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
  s.addText('Production Deployment (GitHub → Vercel)', { x: 0.95, y: 1.98, w: 5.0, h: 0.35, fontFace: FONT, fontSize: 15, bold: true, color: C.ink });
  s.addText(
    'Framework Preset:   Vite\nBuild Command:      npm run build\nOutput Directory:   dist\nInstall Command:    npm install\nAPI Keys Required:  None (0 secrets)',
    { x: 0.95, y: 2.52, w: 5.0, h: 1.3, fontFace: MONO, fontSize: 11.2, color: C.inkSoft, lineSpacingMultiple: 1.35 }
  );
  s.addText('Live URL:  https://flood-map-red.vercel.app', {
    x: 0.95,
    y: 4.12,
    w: 5.0,
    h: 0.35,
    fontFace: MONO,
    fontSize: 11,
    bold: true,
    color: C.blueDark,
  });

  // Right: Future Scope
  s.addShape(pptx.ShapeType.rect, { x: 6.55, y: 1.7, w: 6.1, h: 3.1, fill: { color: C.white }, line: { color: C.borderLight, width: 1 } });
  s.addText('Future Enhancements', { x: 6.85, y: 1.98, w: 5.4, h: 0.35, fontFace: FONT, fontSize: 15, bold: true, color: C.ink });
  s.addText(
    [
      { text: '1. Sentinel-1 SAR Flood Masks: ', options: { bold: true, color: C.ink } },
      { text: 'Overlay radar-derived observed flood extent for validation.\n\n', options: { color: C.inkSoft } },
      { text: '2. High-Resolution LiDAR DEMs: ', options: { bold: true, color: C.ink } },
      { text: 'Upgrade from 90m to sub-5m urban terrain grids.\n\n', options: { color: C.inkSoft } },
      { text: '3. Automated Alert Thresholds: ', options: { bold: true, color: C.ink } },
      { text: 'Push SMS/email warnings when GloFAS flow crosses danger levels.\n\n', options: { color: C.inkSoft } },
      { text: '4. Historical Event Replay: ', options: { bold: true, color: C.ink } },
      { text: 'Animate past major floods (e.g., Delhi 2023, Harvey 2017).', options: { color: C.inkSoft } },
    ],
    { x: 6.85, y: 2.48, w: 5.5, h: 2.1, fontFace: FONT, fontSize: 11.5, lineSpacingMultiple: 1.15 }
  );

  // Closing Banner (stops cleanly left of the bottom-right reserved square)
  s.addShape(pptx.ShapeType.rect, { x: 0.65, y: 5.15, w: 10.65, h: 1.25, fill: { color: C.ink }, line: { color: C.ink, width: 0 } });
  s.addText('Thank You — Questions & Live Demo', { x: 1.0, y: 5.42, w: 9.8, h: 0.45, fontFace: FONT, fontSize: 22, bold: true, color: C.white });
  s.addText('BasinWatch  ·  Open data, transparent methodology, ready for live exploration.', {
    x: 1.0,
    y: 5.88,
    w: 9.8,
    h: 0.3,
    fontFace: MONO,
    fontSize: 10.5,
    color: C.skyLight,
  });
}

await pptx.writeFile({ fileName: outPath });
const stat = fs.statSync(outPath);
console.log(`[PPTX] Generated ${outPath} (${stat.size} bytes, 9 slides, reserved blank bottom-right square on every slide)`);
