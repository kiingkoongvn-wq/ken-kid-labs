// 32 vụ án của Logic Lab (DET-01): chỉ có câu chuyện. Người, dữ kiện và thẻ manh mối do cases.ts dựng từ số thứ tự vụ.
// `did` đi sau "The one who …" nên luôn ở thì quá khứ. `spots` là đồ vật trong phòng giấu thẻ (cần ít nhất 11, bằng số thẻ nhiều nhất).
// Mỗi tập cố định 8 vụ, không đổi thứ tự: sao lưu theo số thứ tự vụ.
export type Story = { title: string; icon: string; did: string; end: string };
export type Book = { name: string; ja: string; skill: string; cases: Story[] };

export const BOOKS: Book[] = [
  {
    name: 'Home cases',
    ja: '家の事件',
    skill: '3 suspects, 1 fact each',
    cases: [
      { title: 'Who ate the cake?', icon: '🍰', did: 'ate the cake', end: 'It smelled so good! I will bake a new one with you.' },
      { title: 'Who took the teddy bear?', icon: '🧸', did: 'took the teddy bear', end: 'I wanted a nap, and it is so soft!' },
      { title: 'Who popped the balloon?', icon: '🎈', did: 'popped the balloon', end: 'I gave it a big hug. Too big!' },
      { title: 'Who opened the present?', icon: '🎁', did: 'opened the present', end: 'I only wanted to look inside. Surprise!' },
      { title: 'Who hid the car keys?', icon: '🔑', did: 'hid the car keys', end: 'I wanted everyone to stay home and play.' },
      { title: 'Who drew on the wall?', icon: '🖍️', did: 'drew on the wall', end: 'The wall looked sad, so I drew a smile.' },
      { title: 'Who took one sock?', icon: '🧦', did: 'took one sock', end: 'I made a puppet! Do you want to meet it?' },
      { title: 'Who rang the bell?', icon: '🔔', did: 'rang the bell', end: 'Ding dong! I just love that sound.' },
    ],
  },
  {
    name: 'School cases',
    ja: '学校の事件',
    skill: '3 suspects, 2 facts each',
    cases: [
      { title: 'Who ate the last donut?', icon: '🍩', did: 'ate the last donut', end: 'I thought nobody wanted it. Next time I will ask!' },
      { title: 'Who moved the clock?', icon: '⏰', did: 'moved the clock', end: 'I wanted lunch to come sooner!' },
      { title: 'Who painted the robot?', icon: '🤖', did: 'painted the robot', end: 'Now it is the prettiest robot in town.' },
      { title: 'Who hid the football?', icon: '🏈', did: 'hid the football', end: 'I was playing hide and seek with it.' },
      { title: 'Who fed the class fish?', icon: '🐠', did: 'fed the class fish', end: 'It looked at me with very big eyes.' },
      { title: 'Who took the map?', icon: '🗺️', did: 'took the map', end: 'I was looking for treasure. I found my lunch box!' },
      { title: 'Who built the block tower?', icon: '🧱', did: 'built the block tower', end: 'It was a secret present for the class!' },
      { title: 'Who hid the magnet?', icon: '🧲', did: 'hid the magnet', end: 'It stuck to my spoon, and I could not get it off.' },
    ],
  },
  {
    name: 'Town cases',
    ja: '町の事件',
    skill: '4 suspects, 2 facts each',
    cases: [
      { title: 'Who picked the sunflower?', icon: '🌻', did: 'picked the sunflower', end: 'It is for my grandma. I will plant ten more.' },
      { title: 'Who borrowed the bike?', icon: '🚲', did: 'borrowed the bike', end: 'I went around the park and washed it after.' },
      { title: 'Who let the kite go?', icon: '🪁', did: 'let the kite go', end: 'The wind was stronger than me!' },
      { title: 'Who ate the giant pumpkin?', icon: '🎃', did: 'ate the giant pumpkin', end: 'I only wanted one bite. Then one more. Then one more.' },
      { title: 'Who took the magic lamp?', icon: '🪔', did: 'took the magic lamp', end: 'I made a wish. I wished for a friend like you.' },
      { title: 'Who mixed up the letters?', icon: '✉️', did: 'mixed up the letters', end: 'I was helping! I cannot read well yet.' },
      { title: 'Who took the guitar?', icon: '🎸', did: 'took the guitar', end: 'I wrote a song. It is called Sorry.' },
      { title: 'Who made the snowman?', icon: '⛄', did: 'made the snowman', end: 'I made it at night, so you could find it in the morning.' },
    ],
  },
  {
    name: 'Master cases',
    ja: '名探偵の事件',
    skill: '4 suspects, 3 facts each',
    cases: [
      { title: 'Who took the crystal ball?', icon: '🔮', did: 'took the crystal ball', end: 'I wanted to see my future. It said: say sorry.' },
      { title: 'Who hid the gold cup?', icon: '🏆', did: 'hid the gold cup', end: 'I was cleaning it. Look how it shines!' },
      { title: 'Who opened the dinosaur egg?', icon: '🥚', did: 'opened the dinosaur egg', end: 'I heard a tiny knock from inside!' },
      { title: 'Who drove the rocket?', icon: '🚀', did: 'drove the rocket', end: 'I went to the moon and came back for dinner.' },
      { title: 'Who took the ruby ring?', icon: '💍', did: 'took the ruby ring', end: 'I thought it was candy. It is not candy.' },
      { title: 'Who ate the wedding soup?', icon: '🍲', did: 'ate the wedding soup', end: 'I am the cook. I had to check it. Ten times.' },
      { title: 'Who moved the telescope?', icon: '🔭', did: 'moved the telescope', end: 'I saw a new star, and I gave it your name.' },
      { title: 'Who has the last puzzle piece?', icon: '🧩', did: 'took the last puzzle piece', end: 'I kept it safe so we could finish together. You did it, detective!' },
    ],
  },
];

export const SPOTS = [
  { name: 'plant', icon: '🪴' },
  { name: 'box', icon: '📦' },
  { name: 'chair', icon: '🪑' },
  { name: 'basket', icon: '🧺' },
  { name: 'picture', icon: '🖼️' },
  { name: 'mirror', icon: '🪞' },
  { name: 'bed', icon: '🛏️' },
  { name: 'phone', icon: '☎️' },
  { name: 'bin', icon: '🗑️' },
  { name: 'mailbox', icon: '📫' },
  { name: 'drum', icon: '🥁' },
] as const;
