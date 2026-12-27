import React from 'react';
import { formatBytes } from '../api';

/**
 * Bonus Feature: Tenant storage usage chart over time (lightweight responsive SVG).
 */
export default function UsageChart({ history = [], quotaBytes = 15 * 1024 * 1024 }) {
  if (!history.length) {
    return (
      <div className="text-xs text-slate-400 py-8 text-center">
        Upload or delete files to populate your storage usage timeline.
      </div>
    );
  }

  const width = 560;
  const height = 160;
  const padX = 36;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = history.map((item, idx) => {
    const x =
      history.length === 1
        ? padX + innerW / 2
        : padX + (idx / (history.length - 1)) * innerW;
    const ratio = Math.min(1, Number(item.used_bytes || 0) / quotaBytes);
    const y = padY + innerH - ratio * innerH;
    return { x, y, bytes: Number(item.used_bytes || 0), time: item.recorded_at };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${padY + innerH} L ${points[0].x} ${padY + innerH} Z`
      : '';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40">
        {/* Horizontal reference gridlines: 0%, 50%, 100% of 15 MB */}
        {[0, 0.5, 1].map((frac) => {
          const y = padY + innerH - frac * innerH;
          return (
            <g key={frac}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <text x={4} y={y + 3} fontSize="10" fill="#64748b">
                {Math.round((quotaBytes / (1024 * 1024)) * frac)}M
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="rgba(37, 99, 235, 0.12)" />}
        {points.length > 1 && (
          <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
        )}

        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="4" fill="#1d4ed8">
            <title>
              {formatBytes(p.bytes)} at {new Date(p.time).toLocaleTimeString()}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
