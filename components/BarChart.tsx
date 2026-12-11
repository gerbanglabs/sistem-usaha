import { ringkas } from '@/lib/format';

/** Grafik batang. Batang terakhir (periode berjalan) disorot dan diberi nilai. */
export default function BarChart({
  data,
  labelEvery = 1,
  ariaLabel,
}: {
  data: { label: string; value: number }[];
  labelEvery?: number;
  ariaLabel: string;
}) {
  const W = 320;
  const H = 150;
  const n = data.length;
  const gap = n > 14 ? 3 : 10;
  const bw = (W - gap * (n - 1)) / n;
  const max = Math.max(...data.map((d) => d.value), 1);
  const last = n - 1;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel}>
      {data.map((d, i) => {
        const h = Math.max(4, (d.value / max) * (H - 40));
        const x = i * (bw + gap);
        const y = H - 22 - h;
        const hi = i === last;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={h} rx={Math.min(6, bw / 2)} fill={hi ? '#1F46C8' : '#C9D5F5'} />
            {hi && d.value > 0 && (
              <text x={Math.min(x + bw / 2, W - 16)} y={y - 6} textAnchor="middle" fontSize="11" fontWeight="800" fill="#1F46C8">
                {ringkas(d.value)}
              </text>
            )}
            {(i % labelEvery === 0 || hi) && (
              <text x={x + bw / 2} y={H - 5} textAnchor="middle" fontSize="11" fontWeight="600" fill="#5B6682">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
