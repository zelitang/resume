// ============================================================
// 聊天分身：DeepSeek（OpenAI 兼容）流式接入 + 免密钥本地兜底
// Key 仅存 localStorage，不上传任何第三方；支持中英双语
// ============================================================
import { RESUME, buildSystemPrompt } from './data.js';

const LS_KEY = 'tzl_avatar_llm_cfg';

export const PRESETS = {
  deepseek: { label: 'DeepSeek', base: 'https://api.deepseek.com', model: 'deepseek-chat' },
  dashscope: { label: '通义千问', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  ark: { label: '火山方舟', base: 'https://ark.cn-beijing.volces.com/api/v3', model: '' },
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  custom: { label: '自定义', base: '', model: '' },
};

export function loadCfg() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; }
}
export function saveCfg(cfg) { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); }

// ---------- 免密钥兜底：基于简历的关键词问答（双语） ----------
const KB = [
  { k: ['你是谁', '介绍一下', '自我介绍', 'who', 'introduce', 'about you'],
    zh: '我是唐泽立，重庆理工大学会计学 2027 届本科生，目标是 AI 产品经理。我的特别之处：财务出身却自己写代码造了四个 AI/数据产品——量化研究系统、自然语言选股引擎、市场日报、K 线拟合智能体。先定义指标再下结论，是我的产品观。想听哪个项目？',
    en: "I'm Tang Zeli, an accounting undergrad (Class of 2027, CQUT) aiming for AI product management. My edge: finance-trained but I code — I've built four AI/data products solo: a quant research system, an NL stock-screening engine, a market daily report, and a candlestick-fitting agent. Define the metric first, then conclude. Which project shall I walk you through?" },
  { k: ['量化', '胜率', '涨停', '封板', 'quant', 'win rate', 'limit-up', 'strategy', 'a股', 'a-share'],
    zh: 'A 股量化研究系统是我从 2026 年 6 月起独立迭代的：自建覆盖 5000+ 标的的行情管线，统一各板块涨跌停口径（修正了 6 开头主板票被误判的老问题），评估按市场阶段条件化统计并剔除买不到的一字板样本，还提出"封板深度"特征。四版推翻重写后，最终 53 笔去重样本、胜率 62.3%、盈亏比 1.55——挤掉水分的真实数字。',
    en: "My A-share quant system (solo since Jun 2026): a 5,000+ ticker data pipeline, unified limit-up rules across boards (fixing systematic 6-prefix misclassification), regime-conditional evaluation with tradability filters excluding unbuyable one-line boards, plus my \"seal depth\" feature. After four rewrites: 53 deduplicated samples, 62.3% win rate, 1.55 P/L ratio — honest numbers with the fluff squeezed out." },
  { k: ['自然语言', '规则引擎', 'json', 'schema', 'nl', 'rule engine', 'screening', '选股'],
    zh: '自然语言选股规则引擎：我设计了"一句话→结构化 JSON 规则"的翻译层，schema 覆盖价格位置、量能、连板数、板块、成交额区间，由大模型做语义解析。最关键的设计是字段缺失时主动追问，绝不用默认值兜底——默认值会让错误静默通过。Python + OpenAI/火山方舟 API，命中后返回原因，可解释。',
    en: 'The NL screening engine translates one sentence into structured JSON rules (price position, volume, consecutive boards, sector, turnover) parsed by an LLM. The key design: ask back on missing fields, never silently default — defaults let errors pass unnoticed. Python + OpenAI/Volcano Ark APIs; matches come with hit reasons, fully explainable.' },
  { k: ['日报', '看板', '监控', '复盘', 'daily', 'dashboard', 'report', 'monitor'],
    zh: '市场风格日报有个我很自豪的产品决策：最初的实时看板我自己用了两周就不再打开，于是砍掉实时性，收敛成"点击即跑"的日报。它扫描全市场涨停/跌停/炸板，提取封单额、封成比、首封时刻、开板次数，按板块聚合连板梯队。单日 5000+ 标的，把 2–3 小时手工复盘压缩到一次点击。用自己的留存数据砍需求，这是 PM 的克制。',
    en: "The market daily report carries my proudest product call: my own real-time dashboard went unopened after two weeks, so I killed real-time and shipped an on-demand report. It scans limit-ups/downs/broken boards, extracts seal value/ratio/first-seal time/reopen counts, and aggregates sector ladders. 5,000+ tickers daily; 2–3 hours of manual review became one click. Cutting features with your own retention data — that's PM restraint." },
  { k: ['k线', 'k 线', '拟合', 'coze', '智能体', 'candlestick', 'agent', 'fitting'],
    zh: 'K 线阶段拟合智能体在 Coze 平台在研：导入 K 线图自动划分单边上升/单边下跌/上下震荡三类阶段，导出分段拟合公式。本质是把我的看图经验显性化、封装成别人能用的工具——AI 时代知识资产的标准做法。',
    en: 'The candlestick phase-fitting agent (in progress on Coze) imports charts, segments them into uptrend/downtrend/range phases and exports piecewise fit formulas — packaging my tacit chart-reading intuition into a tool others can use.' },
  { k: ['天职', '事务所', '税务', '风险', 'baker', 'tianzhi', 'tax', 'intern'],
    zh: '2026 年暑假我在天职国际税务部做税务助理：银行客户的信用风险、资产质量与财务损失分析，梳理信贷/减值/风险敞口的取数口径，把分散字段沉淀成可复用测算模板，获评优秀实习生。口径治理这套功夫，正是 AI 产品评估体系的基本功。',
    en: 'Summer 2026 I was a tax assistant at Baker Tilly China: credit-risk, asset-quality and loss analysis for banking clients, aligning data-extraction definitions and consolidating scattered fields into reusable calculation templates. Awarded Outstanding Intern. That definition-governance discipline is exactly the foundation of AI product evaluation.' },
  { k: ['易开业', '凭证', '账', '核算', 'voucher', 'accounting firm', 'yikaiye'],
    zh: '在易开业我服务 12 家小微企业、整理 2000+ 份凭证，差错率 <2%；统一命名与归档规则让检索效率提升 30%，还用 Excel 搭了应收和费用台账。把杂乱信息结构化——知识库运营和数据资产管理的最小可行实践。',
    en: 'At Yikaiye I served 12 micro-enterprises, processed 2,000+ vouchers at <2% error rate, standardized naming/archiving for +30% retrieval efficiency, and built Excel AR/expense ledgers. Structuring messy information — a minimum viable practice of knowledge-base and data-asset management.' },
  { k: ['家教', '补习', '辅导', '提分', 'tutor', 'teaching', 'math'],
    zh: '2024 暑假我给高一学生补数学和历史：数学 90→120，历史 60→80。方法是先诊断薄弱点、定制方案、每周复盘——用户研究到迭代闭环的微缩版。家长特别满意。',
    en: 'Summer 2024 I tutored a Grade-10 student: math 90→120, history 60→80. Diagnose weaknesses, tailor the plan, review weekly — a miniature user-research-to-iteration loop. The parents were delighted.' },
  { k: ['为什么', '转行', '适合', '产品经理', 'pm', 'why', 'product manager', 'career'],
    zh: '为什么会计出身能做 AI 产品？四条证据：① 财务给我指标口径的严谨——量化系统里我修口径、剔样本，先让数字可信；② 四个项目全部自己设计写码迭代，和工程师零翻译损耗；③ 家教经历给我用户同理心；④ 我敢用自己的留存数据砍掉自己的看板。会写代码、敢证伪、有克制，这就是我。',
    en: 'Why accounting → AI PM? Four proofs: (1) finance gave me metric rigor — I fixed definitions and filtered samples to make numbers trustworthy; (2) all four products designed and coded solo — zero translation loss with engineers; (3) tutoring gave me user empathy; (4) I killed my own dashboard using my own retention data. A PM who codes, falsifies, and exercises restraint.' },
  { k: ['技能', '会什么', 'python', 'sql', 'excel', 'skill', 'stack', 'powerbuilder'],
    zh: '工程：Python（Pandas/Scikit-learn）、SQL、Excel 建模、PowerBuilder 财务软件开发。AI：大模型 API 调用与 Prompt 设计、Coze 智能体搭建。产品：指标口径与评估体系设计。专业底色：会计核算与税法。证书有初级会计和 CET-4。',
    en: 'Engineering: Python (Pandas/Scikit-learn), SQL, Excel modeling, PowerBuilder finance software. AI: LLM APIs & prompt design, Coze agents. Product: metric-definition & evaluation-system design. Domain: accounting & tax law. Certificates: Junior Accountant, CET-4.' },
  { k: ['学校', '学历', '专业', '毕业', '重庆理工', 'school', 'university', 'education', 'degree', 'cqut'],
    zh: '重庆理工大学会计学院，会计学本科全日制，2023 入学 2027 年 6 月毕业。核心课程外我主动补了数据分析与处理技术——财务训练教我最重要的一件事：先把指标定义清楚，再谈结论。',
    en: 'School of Accounting, Chongqing University of Technology — full-time B.Sc., 2023 to June 2027. Beyond core courses I self-added data analysis. The most valuable lesson from finance: define the metric before drawing conclusions.' },
  { k: ['联系', '电话', '邮箱', 'contact', 'email', 'phone', 'reach'],
    zh: '联系方式就在页面上——点「查看联系方式」按钮即可看到手机号和邮箱，欢迎直接约聊！',
    en: 'Contact info is right on the page — hit the "Reveal contact info" button for my phone and email. Happy to schedule a chat!' },
  { k: ['实习', '到岗', '时间', 'available', 'start', 'when'],
    zh: '我是在校生，可尽快到岗实习，寒暑假全职，学期内可协商弹性安排，具体邮件沟通确认。',
    en: "I'm available for internship soon — full-time during breaks, flexible during semesters. Details over email." },
  { k: ['优势', '亮点', '凭什么', '竞争力', 'strength', 'advantage', 'edge'],
    zh: '一句话：别的候选人讲想法，我交付跑着的产品。53 笔样本 62.3% 胜率是挤掉水分的真实数字，2000+ 凭证 <2% 差错率是严谨底色，四个自研项目证明我能把需求变成可测量的假设再用数据证伪。',
    en: "In one line: other candidates pitch ideas; I ship running products. 62.3% win rate on 53 honest samples, <2% error on 2,000+ vouchers, and four solo projects proving I turn requirements into measurable hypotheses and falsify them with data." },
];

