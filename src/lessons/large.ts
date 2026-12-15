import type { Lesson } from "./schema";

const corner = "A4 B4 C4 D4 D3 D2 D1";
const frame = "D16 K16 Q16 Q10";
const fight =
  "R16 D16 Q3 D4 F17 C14 R8 P16 M16 R17 S17 Q17 S15 P14 Q13 P13 Q12 J16 M14 P12 Q11 M12 L12 L15 M15 M13 L13 L14 O15 P15 K17 J17 K16 J15 K15 K14 J14 K13 M11 N11 H14 J12 N18 G16 L11 N10 L9 J18 P18 N8 M7 O17 O18 L18 M17 N7 M6 L8 M8 M9 K10 K8 H10 H11 G10 G14 J11 K12 J10 N6 M5 N5 M4 N4 M3 N3 J7 R5 F3 G13 C6 D6 D7 F4 G4 G3 F2 C5 E6";
const boundary =
  "J1 J2 J3 J4 J5 J6 J7 J8 J9 J10 J11 J12 J13 J14 J15 J16 J17 J18 J19";
const opposite = boundary.replaceAll("J", "L");
const lastPoints =
  "K10 K9 K11 K8 K12 K7 K13 K6 K14 K5 K15 K4 K16 K3 K17 K2 K18 K1";
const ko = { black: "B3 D3 C2", white: "C3 B4 D4 C5" };
const mini = "E5 G5 G4 C4 F5 D6 E7 D7 E8 G3";
const opening = "R16 D16 Q3 D4";

