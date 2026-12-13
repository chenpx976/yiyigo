import type { Lesson } from "./schema";

const finish =
  "D3 F3 D7 F7 D5 F5 D4 F4 D6 F6 D2 F2 D8 F8 D1 F1 D9 F9 C4 G4 B3 H3 B4 H4 B5 H5 C2 G2 C6 G6";
const end = finish + " E5 E6 E4 E7 E3 E8 E2 E9 E1";
const mini = "E5 G5 G4 C4 F5 D6 E7 D7 E8 G3 F4 F2 D3 C3 E2 H4 H5 J5";
const ko = { black: "B3 D3 C4 G7", white: "C3 B2 D2 C1 F7 G6" };
const ladder = { black: "B3 B4 C2", white: "C3" };
const seki = {
  black:
    "A1 B1 C1 D1 E1 F1 G1 H1 J1 B2 C2 D2 E2 F2 G2 H2 A4 B4 C4 D4 E4 F4 G4 H4 J4",
  white: "A3 B3 C3 D3 E3 F3 G3 H3 J3",
};
const empty = { black: "", white: "" };
export const small: Lesson[] = [
  {
    title: "落子与提子",
    problems: [
      {
        black: "D5 F5 E4",
        white: "E5",
        ask: "你执黑。点一个空交叉点，让中间的白子离开棋盘。",
        hint: "上下左右的空点叫气。白子只剩上面一口气。",
        answers: {
          E6: "白子四周都被堵住了。没有气的棋子会被拿走，这叫提子。斜角不算气。",
        },
        wrong: { D6: "E6", F6: "E6" },
      },
      {
        black: "B1",
        white: "A1",
        ask: "换到左下角，黑下一手提掉白子。",
        hint: "棋盘外面没有交叉点，边线外不算气。",
        answers: { A2: "角上本来只有两口气。黑占完第二口，白子就被提走了。" },
      },
      {
        black: "H8 H9",
        white: "J9",
        ask: "这次换到右上角。请新下一子吃白，已经落下的黑子留在原位。",
        hint: "沿着右边线找白子旁边的空点。",
        answers: {
          J8: "黑白轮流落子，落下就不再移动。棋子只有被提时才离开棋盘。",
        },
      },
    ],
  },
  {
    title: "一块棋有几口气",
    problems: [
      {
        black: "D5 E5 E6",
        white: "",
        choices: ["6 口", "7 口", "8 口"],
        ask: "横竖相邻的同色子连成一块。三颗黑子一共有几口气？",
        hint: "沿外围数空点，D6 同时挨着两子，只算一次。",
        answers: {
          "7 口":
            "C5、D4、D6、E4、F5、F6、E7。气按空点计，同一个点不能算两次。",
        },
      },
      {
        black: "A2 B1",
        white: "A3 B2",
        kind: "point",
        ask: "点出只剩一气的黑子。这叫被打吃。",
        hint: "先看左下角，斜着相邻的黑子不共用气。",
        answers: {
          A2: "A2 只有 A1 一气。B1 还有 A1 和 C1 两气，但斜着相邻的黑子不能共享全部的气。",
        },
      },
      {
        black: "B1 A2",
        white: "B2 A3",
        turn: "W",
        ask: "白先。A2 和 B1 斜着相邻。请提掉只剩一气的 A2。",
        hint: "只数 A2 的上下左右，再查 B1 的气。",
        answers: {
          A1: "先提 A2，白就在 A2 获得一口气。黑 B1 还有 C1，没有被一起提走。",
        },
      },
    ],
  },
  {
    title: "哪些点能下",
    problems: [
      {
        black: "",
        white: "D5 E4 F5 E6",
        kind: "illegal",
        ask: "试点一个黑子下完会没有气的空点，看看规则如何处理。",
        hint: "找四面都是白棋的中心。",
        answers: {
          E5: "这里是禁入点。黑落下既不能提白，自己又没气，所以这一步不成立。",
        },
      },
      {
        ...ko,
        ask: "这次黑可以下在四颗白子中间，提掉 C3。试一试。",
        hint: "先看 C3 白子的最后一气。提掉它，黑就有气。",
        answers: {
          C2: "先提走无气的白子，再查黑棋的气。现在黑靠 C3 这口气活着。",
        },
      },
      {
        ...ko,
        prefix: "C2",
        kind: "illegal",
        ask: "轮到白棋。试着立即提回刚落下的黑子。",
        hint: "刚才被提走的白子在 C3。",
        answers: {
          C3: "立刻回提会重现先前的局面，这叫劫。白要先在别处走，让局面发生变化。",
        },
      },
    ],
  },
  {
    title: "围住多少才算赢",
    problems: [
      {
        ...empty,
        prefix: finish,
        kind: "point",
        ask: "黑棋里面有两个单独围住的空点，叫眼。请指出其中一个。",
        hint: "找左边上下左右都是同一块黑棋的空点。",
        answers: {
          C3: "另一只眼在 C5。白不能同时填掉两只真眼，这块黑棋已经活了。",
          C5: "另一只眼在 C3。只填一只眼提不掉整块黑棋，白自己会没有气。",
        },
      },
      {
        ...empty,
        prefix: finish,
        kind: "point",
        ask: "请点一个公点。它还没被任何一方单独围住，双方都能下。",
        hint: "看两道边界中间那一列。",
        answers: Object.fromEntries(
          Array.from({ length: 9 }, (_, i) => [
            "E" + (i + 1),
            "E 列两边都有棋。这题按面积计分，公点上多占一子就多算一点。",
          ]),
        ),
      },
      {
        ...empty,
        prefix: end,
        ask: "左四列都是黑方的，加上中线五颗黑子。按活子和围空合计，黑有多少点？",
        hint: "每列九点。已经算过的黑子和眼不要重复加。",
        choices: ["36 点", "41 点", "46 点"],
        answers: {
          "41 点": "四列共 36 点，中线另有 5 子。提掉多少子不用额外相加。",
        },
      },
      {
        ...empty,
        prefix: end,
        ask: "黑 41 点，白 40 点。黑先走，白得到 7.5 点补偿，叫贴目。谁赢？",
        hint: "先给白加上贴目，再比较。",
        choices: ["黑胜 1", "白胜 6.5", "白胜 7.5"],
        answers: {
          "白胜 6.5":
            "白有 47.5 点，比黑多 6.5。其他棋谱要看各自的规则和贴目。",
        },
      },
    ],
  },
  {
    title: "可以停手了吗",
    problems: [
      {
        ...empty,
        prefix: finish,
        ask: "双方都有两眼，边界也封好了。请从中线正中央开始填公点。",
        hint: "从四个角数到中心，各走四格。",
        answers: { E5: "白从上方挨着填。中线两端还有公点，先别停手。" },
        reply: { E5: "E6" },
      },
      {
        ...empty,
        prefix: finish + " E5 E6 E4 E7 E3 E8 E2 E9",
        ask: "两边的眼都留着，黑填完最后一个公点。",
        hint: "沿着中线找到最下端。",
        answers: { E1: "黑填了五个，白填了四个。现在没有未定的边界了。" },
      },
      {
        ...empty,
        prefix: end,
        ask: "白先。棋都活了，边界已封，公点也填完了。你还要下吗？",
        hint: "找「停一手」。在自己围住的空里下子，面积不会增加。",
        answers: {
          pass: "白停一手，黑也停一手，这盘棋结束。黑 41，白加贴目后 47.5，白胜 6.5。",
        },
        reply: { pass: "pass" },
      },
    ],
  },
  {
    title: "我的第一盘",
    problems: [
      {
        ...empty,
        ask: "从空盘开始。黑想先占左下角，试试离左边、下边都数第三条线的交叉点。",
        hint: "最外面的线算第一条。",
        answers: {
          C3: "这手能借两条边围角。白也抢到另一角，接下来抬头看看全盘。",
        },
        reply: { C3: "G7" },
      },
      {
        black: "C3 C4",
        white: "B3 B4 C2 D3 D4",
        ask: "白棋贴上来了。先让你的两颗黑子向开阔处长一手。",
        hint: "这两子只剩上方一个空点。",
        answers: { C5: "向上长出后有三口气。先保护自己的棋，再去别处围空。" },
      },
      {
        ...empty,
        prefix: finish + " E5 E4 E6 E3 E7 E2 E8 E1",
        ask: "又到收尾了。这次还剩哪一个公点？黑走完后白会停一手。",
        hint: "检查中线最上面。",
        answers: { E9: "白已经停着。你也确认没有值得走的点时，就可以跟着停。" },
        reply: { E9: "pass" },
      },
      {
        ...empty,
        prefix: finish + " E5 E4 E6 E3 E7 E2 E8 E1 E9 pass",
        ask: "白已停着。黑确认两边都有两眼，结束这局示范棋。",
        hint: "连续两手停着才会结束。",
        answers: {
          pass: "现在试试自己下完一盘。开局选方向，中盘先查气，收尾时检查边界。",
        },
      },
    ],
  },
  {
    title: "接还是断",
    problems: [
      {
        black: "C4 E4",
        white: "D3 D5",
        ask: "黑走一步，把两颗黑子实实在在接起来。",
        hint: "找到两个黑子之间唯一的空点。",
        answers: { D4: "黑连成一块，共用所有的气。白上下两子也被隔开了。" },
      },
      {
        black: "D3 D5",
        white: "C4 E4",
        ask: "换个方向。黑走哪里可以阻止白棋直接连成一块？",
        hint: "想想白棋最想补在哪。",
        answers: {
          D4: "抢占对方想连接的点，这叫断。黑也同时把自己的棋接上了。",
        },
      },
      {
        black: "B3 C2 F3 E2",
        white: "C3 E3",
        ask: "能让两颗白子同时各剩一口气吗？这叫双打吃。",
        hint: "找两个白子都用得上的那一口气。",
        answers: {
          D3: "C3 只剩 C4，E3 只剩 E4。白若向上救一边，黑就有机会提另一边。",
        },
      },
      {
        black: "B3 C2 F3 E2 D3",
        white: "C3 E3 C4",
        ask: "白刚救了左边。黑下一手兑现另一边的威胁。",
        hint: "看右边白子的最后一气。",
        answers: {
          E4: "白 E3 被提走了。双打吃要看清对方能不能一手同时解救两边。",
        },
      },
    ],
  },
  {
    title: "真眼和假眼",
    problems: [
      {
        black: "A2 B1",
        white: "A3 B2",
        turn: "W",
        ask: "角上看似有眼。白下一手提掉黑 A2，证明这是个假眼。",
        hint: "两边的黑子只是斜着挨在一起。",
        answers: { A1: "白能直接填进去提掉一边，黑就守不住这个空点。" },
      },
      {
        black: "A2 B2 B1 C2 D2 D1 E2 E1",
        white: "F2 F3",
        kind: "illegal",
        turn: "W",
        ask: "再试角上。白棋试填左下角 A1，为什么这次提不掉黑棋？",
        hint: "看看黑棋还围着哪个空点。",
        answers: {
          A1: "这次黑棋实连，还保留 C1 另一只眼。白填 A1 不能提黑，自己又没气。",
        },
      },
      {
        black: "J8 H8 H9 G8 F8 F9 E8 E9",
        white: "D8 D7",
        kind: "point",
        ask: "换到右上角。除了 J9，点出另一只真眼。",
        hint: "在最上面一行找被同一块黑棋围住的点。",
        answers: {
          G9: "G9 和 J9 是两只独立的真眼。白棋不能一手把两处都填满。",
        },
      },
    ],
  },
  {
    title: "征子与引征",
    problems: [
      {
        ...ladder,
        ask: "把白 C3 赶向上方。黑从右边打吃，让白只能向上长。",
        hint: "堵住白子右侧的一气。",
        answers: { D3: "白逃到 C4，现在只有 C5 和 D4 两气。" },
        reply: { D3: "C4" },
      },
      {
        ...ladder,
        prefix: "D3 C4",
        ask: "这次换方向。从上面打吃，逼白向右逃。",
        hint: "找 C4 上面的点。",
        answers: {
          C5: "白逃到 D4。黑下一次从右边打，方向一再交替，这种追法叫征子。",
        },
        reply: { C5: "D4" },
      },
      {
        ...ladder,
        prefix: "D3 C4 C5 D4",
        ask: "继续从右侧打吃。观察白棋怎样沿阶梯状路线逃跑。",
        hint: "从 D4 向右看一格。",
        answers: {
          E4: "白一路往右上方跑，每次逃出后至多两气。周围没有接应，最后会被赶到边角。",
        },
        reply: { E4: "D5 D6 E5 F5 E6 E7 F6 G6 F7 F8 G7 H7 G8 G9 H8 J8 H9 J9" },
      },
      {
        ...ladder,
        white: "C3 E5",
        prefix: "D3 C4 C5 D4 E4",
        ask: "这次多了白 E5。白走一手接上它，让黑无法照原路线追。",
        hint: "D4 上面的空点可以接通两边。",
        answers: {
          D5: "连上 E5 后有 D6、E6、F5 三气。多出来的接应子叫引征子。",
        },
      },
    ],
  },
  {
    title: "少一子也能赚",
    problems: [
      {
        black: "B1 A3",
        white: "A1 B2 B3 A4",
        ask: "黑现在能提掉 A1。先试着吃这一子，观察新下的黑棋有几口气。",
        hint: "在 A1 正上方落子。",
        answers: { A2: "黑虽然提了一子，A2 和 A3 却只剩刚空出的 A1 一气。" },
      },
      {
        black: "B1 A3",
        white: "A1 B2 B3 A4",
        prefix: "A2",
        ask: "换你执白。马上提回两颗黑子。",
        hint: "回到白子刚被提掉的地方。",
        answers: {
          A1: "白先送一子，再提两子，叫倒扑。提掉的数量不同，局面没有重复。",
        },
      },
      {
        black: "A3 B3 C2 C1",
        white: "A2 B1",
        ask: "黑占住两颗白子之间靠外的连接点，让它们在角上接也接不回去。",
        hint: "A1 和 B2 都能接。先堵住更靠中间的点。",
        answers: {
          B2: "只剩 A1。白若在 A1 连接，整块仍没有气，无法落子。这就是接不归。",
        },
      },
      {
        black: "A2 D4 E4 F4",
        white: "B2 A3 C4 D3 D5 E3 E5 F3 F5",
        ask: "左边一子和中间三子都在被打吃。黑向右救出较大的一块。",
        hint: "找横排三子右侧唯一的空点。",
        answers: {
          G4: "白拿走角上一子，黑三子却有了出路。放弃小损失来保护大块，叫弃子。",
        },
        reply: { G4: "A1" },
      },
    ],
  },
  {
    title: "对杀与双活",
    problems: [
      {
        black: "A2 C2 B3",
        white: "B2 A3",
        ask: "黑 A2 和白 B2 都只剩一气。黑先走，请先紧掉白的最后一气。",
        hint: "白 B2 只有下方是空的。",
        answers: {
          B1: "黑先提走 B2，A2 就得到新的一口气。双方争着先提掉对方，叫对杀。",
        },
      },
      {
        ...seki,
        kind: "point",
        ask: "外气只挨着一方，公气双方共用。请点出下面两块棋的一口公气。",
        hint: "看第二行两端。",
        answers: {
          A2: "左边是公气，右边还有一口公气。这两块棋都没有外气。",
          J2: "右边是公气，左边还有一口公气。这两块棋都没有外气。",
        },
      },
      {
        ...seki,
        ask: "下面两块棋只共用 A2 和 J2 两口气。试下 A2，看白为什么能反提。",
        hint: "左侧第二行是 A2。下完看看右侧。",
        answers: {
          A2: "白在 J2 提走下方黑棋。白若先填也会被黑提。双方都保留这两口气就能共存，叫双活。",
        },
        reply: { A2: "J2" },
      },
    ],
  },
  {
    title: "小盘复盘",
    problems: [
      {
        ...empty,
        prefix: mini,
        kind: "point",
        ask: "1987 年 Mini-Go 实战第 18 手后。请点出右边正在被打吃的黑子。",
        hint: "看白 J5 刚落下后，它左侧的黑子。",
        answers: { H5: "黑 H5 仅剩 H6 一气。邻近的白 G5 也只剩 G6 一气。" },
      },
      {
        ...empty,
        prefix: mini,
        ask: "如果黑想立即提子，该下哪里？",
        hint: "数白 G5 的气。",
        answers: { G6: "黑提掉白 G5。空出来的 G5 让 H5 也有了第二口气。" },
      },
      {
        ...empty,
        prefix: mini,
        ask: "退回第 18 手。这次先不提白，把黑 H5 往上长，让它有三口气。",
        hint: "沿 H 列向上走一格。",
        answers: {
          H6: "这就是实战第 19 手。黑有 G6、H7、J6 三口气。两种下法都能解围，代价和后续不同。",
        },
      },
      {
        ...empty,
        prefix: mini + " H6",
        ask: "如果有人问黑第 19 手做了什么，哪句能用棋盘证明？",
        hint: "看看白 G5 是否还在。",
        choices: ["提掉了白 G5", "黑 H5 从一气增至三气", "已经保证黑胜"],
        answers: {
          "黑 H5 从一气增至三气":
            "讲棋时先说哪块棋发生了什么变化，再比较另一种走法。单凭这一步不能断言胜负。",
        },
      },
    ],
  },
];