export function localAnswer(q, lang = 'zh') {
  const s = q.toLowerCase();
  let best = null, bestScore = 0;
  for (const item of KB) {
    const score = item.k.reduce((n, kw) => n + (s.includes(kw) ? kw.length : 0), 0);
    if (score > bestScore) { bestScore = score; best = item; }
  }
  if (best) return best[lang] || best.zh;
  return lang === 'en'
    ? "That's beyond my offline knowledge base. Add a DeepSeek API key via ⚙ Settings to unlock the full LLM-powered me — or hit \"Reveal contact info\" on the page to email the real Tang Zeli!"
    : '这个问题超出我离线知识库的范围啦。点右上角「⚙ 设置」填入 DeepSeek API Key，解锁完整版的我——什么都能聊。或者点页面「查看联系方式」直接邮件问我本人！';
}

// ---------- LLM 流式调用 ----------
export async function* streamChat(messages, cfg, signal, lang = 'zh') {
  const preset = PRESETS[cfg.provider] || PRESETS.deepseek;
  const base = (cfg.base || preset.base).replace(/\/+$/, '');
  const model = cfg.model || preset.model;
  if (!cfg.key) throw new Error('NO_KEY');

  const resp = await fetch(base + '/chat/completions', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + cfg.key,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: buildSystemPrompt(lang) }, ...messages],
      stream: true,
      temperature: 0.7,
      max_tokens: 700,
    }),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        const j = JSON.parse(payload);
        const delta = j.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch { /* ignore partial */ }
    }
  }
}
