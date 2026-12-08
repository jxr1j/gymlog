import { Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts';

/** Single-series charts on the dark card surface (#18181b). Colour validated: #338ced, ≥ 3:1. */
export const SERIES = '#338ced';
const GRID = '#27272a';
const AXIS_TEXT = '#a1a1aa';
const TICK = { fill: AXIS_TEXT, fontSize: 12 };

export interface ChartPoint {
  x: number;
  value: number;
}

function compact(n: number): string {
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 1000)}K`;
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

function ChartTooltip({
  active,
  payload,
  formatX,
  formatValue,
}: {
  active?: boolean;
  payload?: { payload: ChartPoint }[];
  formatX: (x: number) => string;
  formatValue: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm shadow-lg">
      <p className="text-zinc-400">{formatX(p.x)}</p>
      <p className="font-semibold text-zinc-100">{formatValue(p.value)}</p>
    </div>
  );
}

export function WeeklyBars({
  data,
  formatX,
  formatValue,
  tooltipX = formatX,
  height = 220,
}: {
  data: ChartPoint[];
  formatX: (x: number) => string;
  formatValue: (v: number) => string;
  tooltipX?: (x: number) => string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
        <XAxis dataKey="x" tickFormatter={formatX} tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
        <YAxis tickFormatter={compact} tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.06)', stroke: 'none' }}
          content={(props) => <ChartTooltip {...(props as object)} formatX={tooltipX} formatValue={formatValue} />}
        />
        <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendLine({
  data,
  formatX,
  formatValue,
  reference,
  tooltipX = formatX,
  integer = false,
  height = 220,
}: {
  data: ChartPoint[];
  formatX: (x: number) => string;
  formatValue: (v: number) => string;
  reference?: number;
  tooltipX?: (x: number) => string;
  /** whole-number values (reps, sets): no fractional axis ticks */
  integer?: boolean;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
        <XAxis
          dataKey="x"
          type="number"
          scale="time"
          domain={['dataMin', 'dataMax']}
          tickFormatter={formatX}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          minTickGap={28}
        />
        <YAxis tickFormatter={compact} tick={TICK} tickLine={false} axisLine={false} domain={['auto', 'auto']} allowDecimals={!integer} width={44} />
        {reference !== undefined && <ReferenceLine y={reference} stroke="#52525b" strokeWidth={1} />}
        <Tooltip
          cursor={{ stroke: '#52525b', strokeWidth: 1 }}
          content={(props) => <ChartTooltip {...(props as object)} formatX={tooltipX} formatValue={formatValue} />}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={SERIES}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          dot={data.length <= 24 ? { r: 4, fill: SERIES, stroke: '#18181b', strokeWidth: 2 } : false}
          activeDot={{ r: 6, fill: SERIES, stroke: '#18181b', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Tiny line without axes for overview cards; the last point is marked. */
export function Sparkline({ values, height = 40 }: { values: number[]; height?: number }) {
  if (values.length < 2) return <div style={{ height }} />;
  const w = 100;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  // a flat series sits in the middle instead of on the floor
  const y = (v: number) => (span ? height - 5 - ((v - min) / span) * (height - 10) : height / 2);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, y(v)] as const);
  const last = pts[pts.length - 1];
  return (
    <div className="relative" style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <polyline
          points={pts.map(([x, y]) => `${x},${y}`).join(' ')}
          fill="none"
          stroke={SERIES}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-zinc-900"
        style={{ left: `${last[0]}%`, top: last[1], background: SERIES }}
      />
    </div>
  );
}

export interface WeightPoint {
  x: number;
  kg?: number;
  trend?: number;
}

function WeightTooltip({ active, payload, formatX }: { active?: boolean; payload?: { payload: WeightPoint }[]; formatX: (x: number) => string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const kg = (v: number) => `${String(Math.round(v * 10) / 10).replace('.', ',')} kg`;
  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm shadow-lg">
      <p className="text-zinc-400">{formatX(p.x)}</p>
      {p.kg !== undefined && <p className="text-zinc-200">Messung: {kg(p.kg)}</p>}
      {p.trend !== undefined && <p className="font-semibold text-zinc-100">Ø 7 Tage: {kg(p.trend)}</p>}
    </div>
  );
}

/** Weigh-ins as subdued dots, the 7-day average as the line on top. */
export function WeightChart({ data, formatX, tooltipX = formatX, height = 240 }: { data: WeightPoint[]; formatX: (x: number) => string; tooltipX?: (x: number) => string; height?: number }) {
  const showDots = data.filter((d) => d.kg !== undefined).length <= 120;
  // whole-kilogram ticks with a little headroom
  const values = data.flatMap((d) => [d.kg, d.trend]).filter((v): v is number => v !== undefined);
  const lo = Math.floor(Math.min(...values) - 0.3);
  const hi = Math.ceil(Math.max(...values) + 0.3);
  const step = Math.max(1, Math.ceil((hi - lo) / 5));
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t);
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis dataKey="x" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatX} tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={28} />
          <YAxis
            tickFormatter={(v: number) => String(v)}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            domain={[lo, ticks[ticks.length - 1]]}
            ticks={ticks}
            width={44}
          />
          <Tooltip cursor={{ stroke: '#52525b', strokeWidth: 1 }} content={(props) => <WeightTooltip {...(props as object)} formatX={tooltipX} />} />
          {showDots && <Scatter dataKey="kg" fill={SERIES} fillOpacity={0.4} shape="circle" isAnimationActive={false} />}
          <Line type="monotone" dataKey="trend" stroke={SERIES} strokeWidth={2} dot={false} activeDot={{ r: 5, fill: SERIES, stroke: '#18181b', strokeWidth: 2 }} connectNulls isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-2 flex items-center gap-4 text-xs text-zinc-400" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: SERIES, opacity: 0.4 }} /> Messung
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ background: SERIES }} /> Ø 7 Tage
        </span>
      </div>
    </div>
  );
}
