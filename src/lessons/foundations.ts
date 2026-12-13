import type { Lesson } from "./schema";

const empty = { black: "", white: "" };
export const firstLook: Lesson = {
  title: "认识棋盘与落子",
  problems: [
    {
      ...empty,
      kind: "point",
      ask: "先找棋盘正中央的交叉点，轻点一下。",
      hint: "找第五列和第五行交会的点。",
      answers: {
        E5: "这里叫天元。9 路有 9 条横线和 9 条竖线，一共 81 个落子点。",
      },
    },
    {
      ...empty,
      kind: "point",
      ask: "横向用字母，纵向从下往上数。点一下从左数第三列、从下数第二行的交叉点。",
      hint: "从左下角 A1 向右两格、向上一格。",
      answers: { C2: "这就是 C2。横坐标跳过 I，所以 9 路最右一列是 J。" },
    },
    {
      ...empty,
      ask: "开始一局分先棋。你执黑，第一手下在左下角 C3。",
      hint: "从左和从下各数到第三条线。",
      answers: {
        C3: "黑先白后。白在右上 G7 回应，现在又轮到黑。棋子落下后不能搬动。",
      },
      reply: { C3: "G7" },
    },
    {
      ...empty,
      prefix: "C3 G7",
      ask: "黑第二次落子。选择另一个还空着的角，走离两条边都三路的点。",
      hint: "找左上或右下。",
      answers: {
        C7: "黑沿左边发展。两颗黑子之间还有空隙，白可以进入。",
        G3: "黑沿下边发展。以后要想办法围住更多交叉点。",
      },
    },
    {
      ...empty,
      prefix: "C3 G7 C7",
      ask: "双方轮流下。现在轮谁？",
      choices: ["黑棋", "白棋"],
      hint: "刚下的是左上角的黑棋。",
      answers: {
        白棋: "轮到白棋。最终要比较双方活子和围住的空点，再加贴目。先学怎么让棋子留在棋盘上。",
      },
    },
  ],
};
export const escape: Lesson = {
  title: "被打吃了怎么逃",
  problems: [
    {
      black: "E5",
      white: "D5 E4 F5",
      ask: "你执黑。黑棋被打吃了，往外长一格，让它有三口气。",
      hint: "找黑子仅剩的空点。",
      answers: { E6: "两颗黑子现在连在一起，共有 D6、E7、F6 三口气。" },
      wrong: { A1: "E6" },
    },
    {
      black: "A2 A4 B4",
      white: "A1 B2",
      ask: "左边的黑子只有一口气。把它接到上面的同伴。",
      hint: "找 A2 和 A4 之间的空点。",
      answers: { A3: "接上以后，整块棋共用气。沿边逃跑前先看有没有同伴。" },
    },
    {
      black: "B1 C2 B3",
      white: "B2 A1 A3",
      ask: "黑 B1 只剩 C1 一气。先找一手能提白、又能让 B1 多一气的棋。",
      hint: "白 B2 左侧只剩一气。",
      answers: {
        A2: "先提白 B2 和 A1。黑 B1 周围新空出两点，救子也可以靠反提。",
      },
    },
  ],
};
export const tiger: Lesson = {
  title: "虎口与反提",
  problems: [
    {
      black: "C4 D3 E4",
      white: "",
      turn: "W",
      ask: "白棋试着进入三颗黑子中间的虎口。看看黑从哪边封口。",
      hint: "三颗黑子都挨着 D4。",
      answers: { D4: "白刚下就只剩上面一气，黑 D5 提走了它。" },
      reply: { D4: "D5" },
    },
    {
      black: "E7 F6 G7",
      white: "F7",
      ask: "这次你执黑。白已进入虎口，请占住它的最后一气。",
      hint: "沿 F 列向上看。",
      answers: { F8: "白 F7 被提。虎口只有一个出口，下进去前先查气。" },
    },
    {
      black: "C4 D3 E4",
      white: "C3 D2 E3",
      turn: "W",
      ask: "同样是虎口，下面的黑子却只剩一气。白能从里面提掉它吗？",
      hint: "找黑 D3 的最后一气。",
      answers: {
        D4: "白先提掉 D3，又有 D5 这个出口。看到虎口也要检查周围的气。",
      },
    },
  ],
};
const chase = { black: "E6 F5 F8", white: "F6" };
export const direction: Lesson = {
  title: "从哪一边打吃",
  problems: [
    {
      ...chase,
      ask: "白 F6 有两口气。黑想把白赶向上方同伴 F8，该堵哪一侧？",
      hint: "留着上边的 F7，把右侧封住。",
      answers: { G6: "白向上长，撞到黑 F8。它现在只能往 E7 或 G7 走。" },
      reply: { G6: "F7" },
    },
    {
      ...chase,
      ask: "退回原图，黑从上面打吃。看看白往右走以后有几口气。",
      hint: "占住 F6 上面的气。",
      answers: {
        F7: "白 G6 后有 G5、H6、G7 三气。比上一图多一气，黑更难连续追赶。",
      },
      reply: { F7: "G6" },
    },
    {
      black: "H8 J7 L8",
      white: "J8",
      ask: "换一张图。要逼白往右撞向黑 L8，黑该从哪一边打吃？",
      hint: "白 J8 有 J9 和 K8 两口气。",
      answers: { J9: "白向右逃，黑 L8 已经挡在前方。白只剩 K7、K9 两气。" },
      reply: { J9: "K8" },
    },
  ],
};
const endings = { black: "A3 B2 S19 S18 T17", white: "A2 A1 B1 T18" };
export const compare: Lesson = {
  title: "比较两处官子的大小",
  problems: [
    {
      ...endings,
      ask: "两处白棋都在被打吃。先点出左下角相连的三颗白子中的任意一颗。",
      kind: "point",
      hint: "白 A2、A1 和 B1 实连。",
      answers: {
        A2: "把整块的气一起数，先查白能逃向哪里。",
        A1: "A1 把另外两子接在一起，共用剩下的气。",
        B1: "B1 接上 A1，要按整块计算。",
      },
    },
    {
      ...endings,
      ask: "只比较这手提到的子。黑想先提左下的三颗白子，该走哪里？",
      hint: "找 B1 右边最后一气。",
      answers: {
        C1: "三子同时被提掉。空出的地方还要看最终边界，不能再把提子数重复加到面积里。",
      },
    },
    {
      ...endings,
      ask: "换到右上，黑试着只提一子，看看白怎样救出左下三子。",
      hint: "右上白 T18 只剩 T19。",
      answers: {
        T19: "这里只提一子，白可以在左下抢到 C1，留下 C2、D1 两气。比较官子要看对手接下来能走什么。",
      },
      reply: { T19: "C1" },
    },
  ],
};
