// Bản đồ một màn (RBT-16, RBT-19): vẽ bằng SVG, mỗi ô 10 đơn vị. Robot trượt mượt giữa hai khung hình bằng transition của CSS.
import { RobotShape } from './RobotArt.tsx';
import type { Dir, Frame, Stage } from '@/lib/game/robot.ts';

const LOOK = {
  1: { a: '#a9e07a', b: '#9bd46c', rock: '#5f8f3e', top: '#7db255' },
  2: { a: '#f7dc9a', b: '#efd088', rock: '#a8713a', top: '#c98f52' },
  3: { a: '#8fd3b4', b: '#82c7a7', rock: '#3f6f63', top: '#5c9485' },
  4: { a: '#cfc3f2', b: '#c2b4ea', rock: '#5a4a8f', top: '#7c6bb5' },
} as const;
const WORD: Record<Dir, string> = { N: 'up', E: 'right', S: 'down', W: 'left' };
const at = (p: { x: number; y: number }) => `row ${p.y + 1}, column ${p.x + 1}`;
export const place = at;

export default function Board({ stage, frame, angle, ms, skin, className = '' }: { stage: Stage; frame: Frame; angle: number; ms: number; skin: number; className?: string }) {
  const { cols, rows, tiles, goal, gems } = stage.level;
  const c = LOOK[stage.world];
  const left = gems.filter((_, i) => !frame.gems.includes(i));
  const label = `Map with ${rows} rows and ${cols} columns. Robot at ${at(frame)}, looking ${WORD[frame.dir]}. Chest at ${at(goal)}. ${left.length ? `Gems left at ${left.map(at).join(' and ')}.` : 'No gems left.'}`;
  return (
    <svg data-testid="robot-board" role="img" aria-label={label} viewBox={`-1 -1 ${cols * 10 + 2} ${rows * 10 + 2}`} className={`w-full rounded-2xl bg-night-2 ${className}`}>
      {tiles.map((row, y) =>
        row.map((t, x) => (
          <g key={`${x},${y}`} transform={`translate(${x * 10} ${y * 10})`}>
            <rect width="10" height="10" fill={(x + y) % 2 ? c.b : c.a} />
            {t === '#' && (
              <>
                <rect x=".4" y="1.4" width="9.2" height="8.4" rx="2" fill={c.rock} />
                <rect x=".4" y=".4" width="9.2" height="7" rx="2" fill={c.top} />
                <path d="M2.4 2.6Q3.6 1.6 5 1.9" stroke="#fff" strokeOpacity=".55" strokeWidth=".7" fill="none" strokeLinecap="round" />
              </>
            )}
            {t === '~' && (
              <>
                <rect width="10" height="10" fill="#c9f1ff" />
                <path d="M1.5 6.5 5 3M4.5 8.5 8.5 4.5" stroke="#6cc4e8" strokeWidth=".7" strokeLinecap="round" />
              </>
            )}
            {t === 'b' && (
              <>
                <circle cx="5" cy="5.4" r="3.4" fill="#5a3a7a" />
                <circle cx="5" cy={frame.open ? 5.4 : 4.6} r="2.6" fill={frame.open ? '#13805f' : '#ff3b5c'} />
              </>
            )}
            {t === 'D' && (frame.open ? <path d="M1 0V10M9 0V10" stroke="#8a4b16" strokeWidth="1.4" /> : (
              <>
                <rect x=".6" y=".6" width="8.8" height="8.8" rx="1" fill="#8a4b16" />
                <path d="M3.6 1V9M6.4 1V9" stroke="#5c2f0a" strokeWidth=".5" />
                <circle cx="7.8" cy="5" r=".8" fill="#ffd23f" />
              </>
            ))}
            {t === 'G' && (
              <>
                <rect x="1.4" y="4" width="7.2" height="4.6" rx=".8" fill="#c4761f" stroke="#5c2f0a" strokeWidth=".5" />
                <path d="M1.4 4.4Q1.4 1.6 5 1.6T8.6 4.4Z" fill="#e39a3a" stroke="#5c2f0a" strokeWidth=".5" />
                <rect x="4.1" y="3.6" width="1.8" height="2.2" rx=".4" fill="#ffd23f" stroke="#5c2f0a" strokeWidth=".3" />
              </>
            )}
            {t === '*' && !frame.gems.includes(gems.findIndex((g) => g.x === x && g.y === y)) && (
              <path className="robot-gem" d="M3 2.4H7L8.6 4.4 5 8.4 1.4 4.4ZM1.4 4.4H8.6M3 2.4 5 8.4 7 2.4" fill="#ff5fa2" stroke="#8a1550" strokeWidth=".45" strokeLinejoin="round" />
            )}
          </g>
        )),
      )}
      <g style={{ transform: `translate(${frame.x * 10 + 5}px, ${frame.y * 10 + 5}px)`, transition: `transform ${ms}ms linear` }}>
        <g style={{ transform: `rotate(${angle}deg)`, transition: `transform ${ms}ms ease-out` }}>
          <g className={frame.event === 'bump' ? 'robot-bump' : ''}>
            <RobotShape skin={skin} />
          </g>
        </g>
      </g>
    </svg>
  );
}