export const large: Lesson[] = [
  {
    title: "实地、厚势与模样",
    problems: [
      {
        black: corner + " " + frame,
        white: "Q4 K4",
        kind: "point",
        ask: "实地是已经守住的地盘。请点左下角封闭区域正中的空点。",
        hint: "左边、下边和两排黑子围出一个三乘三的方块。",
        answers: {
          B2: "这九个空点已有完整边界。上边黑子之间还有入口，不能照样算九目。",
        },
      },
      {
        black: corner + " " + frame,
        white: "Q4 K4",
        turn: "W",
        ask: "黑上方的潜在地盘叫模样。执白在 K16 正下方隔两路落子，试探它有多牢。",
        hint: "中间空着 K15 和 K14。",
        answers: { K13: "白棋能从中央靠近，说明有影响力的地方仍有争夺余地。" },
      },
      {
        black: "D7 E7 F7 G7 H7 D6 D5 E5 F5 G5 H5 H6 F6",
        white: "K7 Q16 Q4",
        ask: "厚势能支援外面的战斗。让黑墙向右伸一手，紧贴白 K7 左侧发起攻击。",
        hint: "黑墙最右端在 H7，棋盘列号跳过 I。",
        answers: { J7: "白向上长。黑 J7 与 H7 实连，整面墙为这手提供了气。" },
        reply: { J7: "K8" },
      },
    ],
  },
  {
    title: "打入还是侵消",
    problems: [
      {
        black: frame,
        white: "D4 K10 Q4",
        turn: "W",
        ask: "打入就是深入对方的范围。先试在 D16 与 K16 之间的三线上打入，离两颗黑子同样远。",
        hint: "从上边数第三行是第 17 行。",
        answers: { G17: "黑从右侧逼近。白尚未安定，下一手要考虑向哪里展开。" },
        reply: { G17: "H17" },
      },
      {
        black: frame + " H17",
        white: "D4 K10 Q4 G17",
        turn: "W",
        ask: "右侧受阻。白 G17 向中央跳一步，隔一个空点给自己留出路。",
        hint: "从 G17 沿同一列往下两格。",
        answers: {
          G15: "白获得向中央发展的空间。G16 仍是断点，跳出并不保证活棋。",
        },
      },
      {
        black: frame,
        white: "D4 K10 Q4",
        turn: "W",
        ask: "换成侵消。让 K10 向上跳一步，浅浅削减黑的范围，保持与中腹白棋的联系。",
        hint: "留出 K11，别直接钻到底线。",
        answers: {
          K12: "黑若从上方挡住，白仍可向 K10 一带接应。代价是容许黑守住较多上边地盘。",
        },
        reply: { K12: "K14" },
      },
    ],
  },
  {
    title: "中盘先救谁",
    problems: [
      {
        black: "C6 D7 E6 Q16 R16",
        white: "D6 P16 K4",
        turn: "W",
        kind: "point",
        ask: "两处白棋都靠近黑棋。点出只剩一气、下一手可能被提的白子。",
        hint: "逐个数 D6 和 P16 上下左右的空点。",
        answers: { D6: "三面被围，D6 只剩下方一气。P16 还有三口气。" },
      },
      {
        black: "",
        white: "",
        prefix: fight,
        ask: "李世石对 AlphaGo 第一局。黑 89 刚落在 E6。白要直接救出 D6，往哪里长？",
        hint: "C6、D7、E6 都被黑占住了。",
        answers: { D5: "白 90 连上 C5，整块有五口气。眼前的打吃解除了。" },
        wrong: { A1: "D5" },
      },
      {
        black: "",
        white: "",
        prefix: fight + " A1",
        ask: "回到同一局面，假设白脱先去了 A1。执黑走出刚才的威胁。",
        hint: "把白 D6 的最后一气占住。",
        answers: {
          D5: "白 D6 被提。打算弃子时，要先看清损失，再比较别处换来的利益。",
        },
      },
      {
        black: "D5 D3 C4 G4 G6 H5",
        white: "D4 F5 G5 E4",
        turn: "W",
        ask: "白 G5 附近有两子，D4 附近也有两子。试把 F5 向下长一格，连接 E4，先保住两边。",
        hint: "找 F5 与 E4 共同相邻的下方空点。",
        answers: {
          F4: "四颗白子接成一块，左右可以共享气。先找能同时照顾两边的点。",
        },
      },
    ],
  },
  {
    title: "形势判断",
    problems: [
      {
        black: corner + " " + frame,
        white: "T4 S4 R4 Q4 Q3 Q2 Q1",
        kind: "point",
        ask: "先估确定的空。点出白棋右下角封闭区的中心。",
        hint: "右下角最后三列是 R、S、T。",
        answers: { S2: "两角各围九个空点。上边黑模样还没封住，暂时单列。" },
      },
      {
        black: corner + " " + frame,
        white: "T4 S4 R4 Q4 Q3 Q2 Q1",
        choices: ["黑必胜", "白必胜", "还不能断定"],
        ask: "只知道两角空点一样多，能断定全盘胜负吗？",
        hint: "还要看未定区域、活子和贴目。",
        answers: {
          还不能断定:
            "双方仍可在上边和中央争夺。先分开记已围住的空和未定区域。",
        },
      },
      {
        black: boundary,
        white: opposite,
        prefix: lastPoints,
        ask: "练一次精确估算。黑白各占九列，含活子。中线只剩一个公点，黑先填上。",
        hint: "沿 K 列往上找。",
        answers: {
          K19: "黑有 9×19＋10＝181 点，白有 9×19＋9＝180 点。加贴目后，白反而领先。",
        },
      },
      {
        black: boundary,
        white: opposite,
        prefix: lastPoints + " K19",
        choices: ["黑胜 1 目", "白胜 6.5 目", "白胜 7.5 目"],
        ask: "黑 181 点，白 180 点。白再加 7.5 目，结果如何？",
        hint: "先算黑比白多多少，再加贴目。",
        answers: {
          "白胜 6.5 目":
            "盘面黑多 1 点，白另有 7.5 目。估算时别忘了规则给出的贴目。",
        },
      },
    ],
  },
  {
    title: "大官子到单官",
    problems: [
      {
        black: "A4 B4 D4 D3 D2 D1 J1 J2 J3",
        white: "E4 E3 E2 E1 L1 L2 L3 C6",
        ask: "左下角有一个缺口。先补上，别急着填 J1 与 L1 之间的公点。",
        hint: "在 A4 到 D4 这排黑子中间找缺口。",
        answers: {
          C4: "黑连成一道边界，保住了左下角九个空点。白若先钻进来，仍要继续争夺。",
        },
        wrong: { K1: "C4" },
      },
      {
        black: boundary,
        white: opposite,
        prefix: lastPoints,
        ask: "这次两边都封好了。按面积计分，填完最后一个单官。",
        hint: "黑白两行长墙之间，还有一个空交叉点。",
        answers: {
          K19: "原来双方都不占的空点，现在算作一颗黑子。接下来检查死活与边界。",
        },
      },
      {
        black: boundary,
        white: opposite,
        prefix: lastPoints + " K19",
        ask: "轮白。没有死子争议，边界已定，公点也填完了。怎样邀请对方结束？",
        hint: "可以放弃本回合的落子。",
        answers: {
          pass: "白停一手，黑也停一手。两次连续停着后按本局规则计算胜负。",
        },
        reply: { pass: "pass" },
      },
    ],
  },
  {
    title: "独立下完全盘",
    problems: [
      {
        black: "",
        white: "",
        prefix: "Q16 D16 Q4",
        ask: "布局练习。白想占唯一空角，选择该角的星位、小目或三三。",
        hint: "空角在左下。星位与两条边都相隔三格。",
        answers: {
          D4: "星位偏向外围发展。",
          C4: "小目兼顾守角与向上发展。",
          D3: "小目也可以从另一侧占角。",
          C3: "三三更贴近角地，向外发展要另作安排。",
        },
      },
      {
        black: "Q16 Q4 D10 F10",
        white: "D16 D4 E11 E9",
        ask: "中盘练习。左边黑棋被上下两颗白子瞄着。补住断点，连好两子。",
        hint: "找 D10 和 F10 中间的一点。",
        answers: { E10: "两块黑棋连成一块，同时隔开上下白子。" },
      },
      {
        black: "T4 S4 Q4 Q3 Q2 Q1",
        white: "P4 P3 P2 P1 R6",
        ask: "收官练习。白准备从 R6 往右下角钻。黑先把第四行的边界封住。",
        hint: "右下角从 Q4 到 T4 还缺一子。",
        answers: { R4: "九个空点围住了。整局里也要在停手前沿各条边检查缺口。" },
      },
    ],
  },
  {
    title: "谁下了哪一步",
    problems: [
      {
        black: "",
        white: "",
        ask: "九路实战谱。黑 1 下在天元，也就是棋盘正中。请摆出第一手。",
        hint: "从左往右、从下往上各数五个交叉点。",
        answers: { E5: "黑 1 在 E5，白 2 在 G5。数字代表手数。" },
        reply: { E5: "G5" },
      },
      {
        black: "",
        white: "",
        prefix: "E5 G5",
        ask: "第 3 手轮黑。棋谱写 G4，试着摆出来。",
        hint: "找白 2 正下方的一点。",
        answers: {
          G4: "接下来白 4 在 C4，黑 5 在 F5。普通分先局中，黑先，白后。",
        },
        reply: { G4: "C4 F5" },
      },
      {
        black: "",
        white: "",
        prefix: "E5 G5 G4 C4 F5",
        ask: "白 6 在 D6。摆出这一手，再看双方怎样走到第 10 手。",
        hint: "在 C4 右一列、上两行。",
        answers: { D6: "接着黑 E7、白 D7、黑 E8、白 G3。下一手轮黑。" },
        reply: { D6: "E7 D7 E8 G3" },
      },
      {
        black: "C3 G7",
        white: "",
        turn: "W",
        ask: "让子谱写 AB[gc][cg]、PL[W]。两颗黑子已摆好，白 1 走左上三三。",
        hint: "从左、从上各数三个交叉点。",
        answers: { C7: "AB 是初始黑子，PL[W] 指定白先。初始摆子不计入手数。" },
      },
    ],
  },
  {
    title: "同一点两个编号",
    problems: [
      {
        ...ko,
        ask: "黑 1 提劫。请走在白 C3 唯一的气上。",
        hint: "白子上方的空点。",
        answers: { C4: "C3 的白子消失。黑 1 现在只剩刚空出来的一气。" },
      },
      {
        ...ko,
        prefix: "C4",
        kind: "illegal",
        ask: "图下注记写着「白 4 提回」。白 2 能马上走在那里吗？点一下试试。",
        hint: "找刚才被提走的白子的位置。",
        answers: { C3: "马上提回会重现旧局面。白需要先去别处找劫材。" },
      },
      {
        ...ko,
        prefix: "C4 A8 H8",
        ask: "假设白 2、黑 3 在别处交换过。白 4 现在提回，落在哪里？",
        hint: "白 4 与最初被提的白子重合。",
        answers: {
          C3: "黑 1 被提掉了。只看终图会漏掉这手，所以要按编号和图下注记回放。",
        },
      },
      {
        black: "",
        white: "",
        prefix: mini,
        choices: ["黑 1", "黑 11", "白 10"],
        ask: "前一张图到白 10 为止。下一张图重新编号，图上黑 1 对应全局哪一手？",
        hint: "把之前的十手加回来。",
        answers: { "黑 11": "分谱从 1 重新编号，整盘棋的手数仍然连续。" },
      },
    ],
  },
  {
    title: "读懂讲解图",
    problems: [
      {
        black: "",
        white: "",
        prefix: mini + " F4 F2 D3 C3 E2 H4 H5 J5",
        kind: "point",
        ask: "图例写「△ 为黑 17，A 为 H6，B 为 G6」。黑 17 下在 H5。点出这颗被打吃的黑子。",
        hint: "它夹在白 G5 和 J5 之间。",
        answers: {
          H5: "三角指向讲解对象，字母表示候选点，字母本身没有先后次序。",
        },
      },
      {
        black: "",
        white: "",
        prefix: mini + " F4 F2 D3 C3 E2 H4 H5 J5",
        ask: "先摆变化图。变化 1 走 B 提白 G5。B 在 G6。",
        hint: "占住白 G5 上方的一气。",
        answers: {
          G6: "变化 1 提掉白 G5。它只是试下的分支，不能把它和实战 19 连着摆。",
        },
      },
      {
        black: "",
        white: "",
        prefix: mini + " F4 F2 D3 C3 E2 H4 H5 J5",
        ask: "退回白 18 后的盘面。实战黑 19 在 A 长出，救 H5。",
        hint: "沿 H 列往上走一格。",
        answers: { H6: "黑 19 让 H5 这块棋有了三口气。现在可以继续接白 20。" },
      },
      {
        black: "",
        white: "",
        prefix: mini + " F4 F2 D3 C3 E2 H4 H5 J5 H6",
        ask: "实战白 20 转到 H2。请在棋盘上摆出这手脱先。",
        hint: "从右边数第二列，从下边数第二行。",
        answers: {
          H2: "白没有在原处继续应，而是转到别处。读谱时可以再问，原处还留着什么威胁？",
        },
      },
    ],
  },
  {
    title: "我来讲一盘",
    problems: [
      {
        black: "",
        white: "",
        prefix: opening,
        ask: "李世石执黑，AlphaGo 执白。四角已有棋。黑 5 在左上角挂白 D16，实战点在第 17 行，向右两列。",
        hint: "从 D16 向右两列、向上一行。",
        answers: {
          F17: "黑靠近左上角，限制白沿上边展开。白 6 转向左边，在 C14 应对。",
        },
        reply: { F17: "C14" },
      },
      {
        black: "",
        white: "",
        prefix: fight,
        kind: "point",
        ask: "切到黑 89 后。请指出黑 E6 正在打吃哪颗白棋，再说说白若不应会怎样。",
        hint: "检查 E6 左边那颗白子的气。",
        answers: { D6: "白 D6 只剩 D5 一气。若白走远处，黑 D5 可以提一子。" },
      },
      {
        black: "",
        white: "",
        prefix: fight + " D5",
        kind: "point",
        ask: "白 90 在 D5 接应。点出它左边原来就有的白子，说明这一手为什么有效。",
        hint: "沿第五行往左看一个交叉点。",
        answers: { C5: "D5 把 D6 和 C5 接成一块。共享气以后，这块棋有五气。" },
      },
      {
        black: "",
        white: "",
        prefix: fight + " D5",
        choices: ["白胜 7.5 目", "白中盘胜", "黑中盘胜"],
        ask: "这是中途盘面。整局谱头写 KM[7.5] 和 RE[W+R]。这盘棋最终如何结束？",
        hint: "KM 表示贴目。RE 记录结果，W 是白，R 表示认输。",
        answers: {
          白中盘胜: "黑方认输，白方获胜。7.5 是贴目，不能当成最后的胜负差。",
        },
      },
    ],
  },
];
