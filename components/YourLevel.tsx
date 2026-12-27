// Dấu "Your level" ở màn chọn tầng (MHA-06, LVL-08): viền ở nút, chữ dưới tên tầng.
export const MINE = 'outline outline-4 outline-offset-2 outline-white';
export default function YourLevel() {
  return <span className="mt-0.5 rounded-full bg-night px-2 text-xs font-bold text-white">Your level</span>;
}
