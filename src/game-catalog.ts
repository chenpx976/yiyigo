/** Shared local replay catalog. Sources and licenses belong to each record. */
export interface GameRecord {
  file: string;
  title: string;
  event: string;
  n: 9 | 13 | 19;
  source: string;
  credit: string;
  license?: string;
}
export const gameRecords: readonly GameRecord[] = [
  {
    "file": "cho",
    "title": "赵治勋 × 曹薰铉 · 2015",
    "event": "韩国现代围棋 70 周年纪念赛",
    "n": 19,
    "source": "https://github.com/gogameguru/commented-go-games/blob/master/2015/08/Cho-Chikun-vs-Cho-Hunhyun-20150726-Commentary-An-Younggil-8p.sgf",
    "credit": "棋谱与原评注：Go Game Guru / An Younggil",
    "license": "CC BY-NC-SA 4.0"
  },
  {
    "file": "gu",
    "title": "古力 × 周睿羊 · 2015",
    "event": "第 10 届春兰杯决赛",
    "n": 19,
    "source": "https://github.com/gogameguru/commented-go-games/blob/master/2015/06/Gu-Li-vs-Zhou-Ruiyang-20150603-Commentary-An-Younggil.sgf",
    "credit": "棋谱与原评注：Go Game Guru / An Younggil",
    "license": "CC BY-NC-SA 4.0"
  },
  {
    "file": "lee",
    "title": "李世石 × 陈耀烨 · 2013",
    "event": "三星杯",
    "n": 19,
    "source": "https://github.com/gogameguru/commented-go-games/blob/master/2015/08/Lee-Sedol-vs-Chen-Yaoye-20131008-Commentary-An-Younggil.sgf",
    "credit": "棋谱与原评注：Go Game Guru / An Younggil",
    "license": "CC BY-NC-SA 4.0"
  },
  {
    "file": "mini-871010",
    "title": "仓桥正行 × 石田笃司 · 1987",
    "event": "Mini-Go 电视快棋",
    "n": 9,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/9x9/Minigo/871010.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "mini-871031",
    "title": "田以生 × 仓桥正行 · 1987",
    "event": "Mini-Go 电视快棋",
    "n": 9,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/9x9/Minigo/871031.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "mini-871114",
    "title": "植木善大 × 田以生 · 1987",
    "event": "Mini-Go 电视快棋",
    "n": 9,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/9x9/Minigo/871114.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "mini-880528",
    "title": "结城聪 × 矢田直己 · 1988",
    "event": "Mini-Go 电视快棋",
    "n": 9,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/9x9/Minigo/880528.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "pro13-4",
    "title": "石田芳夫 × 山下敬吾 · 首轮",
    "event": "2014 职业 13 路锦标赛",
    "n": 13,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/13x13/2014/4.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "pro13-5",
    "title": "张栩 × 高尾绅路 · 半决赛",
    "event": "2014 职业 13 路锦标赛",
    "n": 13,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/13x13/2014/5.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "pro13-7",
    "title": "高尾绅路 × 石田芳夫 · 决赛",
    "event": "2014 职业 13 路锦标赛",
    "n": 13,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/13x13/2014/7.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "pro13-8",
    "title": "王铭琬 × 张栩 · 季军赛",
    "event": "2014 职业 13 路锦标赛",
    "n": 13,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/other_sizes/13x13/2014/8.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；保留原谱来源信息，无评注"
  },
  {
    "file": "alpha-lee-1",
    "title": "李世石 × AlphaGo · 第 1 局",
    "event": "2016 Google DeepMind 挑战赛",
    "n": 19,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/AlphaGo/LeeSedol/1.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；无评注"
  },
  {
    "file": "alpha-lee-2",
    "title": "李世石 × AlphaGo · 第 2 局",
    "event": "2016 Google DeepMind 挑战赛",
    "n": 19,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/AlphaGo/LeeSedol/2.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；无评注"
  },
  {
    "file": "alpha-lee-3",
    "title": "李世石 × AlphaGo · 第 3 局",
    "event": "2016 Google DeepMind 挑战赛",
    "n": 19,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/AlphaGo/LeeSedol/3.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；无评注"
  },
  {
    "file": "alpha-lee-4",
    "title": "李世石 × AlphaGo · 第 4 局",
    "event": "2016 Google DeepMind 挑战赛",
    "n": 19,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/AlphaGo/LeeSedol/4.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；无评注"
  },
  {
    "file": "alpha-lee-5",
    "title": "李世石 × AlphaGo · 第 5 局",
    "event": "2016 Google DeepMind 挑战赛",
    "n": 19,
    "source": "https://homepages.cwi.nl/~aeb/go/games/games/AlphaGo/LeeSedol/5.sgf",
    "credit": "棋谱资料：Andries Brouwer / CWI；无评注"
  }
];

export const recordLabel = (record: GameRecord): string => `${record.n} 路 · ${record.title}`;
