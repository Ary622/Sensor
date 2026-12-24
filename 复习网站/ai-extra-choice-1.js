const AI_EXTRA_CHOICE_1 = [
  {
    id: 125,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "敏感元件的作用",
    stem: "敏感元件在传感器中的主要作用是（ ）。",
    options: [
      "直接感受被测量并输出相应的非电量",
      "把微弱电压放大到标准电平",
      "把模拟信号转换为数字信号",
      "为整个测量装置提供稳定电源"
    ],
    accepted: [0],
    answerLabel: "A",
    explanation: "敏感元件直接感受被测量，并产生与被测量有关的非电量输出；转换元件再把该非电量转换为电量。放大、模数转换和供电属于后续或辅助环节。"
  },
  {
    id: 126,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "转换元件的作用",
    stem: "转换元件在传感器中的主要作用是（ ）。",
    options: [
      "直接显示被测量的数值",
      "将敏感元件输出的非电量转换为便于测量的电信号",
      "消除被测信号中的全部噪声",
      "为敏感元件提供机械保护"
    ],
    accepted: [1],
    answerLabel: "B",
    explanation: "转换元件承接敏感元件的输出，把位移、应变等非电量转换成电阻、电压、电荷等电量，便于后续调理与测量。"
  },
  {
    id: 127,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "能量转换型传感器",
    stem: "下列传感器中，通常属于能量转换型的是（ ）。",
    options: ["电阻应变片", "热电偶", "热敏电阻", "电位器式传感器"],
    accepted: [1],
    answerLabel: "B",
    explanation: "热电偶利用热电效应直接产生热电势，属于能量转换型传感器。电阻应变片、热敏电阻和电位器式传感器通常需要外部电源，属于能量控制型。"
  },
  {
    id: 128,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "能量控制型传感器",
    stem: "下列传感器中，通常属于能量控制型的是（ ）。",
    options: ["光电池", "压电式传感器", "热电偶", "电阻应变片"],
    accepted: [3],
    answerLabel: "D",
    explanation: "电阻应变片工作时需要外加激励电源，被测量控制电阻和输出电压，属于能量控制型。光电池、压电式传感器和热电偶可直接把相应能量转换为电信号，通常属于能量转换型。"
  },
  {
    id: 129,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "物性型传感器的识别",
    stem: "下列传感器中，主要依靠敏感材料本身物理性质变化工作的是（ ）。",
    options: ["电容式传感器", "电感式传感器", "压电式传感器", "电位器式传感器"],
    accepted: [2],
    answerLabel: "C",
    explanation: "压电式传感器依靠压电材料本身的压电性质工作，属于物性型。电容式、电感式和电位器式主要依靠极距、磁路或触点位置等结构参量变化，属于结构型。"
  },
  {
    id: 130,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "光敏传感器的分类",
    stem: "光敏电阻利用材料受光照后电阻率发生变化的性质工作，它通常属于（ ）。",
    options: ["结构型传感器", "物性型传感器", "机械式传感器", "热电式传感器"],
    accepted: [1],
    answerLabel: "B",
    explanation: "光敏电阻主要依靠半导体材料受光照后载流子浓度和电阻率变化的性质工作，属于物性型传感器；同时它把光能转换为电参量变化，也常归入光电式传感器。"
  },
  {
    id: 131,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "固体图像传感器的归类",
    stem: "固体图像传感器以光电转换和电荷存储、转移为核心，按工作原理通常归入（ ）。",
    options: ["电容式传感器", "电感式传感器", "光电式传感器", "磁电式传感器"],
    accepted: [2],
    answerLabel: "C",
    explanation: "固体图像传感器通过光敏单元完成光电转换，并利用电荷的存储与转移形成图像信号，因此按工作原理归入光电式传感器。"
  },
  {
    id: 132,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "放大器在测量系统中的归属",
    stem: "在传感器测量系统中，放大器的主要作用属于（ ）。",
    options: ["敏感作用", "转换作用", "信号调理作用", "显示记录作用"],
    accepted: [2],
    answerLabel: "C",
    explanation: "放大器对传感器输出的微弱电信号进行幅值放大，使其满足传输、处理和显示要求，属于信号调理环节，不属于传感器的基本组成。"
  },
  {
    id: 133,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "传感器的核心功能",
    stem: "传感器最核心的功能是（ ）。",
    options: [
      "把被测量转换为便于传输和处理的信号",
      "只负责保存测量数据",
      "把电能转换为机械能",
      "替代所有后续数据处理环节"
    ],
    accepted: [0],
    answerLabel: "A",
    explanation: "传感器负责感受被测量，并把它转换为便于传输、调理、处理和显示的信号。数据保存、复杂运算等通常由后续测量系统完成。"
  },
  {
    id: 134,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "传感器的基本组成",
    stem: "下列环节中，通常不属于传感器基本组成的是（ ）。",
    options: ["敏感元件", "转换元件", "信号调理电路", "以上三项中只有信号调理电路不属于基本组成"],
    accepted: [2],
    answerLabel: "C",
    explanation: "通常意义上的传感器由敏感元件和转换元件组成。信号调理电路和辅助电源属于完整测量装置的重要组成部分，但不属于传感器的基本组成。"
  },
  {
    id: 135,
    source: "AI 拓展",
    chapter: "ch1",
    type: "single",
    topic: "传感器与完整测量系统的关系",
    stem: "关于传感器与测量系统的关系，下列说法正确的是（ ）。",
    options: [
      "传感器已经包含显示、存储和全部数据处理环节",
      "测量系统只包括敏感元件和转换元件",
      "传感器是测量系统的核心环节，测量系统还包括调理、采集和显示等部分",
      "传感器与测量系统的组成完全相同"
    ],
    accepted: [2],
    answerLabel: "C",
    explanation: "传感器通常由敏感元件和转换元件构成，是把被测量转换为电信号的核心环节；完整测量系统还包括信号调理、采集、处理和显示记录等部分。"
  },
  {
    id: 136,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "周期谐波叠加的条件",
    stem: "若干正弦分量叠加后仍为周期信号的条件是（ ）。",
    options: [
      "各分量频率之比全为有理数",
      "各分量幅值必须相等",
      "各分量相位必须都为零",
      "各分量频率必须完全相同"
    ],
    accepted: [0],
    answerLabel: "A",
    explanation: "若各正弦分量的频率之比全为有理数，就能找到各分量周期的公共整数倍，从而形成公共周期。若频率比不全为有理数，则通常构成准周期信号。"
  },
  {
    id: 137,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "准周期信号的频谱",
    stem: "准周期信号在频域中的频谱特点是（ ）。",
    options: ["连续谱", "离散谱", "只有直流分量", "不存在频率分量"],
    accepted: [1],
    answerLabel: "B",
    explanation: "准周期信号由有限个或可数无限个正弦分量组成，各频率分量仍是一根根谱线，因此频谱具有离散性；但由于频率比不全为有理数，整体不存在公共周期。"
  },
  {
    id: 138,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "瞬态信号的特点",
    stem: "下列信号中，最适合归为瞬态信号的是（ ）。",
    options: [
      "x(t)=3cos(20πt)",
      "x(t)=2cos(4πt)+3sin(6√2πt)",
      "x(t)=5e^(−3t)cos(20πt)，t≥0",
      "均值为 0、方差恒定的随机噪声"
    ],
    accepted: [2],
    answerLabel: "C",
    explanation: "瞬态信号属于非周期信号，通常持续时间有限或随时间衰减，并能用确定函数描述。第三项含衰减因子，属于瞬态信号；第一项为周期信号，第二项为准周期信号，第四项为随机信号。"
  },
  {
    id: 139,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "随机信号的描述方法",
    stem: "对随机信号进行描述时，通常采用的方法是（ ）。",
    options: [
      "用唯一确定的三角级数展开",
      "用均值、方差、相关函数和功率谱等统计参数描述",
      "只记录某一时刻的瞬时值即可完整描述",
      "证明它一定存在固定周期"
    ],
    accepted: [1],
    answerLabel: "B",
    explanation: "随机信号的幅值变化不能预先用确定的时间函数描述，必须从统计角度研究，常用均值、方差、概率分布、相关函数和功率谱等统计参数。"
  },
  {
    id: 140,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "确定信号的范围",
    stem: "下列信号类别中，全部属于确定信号的是（ ）。",
    options: [
      "周期信号、准周期信号、瞬态信号",
      "周期信号、随机噪声、瞬态信号",
      "准周期信号、随机信号、白噪声",
      "只要幅值是时间的函数就都属于随机信号"
    ],
    accepted: [0],
    answerLabel: "A",
    explanation: "能用确定的时间函数准确描述的信号称为确定信号，周期信号、准周期信号和瞬态信号都属于此类；随机信号不能预先用确定函数描述，只能用统计方法分析。"
  },
  {
    id: 141,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "傅里叶系数的含义",
    stem: "周期信号傅里叶级数中各次谐波的系数，主要用于确定该谐波分量的（ ）。",
    options: ["频率和采样率", "幅值和相位", "采样间隔和周期", "功率谱的置信区间"],
    accepted: [1],
    answerLabel: "B",
    explanation: "同次谐波的余弦项系数 aₙ 与正弦项系数 bₙ 共同决定该次谐波的幅值和初相位；频率位置由谐波次数和基频决定。"
  },
  {
    id: 142,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "谐波幅值的计算",
    stem: "某次谐波表示为 xₙ(t)=3cos(nω₀t)+4sin(nω₀t)，则该次谐波的幅值为（ ）。",
    options: ["3", "4", "5", "7"],
    accepted: [2],
    answerLabel: "C",
    explanation: "同频正弦与余弦分量合成后的幅值为 Aₙ=√(aₙ²+bₙ²)=√(3²+4²)=5，而不是把幅值直接相加得到 7。"
  },
  {
    id: 143,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "谐波初相位的计算",
    stem: "某次谐波可写成 cos(nω₀t)+√3sin(nω₀t)，其合并为 Aₙcos(nω₀t+φₙ) 后的初相位 φₙ 为（ ）。",
    options: ["60°", "−60°", "30°", "−30°"],
    accepted: [1],
    answerLabel: "B",
    explanation: "由 φₙ=−arctan(bₙ/aₙ) 得 φₙ=−arctan(√3/1)=−60°；对应幅值 Aₙ=√(1²+(√3)²)=2。"
  },
  {
    id: 144,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "傅里叶级数中的直流分量",
    stem: "周期信号 x(t)=6+8cos(100πt)+4sin(300πt) 的直流分量为（ ）。",
    options: ["0", "4", "6", "8"],
    accepted: [2],
    answerLabel: "C",
    explanation: "傅里叶级数中的常数项 a₀ 表示直流分量。表达式中的常数项为 6，其余两项分别对应 50 Hz 和 150 Hz 的交流谐波分量。"
  },
  {
    id: 145,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "周期信号频谱的基本性质",
    stem: "周期信号频谱通常不具有下列哪项性质？",
    options: ["离散性", "谐波性", "收敛性", "在有限频带内连续分布"],
    accepted: [3],
    answerLabel: "D",
    explanation: "周期信号的傅里叶级数频谱具有离散性、谐波性和收敛性：谱线只出现在基频整数倍处，并随谐波次数增加总体趋于衰减；它不是连续谱。"
  },
  {
    id: 146,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "由角频率求基频",
    stem: "周期信号 x(t)=5+2cos(200πt) 的基频为（ ）。",
    options: ["50 Hz", "100 Hz", "200 Hz", "200π Hz"],
    accepted: [1],
    answerLabel: "B",
    explanation: "余弦项的角频率 ω₀=200π rad/s，由 f₀=ω₀/(2π)=200π/(2π)=100 Hz，因此周期为 0.01 s。"
  },
  {
    id: 147,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "谐波频率的计算",
    stem: "某周期信号的基频为 40 Hz，则它的三次谐波频率为（ ）。",
    options: ["40 Hz", "80 Hz", "120 Hz", "160 Hz"],
    accepted: [2],
    answerLabel: "C",
    explanation: "n 次谐波频率为 nf₀。基频 f₀=40 Hz，所以三次谐波频率为 3×40=120 Hz。"
  },
  {
    id: 148,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "时域压缩对频谱的影响",
    stem: "若连续时间信号 x(t) 在时域压缩为 x(2t)，则其傅里叶变换频谱通常（ ）。",
    options: [
      "频带变宽，幅值降低",
      "频带变宽，幅值增高",
      "频带变窄，幅值降低",
      "频带变窄，幅值增高"
    ],
    accepted: [0],
    answerLabel: "A",
    explanation: "尺度性质为 x(at) ↔ (1/|a|)X(f/a)。当 a=2 时，时域压缩为原来的 1/2，频带扩展为原来的 2 倍，频谱幅值乘以 1/2。"
  },
  {
    id: 149,
    source: "AI 拓展",
    chapter: "ch2",
    type: "single",
    topic: "零幅值谐波的相位",
    stem: "周期信号的傅里叶级数中，某次谐波的幅值恰好为 0，则关于该次谐波的说法正确的是（ ）。",
    options: [
      "该次谐波仍有唯一确定的初相位",
      "该次谐波初相位通常取 90°",
      "该次谐波幅值为 0，相位通常没有定义",
      "该次谐波一定比基频高"
    ],
    accepted: [2],
    answerLabel: "C",
    explanation: "谐波幅值为 0 时，该频率处没有可观察的正弦分量，相位没有定义，相频图通常不标出该点。"
  }
];

AI_EXTRA_QUESTIONS.push(...AI_EXTRA_CHOICE_1);