export const eyeSpace: Lesson = {
  title: "分眼的要点",
  problems: [
    {
      black: "C3 D3 E3 F3 G3 C4 D4 F4 G4 C5 G5 C6 D6 F6 G6 C7 D7 E7 F7 G7",
      white: "",
      ask: "五个空点像一朵花，叫花五。黑走哪里能把里面分成四个独立的眼？",
      hint: "找同时挨着另外四个空点的位置。",
      answers: {
        E5: "占住中心后，四个空点互不相通。如果白抢先占住中心，黑就不能照样分眼了。",
      },
    },
    {
      black: "C3 D3 E3 F3 G3 C4 F4 G4 C5 F5 G5 C6 E6 F6 G6 C7 D7 E7 F7 G7",
      white: "",
      ask: "这次是刀五。黑走一手，把上面的一点和下面三个空点分开。",
      hint: "看狭窄处，找 D6 通往下面的必经点。",
      answers: { D5: "D6 单独成眼，D4、E4、E5 组成另一片眼区。" },
    },
    {
      black: "C3 D3 E3 F3 G3 C4 D4 F4 G4 C5 G5 C6 D6 G6 C7 D7 E7 F7 G7",
      white: "",
      ask: "花六多了一个空点。黑占哪里能一次分出三片眼区？",
      hint: "想想花五的中心在哪里。",
      answers: { E5: "D5 和 E4 各自成眼，右上三个空点相连。" },
    },
  ],
};
export const net: Lesson = {
  title: "关门吃与枷吃",
  problems: [
    {
      black: "B3 C2 B4 D2 E3 C5",
      white: "C3",
      ask: "这次先不打吃。在白子的右上方斜走一步，让它往上或往右都只有一条退路。",
      hint: "找同时靠着 C4 和 D3 的空点。",
      answers: {
        D4: "这叫枷。白往 C4 走，黑就能在 D3 提；白往 D3 走，黑就能在 C4 提。",
      },
    },

    {
      black: "B3 C2 B4 D2 E3 C5",
      white: "C3",
      prefix: "D4 C4",
      ask: "白从上边逃了。黑怎样收紧口袋，提掉两颗白子？",
      hint: "C4 周围被堵住了，看看 C3 右边。",
      answers: { D3: "两颗白子只共用 D3 一气。黑占住就能同时提掉它们。" },
    },
    {
      black: "B1 B2 A3",
      white: "A2",
      ask: "白子被挤在一线。黑落在哪里可以封死最后一个出口？",
      hint: "沿左边线往角上看。",
      answers: { A1: "边线外没有气。黑占住 A1，白 A2 被提走。" },
    },
    {
      black: "A3 B3 C3 C2 C1",
      white: "B2",
      ask: "白还可以往左或往下逃。黑先占角上的点，让白无论往哪走都只剩一气。",
      hint: "找 A2 和 B1 都相邻的空点。",
      answers: {
        A1: "这手关上出口。白走 A2 后，黑 B1 提掉两子。换成白走 B1，黑也能在 A2 提。",
      },
      reply: { A1: "A2 B1" },
    },
  ],
};
export const koFight: Lesson = {
  title: "找劫材与应劫",
  problems: [
    {
      ...ko,
      prefix: "C2",
      kind: "point",
      ask: "左下角暂时不能回提。点出右上方只有两口气、可以威胁的黑子。",
      hint: "看看 F7 和 G6 夹着谁。",
      answers: { G7: "黑 G7 剩 H7、G8 两口气。白可以用打吃制造威胁。" },
    },
    {
      ...ko,
      prefix: "C2",
      ask: "白不能立刻回提。请在右上黑 G7 右侧打吃，制造一个需要对方回应的威胁。",
      hint: "利用黑 G7 左边和下边的白子。",
      answers: { H7: "这手威胁叫劫材。黑在 G8 救子叫应劫，盘面已经改变了。" },
      reply: { H7: "G8" },
    },
    {
      ...ko,
      prefix: "C2 H7 G8",
      ask: "白找了劫材，黑已经应劫。现在回到左下角提回黑 C2。",
      hint: "白最初被提掉的位置是 C3。",
      answers: {
        C3: "提回成功。现在换成黑不能立即回提。找劫材时也要比较两处损失的大小。",
      },
    },
  ],
};
