// 32 màn của Code Quest (specs/robot-kho-bau.md, RBT-01..03). Mỗi vùng cố định 8 màn, không đổi thứ tự: sao lưu theo số thứ tự màn.
// Bản đồ: > < ^ v robot, G rương, * kim cương, # tường, ~ băng, b nút, D cửa, . đường đi.
// sol (lời giải mẫu, số khối của nó là mục tiêu sao thứ ba): M L R, 4(…) là Repeat, ?(tường:không tường) là If wall.
export type StageData = { name: string; map: string[]; sol: string; tip: string; intro?: string };

export const WORLDS = [
  {
    name: 'Sunny Meadow',
    ja: '順番',
    skill: 'Steps and turns',
    stages: [
      { name: 'First steps', map: ['.....', '>.*.G', '.....'], sol: 'MMMM', intro: 'Tap blocks to write a program, then press Run!', tip: 'Count the squares to the chest. You need one Move for each square.' },
      { name: 'Turn the corner', map: ['>.*..', '.##..', '.##.#', '.##G#'], sol: 'MMMRMMM', intro: 'Turn left and Turn right spin the robot. It does not move.', tip: 'Walk past the gem, then turn right and go down.' },
      { name: 'Up the hill', map: ['..#G.', '..#*.', '..#..', '>....'], sol: 'MMMLMMM', tip: 'Go along the bottom first. Turn left when the chest is above you.' },
      { name: 'Wrong way!', map: ['..#..', 'G*..>', '..#..'], sol: 'LLMMMM', tip: 'The robot faces the wrong way. Two turns make it face the chest.' },
      { name: 'Side trip', map: ['.....', '..*..', '>.#.G', '.....'], sol: 'MLMRMMMRM', tip: 'You cannot walk through the rock. Go up and over it.' },
      { name: 'Zigzag path', map: ['>.###', '#*###', '#..*#', '###.#', '###.G'], sol: 'MRMMLMMRMMLM', tip: 'Say each step aloud: move, turn right, move, move, turn left...' },
      { name: 'Winding river', map: ['G.###', '#.#*.', '#...^'], sol: 'MLMLMRMMRMMLM', tip: 'The robot starts looking up. After it takes the gem it must come back down.' },
      { name: 'Snail shell', map: ['*...', '.##.', '.#G.', '>#*.'], sol: 'LMMMRMMMRMMMRMRM', tip: 'Turn left first to look up. After that, every turn is to the right.' },
    ],
  },
  {
    name: 'Loop Hills',
    ja: '繰り返し',
    skill: 'Repeat',
    stages: [
      { name: 'Say it once', map: ['......', '>.*..G', '......'], sol: '5(M)', intro: 'New block! Repeat runs the blocks inside it again and again.', tip: 'Put one Move inside a Repeat. Then tap the + next to Repeat 2 until it says 5.' },
      { name: 'Two long roads', map: ['>..*..', '.####.', '.####*', '.####.', '.####.', '.####G'], sol: '5(M)R5(M)', tip: 'Use one Repeat for each road, with a turn between them.' },
      { name: 'Giant stairs', map: ['>.###', '#.*##', '##..#', '###*.', '####G'], sol: '4(MRML)', tip: 'Each stair is the same: move, turn right, move, turn left.' },
      { name: 'Three sides', map: ['>..*', '###.', '###.', 'G*..'], sol: '3(MMMR)', tip: 'Each side is three moves and a turn right. How many sides are there?' },
      { name: 'Slippery ice', map: ['>~~~.*', '#####~', '#####~', 'G*....'], sol: 'MMRMR5(M)', intro: 'Ice! The robot slides until the ice ends.', tip: 'One Move takes the robot across all the ice.' },
      { name: 'Road and stairs', map: ['>...*.', '####..', '###*.#', '##G.##'], sol: '5(M)R3(MRML)', tip: 'First the long road. Then find the part that repeats on the stairs.' },
      { name: 'Ice corner', map: ['>~~~#', '###~#', '#*~~#', '#.###', '#...G'], sol: 'MRMRML2(M)L3(M)', tip: 'On ice, a rock stops the robot. Turn after each slide.' },
      { name: 'Gem garden', map: ['#*#*#*#', '>.....G'], sol: '3(MLMLLMLM)', tip: 'Get one gem, come back to the path, turn to the chest and move one more square. Put all of that in Repeat 3.' },
    ],
  },
  {
    name: 'Rocky Woods',
    ja: '条件分岐',
    skill: 'If wall ahead',
    stages: [
      { name: 'Smart robot', map: ['>.*.', '###.', '###*', 'G...'], sol: '12(?(R:M))', intro: 'New block! If wall checks the next square. Rocks, closed doors and the edge of the map are all walls.', tip: 'Repeat 12: if there is a wall, turn right. If not, move.' },
      { name: 'Open the door', map: ['##b###', '##.###', '>..D*G'], sol: 'M12(?(L:M))', intro: 'A door! Step on the button to open it.', tip: 'Take one step. Then repeat 12: if there is a wall, turn left. If not, move.' },
      { name: 'Boomerang', map: ['G*D>..b'], sol: '12(?(LL:M))', tip: 'At the wall, turn left two times to look back. The rest is just Move.' },
      { name: 'Hurdles', map: ['#.*.#.*.#', '>.#...#.G'], sol: '6(?(LMRMMRML:M))', tip: 'If there is a rock, jump over it: left, move, right, move, move, right, move, left.' },
      { name: 'Long way up', map: ['G.*..', '####.', '####*', '####.', '>.*..'], sol: '2(M)12(?(L:M))', tip: 'Take two steps first. Then repeat 12: if there is a wall, turn left. If not, move.' },
      { name: 'Right, then left', map: ['>.*#G', '##.#.', '##.*.'], sol: '5(?(R:M))6(?(L:M))', tip: 'Use two Repeats: the first one turns right, the second one turns left.' },
      { name: 'Ice maze', map: ['>~~~~~', '#####~', '#####*', '#####~', 'G~*~~~'], sol: '8(?(R:M))', tip: 'It is the same idea as Smart robot, but each Move is a long slide.' },
      { name: 'Hurdles and a door', map: ['#.b.#.*.#', '>.#.D.#.G'], sol: '6(?(LMRMMRML:M))', tip: 'The button is just above the first rock, so jumping over it opens the door.' },
    ],
  },
  {
    name: 'Star Castle',
    ja: '二重ループ',
    skill: 'Loops inside loops',
    stages: [
      { name: 'Castle walls', map: ['>..*.', '.###.', '.###*', '.###.', 'G.*..'], sol: '3(4(M)R)', intro: 'You can put a Repeat inside another Repeat!', tip: 'One side is four moves and a turn. Put that in a bigger Repeat.' },
      { name: 'Snake hall', map: ['>...*', '####.', '*....', '.####', '....G'], sol: '2(4(M)R2(M)R4(M)L2(M)L)', tip: 'Walk right, down, left, down. Then the same thing starts again.' },
      { name: 'Royal stairs', map: ['>..####', '##.####', '##*..##', '####.##', '####*..', '######.', '######G'], sol: '3(2(M)R2(M)L)', tip: 'These stairs have two squares on each step.' },
      { name: 'Gem hall', map: ['#*#*#b###', '>.....D.G'], sol: '3(MLMLLMLM)2(M)', tip: 'Visit all three rooms the same way. The last one opens the door.' },
      { name: 'Left or right?', map: ['>.*#.', '##.#G', '##.*.'], sol: '12(?(R?(LL:):M))', intro: 'You can put an If inside another If, too.', tip: 'At a wall, turn right. If there is still a wall, turn left two times.' },
      { name: 'Big maze', map: ['>..#...', '##.#.#*', '##...#.', '######.', 'G.*..#.', '####.#.', '####...'], sol: '4(12(?(R?(LL:):M)))', tip: 'Use the same maze robot, but put it inside another Repeat. Make the outside one 3 or more.' },
      { name: 'Spiral tower', map: ['>....*', '#####.', 'b.DG#.', '.####.', '.####.', '*.....'], sol: '5(5(M)R)', tip: 'It is fine to bump into a wall. Five moves and a turn, again and again.' },
      { name: 'The last treasure', map: ['>...###', '###.###', '###..*.', '######.', 'b*.....', '.######', '..D...G'], sol: '4(12(?(R?(LL:):M)))', tip: 'Use the same program as in Big maze. The button is on the way.' },
    ],
  },
] as const satisfies readonly { name: string; ja: string; skill: string; stages: readonly StageData[] }[];
