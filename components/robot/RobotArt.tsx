// Robot nhìn từ trên xuống (RBT-21), mặt quay lên trên, tâm ở (0,0), rộng khoảng 8 đơn vị. Trang phục theo thứ tự SKINS.
import type { ReactNode } from 'react';

const BODY = ['#ffd23f', '#3ee0b0', '#ff7a6b', '#46466e', '#f4f6ff', '#ffb340'];
const EDGE = ['#a87b00', '#13805f', '#a3332a', '#1b1b33', '#8a93b8', '#a85f00'];
const HAT: ReactNode[] = [
  <g key="sunny">
    <path d="M0 1.2V3" stroke="#24143a" strokeWidth=".5" />
    <circle cy="1" r=".75" fill="#ff5fa2" />
  </g>,
  <path key="minty" d="M0 2.6C-2.4 2.4-2.2.2 0 .4 2.2.2 2.4 2.4 0 2.6ZM0 .4V-.6" fill="#1b9a6f" stroke="#0d5a40" strokeWidth=".3" />,
  <g key="pirate">
    <path d="M-3 .8Q0-1 3 .8L2.4 2.6Q0 3.4-2.4 2.6Z" fill="#24143a" />
    <circle cy="1.3" r=".7" fill="#fff" />
    <path d="M-1 2.6 1 2M-1 2 1 2.6" stroke="#fff" strokeWidth=".35" />
  </g>,
  <path key="ninja" d="M-3.2.2H3.2V1.4H.8L1.8 3.4 0 2.2-1.4 3.6-.6 1.4H-3.2Z" fill="#ff3b5c" />,
  <g key="astro">
    <rect x="-1.8" y=".6" width="3.6" height="2.4" rx=".6" fill="#5ab8ff" />
    <circle cx="-.8" cy="1.8" r=".45" fill="#ffd23f" />
    <circle cx=".8" cy="1.8" r=".45" fill="#ff5fa2" />
  </g>,
  <g key="king">
    <path d="M-2.6 3-2.8.2-1.3 1.4 0-.4 1.3 1.4 2.8.2 2.6 3Z" fill="#fff0a8" stroke="#a85f00" strokeWidth=".3" />
    <circle cy="2.1" r=".55" fill="#ff3b5c" />
  </g>,
];

export function RobotShape({ skin }: { skin: number }) {
  return (
    <g>
      <rect x="-4.1" y="-2.6" width="1.6" height="5.6" rx=".8" fill="#24143a" />
      <rect x="2.5" y="-2.6" width="1.6" height="5.6" rx=".8" fill="#24143a" />
      <rect x="-3.3" y="-3.5" width="6.6" height="7.2" rx="2.4" fill={BODY[skin]} stroke={EDGE[skin]} strokeWidth=".45" />
      <circle cx="-1.35" cy="-1.9" r="1.15" fill="#fff" stroke="#24143a" strokeWidth=".25" />
      <circle cx="1.35" cy="-1.9" r="1.15" fill="#fff" stroke="#24143a" strokeWidth=".25" />
      <circle cx="-1.35" cy="-2.3" r=".55" fill="#24143a" />
      <circle cx="1.35" cy="-2.3" r=".55" fill="#24143a" />
      {HAT[skin]}
    </g>
  );
}

export default function RobotIcon({ skin, className = '' }: { skin: number; className?: string }) {
  return (
    <svg viewBox="-4.8 -4.4 9.6 8.8" aria-hidden="true" className={className}>
      <RobotShape skin={skin} />
    </svg>
  );
}
