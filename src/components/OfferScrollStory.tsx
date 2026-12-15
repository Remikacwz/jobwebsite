import { useState } from 'react';
import { ArrowRight, Layers, RotateCcw, Sparkles } from 'lucide-react';
import { MagneticButton } from './MotionPrimitives';

type CaseId = 'internet' | 'hardtech' | 'soe';

interface StoryCase {
  id: CaseId;
  label: string;
  companyTag: string;
  headlineWan: string;
  cashWan: string;
  realAnnualWan: string;
  netSavingsWan: string;
  hourlyYuan: string;
  benchBadge: string;
  layer1Delta: string;
  layer1Desc: string;
  layer2Delta: string;
  layer2Desc: string;
  layer3Delta: string;
  layer3Desc: string;
}

const CASES: StoryCase[] = [
  {
    id: 'internet',
    label: '互联网 · 48w',
    companyTag: '北京 · 算法研发（16薪 + 签字 + 期权）',
    headlineWan: '48.0 万',
    cashWan: '41.2 万',
    realAnnualWan: '38.4 万',
    netSavingsWan: '28.6 万',
    hourlyYuan: '168 元/h',
    benchBadge: '高于往届 P75 · SP+',
    layer1Delta: '- 6.8 万',
    layer1Desc: '一次性签字费 + 4年归属股票名义折损',
    layer2Delta: '- 8.6 万 / +5.8 万',
    layer2Desc: '扣除个人社保与累进个税，计入双边免税公积金',
    layer3Delta: '- 9.8 万',
    layer3Desc: '扣除北京通勤与租房年度刚性生活开支',
  },
  {
    id: 'hardtech',
    label: '硬科技 · 41w',
    companyTag: '上海 · 芯片/硬件系统（15薪 + 绩效）',
    headlineWan: '41.0 万',
    cashWan: '36.8 万',
    realAnnualWan: '35.0 万',
    netSavingsWan: '25.9 万',
    hourlyYuan: '154 元/h',
    benchBadge: '符合往届 P70 常规区间',
    layer1Delta: '- 4.2 万',
    layer1Desc: '一次性安家补贴与浮动年终超额部分',
    layer2Delta: '- 7.0 万 / +5.2 万',
    layer2Desc: '核算五险一金个人扣缴 + 12% 顶格双边公积金',
    layer3Delta: '- 9.1 万',
    layer3Desc: '扣除上海张江/市区年度租房与基础消费',
  },
  {
    id: 'soe',
    label: '央国企 · 26w',
    companyTag: '杭州 · 省属电网/科研院所（含餐补宿舍）',
    headlineWan: '26.0 万',
    cashWan: '23.5 万',
    realAnnualWan: '25.4 万',
    netSavingsWan: '21.8 万',
    hourlyYuan: '148 元/h',
    benchBadge: '高 WLB · 极高留存率',
    layer1Delta: '- 2.5 万',
    layer1Desc: '首年一次性安家费与过渡津贴',
    layer2Delta: '- 2.9 万 / +4.8 万',
    layer2Desc: '低税阶 + 顶格双边公积金与食宿福利折现',
    layer3Delta: '- 3.6 万',
    layer3Desc: '单位食堂与人才公寓大幅压低生活刚性支出',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'HR 口径里的「名义总包」',
    copy: '签字费、4 年股票与上限年终混在一起，不同公司之间很难直接横向比较。',
  },
  {
    num: '02',
    title: '剥离一次性签字费与期权水分',
    copy: '对齐到统一「首年税前现金年薪」口径，与往届实证 Offer 库直接对照。',
  },
  {
    num: '03',
    title: '扣除个税社保，计入双边公积金',
    copy: '高薪边际税阶叠加 12% 顶格免税公积金，常悄悄拉平 5–8 万名义差距。',
  },
  {
    num: '04',
    title: '减去城市房租，露出真正年净存',
    copy: '结合实际周工时折算税后时薪——这才是签三方前最值得盯紧的数字。',
  },
];

/**
 * Dual-Device Interactive Offer Peel-Away Deck:
 * Works identically smoothly with mouse click on PC AND finger tap on Mobile/Tablet
 * — zero sluggish 250vh scroll lock, 100% tactile physical card peeling!
 */
