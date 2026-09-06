import React, { useState } from "react";

export interface DataPoint {
  timestamp: string;
  value: number;
  label?: string;
}

export interface MetricsChartProps {
  data: DataPoint[];
  title: string;
  unit: string;
  strokeColor?: string;
  fillGradientId: string;
  gradientFrom: string;
  gradientTo: string;
  maxValue?: number;
  height?: number;
  live?: boolean;
}

export const MetricsChart: React.FC<MetricsChartProps> = ({
  data,
  title,
  unit,
  strokeColor = "#06b6d4",
  fillGradientId,
  gradientFrom,
  gradientTo,
  maxValue,
  height = 180,
  live = false,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const viewBoxWidth = 600;
  const viewBoxHeight = height;
  const padding = { top: 20, right: 20, bottom: 25, left: 45 };

  const chartWidth = viewBoxWidth - padding.left - padding.right;
  const chartHeight = viewBoxHeight - padding.top - padding.bottom;

  const dataValues = data.map((d) => d.value);
  const minVal = 0;
  const computedMax = Math.max(...dataValues, 1);
  const maxVal = maxValue !== undefined && maxValue > 0 ? Math.max(maxValue, computedMax) : Math.ceil(computedMax * 1.15);

  const points = data.map((d, index) => {
    const x =
      data.length > 1
        ? padding.left + (index / (data.length - 1)) * chartWidth
        : padding.left + chartWidth / 2;
    const normY = (d.value - minVal) / (maxVal - minVal || 1);
    const y = padding.top + chartHeight - normY * chartHeight;
    return { x, y, value: d.value, timestamp: d.timestamp, label: d.label };
  });

  const linePath =
    points.length === 0
      ? ""
      : points.length === 1
      ? `M ${points[0].x - 10} ${points[0].y} L ${points[0].x + 10} ${points[0].y}`
      : points.reduce((acc, p, idx) => `${acc} ${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`, "");

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padding.top + chartHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padding.top + chartHeight).toFixed(1)} Z`
      : "";

  const latestVal = data.length > 0 ? data[data.length - 1].value : null;

  // Grid line ticks
  const ticks = [0, 0.25, 0.5, 0.75, 1.0];

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg backdrop-blur-md transition-all hover:border-slate-700/80">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold tracking-wide text-slate-200">{title}</h4>
          {live && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
              </span>
              LIVE
            </span>
          )}
        </div>
        <div className="font-mono text-base font-bold tracking-tight text-white">
          {latestVal !== null ? (
            <span>
              {unit === "%" ? latestVal.toFixed(1) : latestVal.toFixed(1)} <span className="text-xs font-normal text-latte-500">{unit}</span>
            </span>
          ) : (
            <span className="text-xs font-normal text-latte-600">--</span>
          )}
        </div>
      </div>

      {/* SVG Chart */}
      <div className="relative w-full">
        {data.length === 0 ? (
          <div
            style={{ height: `${height}px` }}
            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 text-center"
          >
            <svg
              className="mb-2 h-6 w-6 text-latte-700 animate-pulse"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
            <p className="text-xs font-medium text-latte-500">Waiting for container metrics...</p>
            <p className="text-[11px] text-latte-700">Docker Engine API stream active</p>
          </div>
        ) : (
          <svg
            className="w-full overflow-visible"
            viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
            onMouseLeave={() => { setHoveredIndex(null); }}
          >
            <defs>
              <linearGradient id={fillGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={gradientFrom} />
                <stop offset="100%" stopColor={gradientTo} />
              </linearGradient>
            </defs>

            {/* Grid lines & Y-axis labels */}
            {ticks.map((t, i) => {
              const yVal = padding.top + chartHeight - t * chartHeight;
              const labelVal = minVal + t * (maxVal - minVal);
              return (
                <g key={i}>
                  <line
                    x1={padding.left}
                    y1={yVal}
                    x2={padding.left + chartWidth}
                    y2={yVal}
                    stroke="#1e293b"
                    strokeWidth={1}
                    strokeDasharray={i === 0 ? "none" : "3 3"}
                  />
                  <text
                    x={padding.left - 8}
                    y={yVal + 3}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {/* Area Fill */}
            {areaPath && <path d={areaPath} fill={`url(#${fillGradientId})`} />}

            {/* Line Path */}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Data Circles & Hover Target */}
            {points.map((p, idx) => {
              const isHovered = hoveredIndex === idx;
              const isLast = idx === points.length - 1;

              return (
                <g key={idx}>
                  {/* Invisible target for easier hover */}
                  <rect
                    x={p.x - Math.max(10, chartWidth / Math.max(points.length, 1) / 2)}
                    y={padding.top}
                    width={Math.max(20, chartWidth / Math.max(points.length, 1))}
                    height={chartHeight}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => { setHoveredIndex(idx); }}
                  />

                  {/* Circle point */}
                  {(isHovered || isLast) && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 5 : 3.5}
                      fill={strokeColor}
                      stroke="#0f172a"
                      strokeWidth={2}
                      className="transition-all duration-150"
                    />
                  )}

                  {/* Vertical Guide Line on Hover */}
                  {isHovered && (
                    <line
                      x1={p.x}
                      y1={padding.top}
                      x2={p.x}
                      y2={padding.top + chartHeight}
                      stroke={strokeColor}
                      strokeWidth={1}
                      strokeDasharray="2 2"
                      opacity={0.6}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        )}

        {/* Floating Tooltip HTML Overlay */}
        {hoveredIndex !== null && points[hoveredIndex] && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-2xl border border-slate-700 bg-slate-950/95 px-2.5 py-1.5 shadow-xl text-xs backdrop-blur-md transition-opacity"
            style={{
              left: `${(points[hoveredIndex].x / viewBoxWidth) * 100}%`,
              top: `${(points[hoveredIndex].y / viewBoxHeight) * 100 - 8}%`,
            }}
          >
            <div className="font-mono text-slate-300">
              <span className="font-semibold text-white">
                {points[hoveredIndex].value.toFixed(1)} {unit}
              </span>
            </div>
            <div className="text-[10px] text-latte-600">
              {new Date(points[hoveredIndex].timestamp).toLocaleTimeString()}
              {points[hoveredIndex].label && ` • ${points[hoveredIndex].label}`}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