export function OfferScrollStory({ onOpenCompare }: { onOpenCompare: () => void }) {
  const [caseId, setCaseId] = useState<CaseId>('internet');
  const [step, setStep] = useState(0);

  const cur = CASES.find((c) => c.id === caseId) || CASES[0];

  function handleNextPeel() {
    setStep((s) => (s >= 3 ? 0 : s + 1));
  }

  const stageFigure =
    step === 0
      ? { label: 'HR 口径名义总包', val: cur.headlineWan, accent: false }
      : step === 1
      ? { label: '统一首年税前现金', val: cur.cashWan, accent: false }
      : step === 2
      ? { label: '税后现金 + 双边公积金', val: cur.realAnnualWan, accent: false }
      : { label: '扣房租 · 预计年净存款', val: cur.netSavingsWan, accent: true };

  return (
    <section className="act-chapter" data-reveal aria-label="Offer 水分逐层剥离交互演示">
      <div className="offer-story-grid">
        {/* Left: Editorial Controls & Interactive 4-Step Rail */}
        <div className="offer-story-copy">
          <div className="chapter-eyebrow">02 · INTERACTIVE OFFER PEEL LEDGER</div>

          <div className="story-case-pills" role="tablist" aria-label="切换测算案例">
            {CASES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`waterfall-preset-btn ${caseId === c.id ? 'active' : ''}`}
                onClick={() => setCaseId(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <h2 className="chapter-title" style={{ marginTop: 14 }}>
            逐层剥离总包水分，
            <br />
            看见 Offer 真正的含金量。
          </h2>

          <div className="story-rail">
            <div className="story-rail-line">
              <div
                className="story-rail-fill"
                style={{ transform: `scaleY(${(step + 1) / 4})` }}
              />
            </div>
            <div className="story-rail-steps">
              {STEPS.map((st, idx) => {
                const isCur = step === idx;
                const isPast = step > idx;
                return (
                  <button
                    key={st.num}
                    type="button"
                    className={`story-step-btn ${isCur ? 'is-active' : ''} ${
                      isPast ? 'is-past' : ''
                    }`}
                    onClick={() => setStep(idx)}
                  >
                    <span className="story-step-num">{st.num}</span>
                    <div>
                      <strong>{st.title}</strong>
                      {isCur && <p className="live-swap-fade">{st.copy}</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 22 }}>
            <MagneticButton
              type="button"
              className="btn-hero-dark"
              style={{ height: 42, padding: '0 20px', fontSize: 13.5 }}
              onClick={onOpenCompare}
            >
              启动 Offer 横向对比器 <ArrowRight size={14} />
            </MagneticButton>
            <button
              type="button"
              className="btn"
              style={{ height: 42, borderRadius: 999, padding: '0 16px' }}
              onClick={handleNextPeel}
            >
              {step < 3 ? (
                <>
                  <Layers size={14} color="var(--accent)" /> 剥离下一层 ({step + 1}/3)
                </>
              ) : (
                <>
                  <RotateCcw size={13} /> 复位重看
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Click / Tap-to-Peel 4-Layer Optical Stack (Works on PC, Tablet, AND Mobile!) */}
        <div className="offer-peel-stage">
          <div className="peel-readout-bar">
            <div style={{ minWidth: 0 }}>
              <span className="peel-readout-sub">{cur.companyTag}</span>
              <div className="peel-readout-label">{stageFigure.label}</div>
            </div>
            <strong
              key={`${caseId}_${step}`}
              className={`num live-swap-fade ${stageFigure.accent ? 'is-gold' : ''}`}
              style={{ fontSize: 26, flexShrink: 0 }}
            >
              {stageFigure.val}
            </strong>
          </div>

          <div
            className="peel-stack-viewport peel-clickable"
            role="button"
            tabIndex={0}
            aria-label="点击卡片剥离下一层 Offer 水分"
            onClick={handleNextPeel}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleNextPeel();
              }
            }}
          >
            {/* CORE PLATE: Deep Velvet Plum × Matte Gold Net Ledger */}
            <div className={`peel-core-card ${step === 3 ? 'is-revealed-core' : ''}`}>
              <div className="peel-core-top">
                <span className="cockpit-label" style={{ color: 'var(--gold-bright)' }}>
                  <Sparkles size={12} /> REAL NET LEDGER · 最终真实账本
                </span>
                <span
                  className="badge badge-pay"
                  style={{
                    background: 'rgba(223,188,120,0.16)',
                    color: 'var(--gold-bright)',
                    borderColor: 'rgba(223,188,120,0.38)',
                  }}
                >
                  {cur.benchBadge}
                </span>
              </div>

              <div className="peel-core-main">
                <div>
                  <span>扣除房租后 · 预计年净存款</span>
                  <strong className="num">{cur.netSavingsWan}</strong>
                </div>
                <div className="peel-core-divider" />
                <div>
                  <span>折算周工时 · 真实税后时薪</span>
                  <strong className="num" style={{ color: '#faf8fc' }}>
                    {cur.hourlyYuan}
                  </strong>
                </div>
              </div>

              <div className="peel-core-foot">
                <span>名义总包 {cur.headlineWan}</span>
                <span>→</span>
                <span>税前现金 {cur.cashWan}</span>
                <span>→</span>
                <span style={{ color: 'var(--gold-bright)', fontWeight: 700 }}>
                  年净存 {cur.netSavingsWan}
                </span>
              </div>
            </div>

            {/* LAYER 3: City Rent */}
            <div className={`peel-glass-layer peel-layer-3 ${step >= 3 ? 'is-peeled-right' : ''}`}>
              <div className="peel-layer-tag">LAYER 03 · 城市生活成本</div>
              <div className="peel-layer-row">
                <strong>城市租房与通勤刚性支出</strong>
                <span className="num peel-delta">{cur.layer3Delta}</span>
              </div>
              <p>{cur.layer3Desc}</p>
              <div className="peel-scroll-hint">轻点卡片，露出最终年净存款 →</div>
            </div>

            {/* LAYER 2: Tax & Housing Fund */}
            <div className={`peel-glass-layer peel-layer-2 ${step >= 2 ? 'is-peeled-left' : ''}`}>
              <div className="peel-layer-tag">LAYER 02 · 个税、社保与双边公积金</div>
              <div className="peel-layer-row">
                <strong>综合所得累进个税 + 公积金对冲</strong>
                <span className="num peel-delta">{cur.layer2Delta}</span>
              </div>
              <p>{cur.layer2Desc}</p>
              <div className="peel-scroll-hint">轻点卡片，继续剥离城市房租 →</div>
            </div>

            {/* LAYER 1: Sign-on & Stock Water */}
            <div className={`peel-glass-layer peel-layer-1 ${step >= 1 ? 'is-peeled-right' : ''}`}>
              <div className="peel-layer-tag">LAYER 01 · 一次性水分剥离</div>
              <div className="peel-layer-row">
                <strong>签字费 &amp; 4 年期权名义水分</strong>
                <span className="num peel-delta">{cur.layer1Delta}</span>
              </div>
              <p>{cur.layer1Desc}</p>
              <div className="peel-scroll-hint">轻点卡片，逐层剥离查看真实到手 →</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
