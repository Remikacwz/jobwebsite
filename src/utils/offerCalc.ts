import type { CompareOfferItem, ComparePreset } from '../api/client';

export const CITY_LIVING_PRESETS: Record<string, number> = {
  上海: 6800,
  北京: 6800,
  深圳: 6200,
  杭州: 5200,
  广州: 5000,
  苏州: 4600,
  南京: 4600,
  宁波: 4500,
  无锡: 4300,
  天津: 4200,
  东莞: 4200,
  成都: 4000,
  武汉: 4000,
  青岛: 4000,
  西安: 3800,
  合肥: 3800,
  重庆: 3800,
  济南: 3800,
  长沙: 3600,
  宁德: 3200,
};

// 2025/2026 各主要城市社保与公积金缴费基数上限参考（元/月）
export const CITY_SOCIAL_CAP_PRESETS: Record<string, number> = {
  上海: 36921,
  北京: 35283,
  深圳: 34860,
  广州: 27501,
  东莞: 26421,
  杭州: 24930,
  宁波: 24930,
  天津: 24753,
  苏州: 24042,
  南京: 24042,
  无锡: 24042,
  成都: 22938,
  西安: 22500,
  武汉: 22434,
  青岛: 22078,
  济南: 22078,
  重庆: 21793,
  合肥: 21426,
  宁德: 21000,
  长沙: 20133,
};

// 住房租金专项附加扣除：直辖市/省会/计划单列市 1500元/月，百万人口以上城市 1100元/月，其余 800元/月
const RENT_DEDUCTION_1500_CITIES = [
  '北京', '上海', '深圳', '广州', '杭州', '南京', '宁波', '天津', '成都', '武汉',
  '青岛', '西安', '合肥', '重庆', '济南', '长沙', '厦门', '大连', '郑州', '福州',
  '沈阳', '哈尔滨', '长春', '昆明', '南昌', '贵阳', '南宁', '太原', '石家庄', '海口',
  '呼和浩特', '乌鲁木齐', '兰州', '银川', '西宁', '拉萨',
];

const RENT_DEDUCTION_800_CITIES = ['宁德'];

export const WORK_HOURS_PRESETS = [
  { label: '965 双休', hours: 42 },
  { label: '常规微加', hours: 46 },
  { label: '995 较卷', hours: 52 },
  { label: '大小周', hours: 58 },
  { label: '996 高强', hours: 66 },
];

export const PRESET_META: Record<
  ComparePreset,
  { label: string; desc: string }
> = {
  balanced: { label: '均衡综合', desc: '兼顾 3 年真实收益、年净结余、时薪 WLB 与平台成长' },
  money: { label: '攒钱优先', desc: '最看重 3 年实际到手总收益与扣除房租后的年净存款' },
  wlb: { label: '性价比 / WLB', desc: '最看重真实税后时薪、工作强度与单位稳定性' },
  growth: { label: '平台成长优先', desc: '最看重平台背书、技术/业务成长空间与长期薪资潜力' },
};

export interface OfferMetrics {
  fixedCashWan: number;
  bonusCashWan: number;
  cashAnnualWan: number; // 统一口径：首年税前现金年薪（不含签字费/股票）
  stockNominalAnnualWan: number;
  stockDiscountedAnnualWan: number;
  headlinePackageWan: number; // HR 口径首年总包
  waterRatioPct: number; // 一次性+股票在 HR 总包中占比 %
  socialCapMonthly: number; // 当地社保/公积金月缴费基数上限（元/月）
  personalSocialWan: number;
  personalHousingWan: number;
  totalHousingWan: number; // 双边免税公积金
  rentDeductionWan: number; // 住房租金专项附加扣除（万/年）
  mergedTaxWan: number; // 合并计税估算个税（万/年）
  separateTaxWan: number; // 年终奖单独计税估算个税（万/年）
  bonusTaxSavedWan: number; // 单独计税相比合并计税可节税额（正值=单独计税更省，负值=并入计税更省）
  usedSeparateBonusTax: boolean;
  usedRentDeduction: boolean;
  annualTaxWan: number;
  netCashWan: number; // 税后实际到手现金
  welfareAnnualWan: number;
  realAnnualValueWan: number; // 税后到手 + 双边公积金 + 福利折现
  livingAnnualWan: number;
  annualSavingsWan: number; // 扣除城市租房生活开支后的预计年净结余
  threeYearRealWan: number; // 3 年累计真实经济价值（消除首年签字费幻觉）
  hourlyWageYuan: number; // 真实税后时薪（元/小时）
}

export function suggestCityLiving(city: string): number {
  const clean = String(city || '').trim().replace(/[市省]$/, '');
  for (const [k, v] of Object.entries(CITY_LIVING_PRESETS)) {
    if (clean.includes(k)) return v;
  }
  return 4400;
}

export function suggestCitySocialCap(city: string): number {
  const clean = String(city || '').trim().replace(/[市省]$/, '');
  for (const [k, v] of Object.entries(CITY_SOCIAL_CAP_PRESETS)) {
    if (clean.includes(k)) return v;
  }
  return 24000;
}

export function suggestCityRentDeductionMonthly(city: string): number {
  const clean = String(city || '').trim().replace(/[市省]$/, '');
  if (RENT_DEDUCTION_1500_CITIES.some((k) => clean.includes(k))) return 1500;
  if (RENT_DEDUCTION_800_CITIES.some((k) => clean.includes(k))) return 800;
  return 1100;
}

export function suggestCityRentDeductionWan(city: string): number {
  return (suggestCityRentDeductionMonthly(city) * 12) / 10000;
}

/**
 * China comprehensive individual income tax (annual, unit: 万元)
 */
function calcChinaIncomeTaxWan(taxableWan: number): number {
  if (taxableWan <= 0) return 0;
  if (taxableWan <= 3.6) return taxableWan * 0.03;
  if (taxableWan <= 14.4) return taxableWan * 0.1 - 0.252;
  if (taxableWan <= 30) return taxableWan * 0.2 - 1.692;
  if (taxableWan <= 42) return taxableWan * 0.25 - 3.192;
  if (taxableWan <= 66) return taxableWan * 0.3 - 5.292;
  if (taxableWan <= 96) return taxableWan * 0.35 - 8.592;
  return taxableWan * 0.45 - 18.192;
}

/**
 * China separate year-end bonus tax table (全年一次性奖金单独计税, unit: 万元)
 * 按「年终奖 / 12」对照月度综合所得税率表确定税率与速算扣除数
 */
export function calcSeparateBonusTaxWan(bonusWan: number): number {
  if (bonusWan <= 0) return 0;
  const bonusYuan = bonusWan * 10000;
  const monthlyAvg = bonusYuan / 12;
  let rate = 0.03;
  let quick = 0;
  if (monthlyAvg <= 3000) {
    rate = 0.03;
    quick = 0;
  } else if (monthlyAvg <= 12000) {
    rate = 0.1;
    quick = 210;
  } else if (monthlyAvg <= 25000) {
    rate = 0.2;
    quick = 1410;
  } else if (monthlyAvg <= 35000) {
    rate = 0.25;
    quick = 2660;
  } else if (monthlyAvg <= 55000) {
    rate = 0.3;
    quick = 4410;
  } else if (monthlyAvg <= 80000) {
    rate = 0.35;
    quick = 7160;
  } else {
    rate = 0.45;
    quick = 15160;
  }
  return Math.max(0, (bonusYuan * rate - quick) / 10000);
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r0 = (n: number) => Math.round(n);

export function computeOfferMetrics(item: CompareOfferItem): OfferMetrics {
  const monthlyK = Math.max(0, Number(item.monthly_k) || 0);
  const months = Math.max(0, Number(item.months) || 12);
  const extraBonus = Math.max(0, Number(item.extra_bonus_wan) || 0);
  const allowanceY = Math.max(0, Number(item.monthly_allowance_yuan) || 0);
  const housingRate = Math.min(12, Math.max(0, Number(item.housing_rate_pct) || 0));
  const housingBaseRatio = Math.min(1, Math.max(0.2, Number(item.housing_base_ratio) || 1));
  const welfareY = Math.max(0, Number(item.welfare_monthly_yuan) || 0);
  const signOn = Math.max(0, Number(item.sign_on_wan) || 0);
  const stockTotal = Math.max(0, Number(item.stock_total_wan) || 0);
  const stockYears = Math.max(1, Number(item.stock_years) || 4);
  const stockDiscount = Math.min(100, Math.max(0, Number(item.stock_discount_pct) || 70));
  const weeklyHours = Math.max(20, Number(item.weekly_hours) || 45);
  const livingY = Math.max(0, Number(item.monthly_living_yuan) || 0);
  const usedSeparateBonusTax = item.separate_bonus_tax ?? true;
  const usedRentDeduction = item.housing_rent_deduction ?? true;

  const fixedBaseWan = (monthlyK * Math.min(months, 12)) / 10;
  const allowanceAnnualWan = (allowanceY * 12) / 10000;
  const fixedCashWan = fixedBaseWan + allowanceAnnualWan;
  const bonusMonthsWan = (monthlyK * Math.max(0, months - 12)) / 10;
  const bonusCashWan = bonusMonthsWan + extraBonus;
  const cashAnnualWan = fixedCashWan + bonusCashWan;

  const stockNominalAnnualWan = stockTotal > 0 ? stockTotal / stockYears : 0;
  const stockDiscountedAnnualWan = stockNominalAnnualWan * (stockDiscount / 100);
  const headlinePackageWan = cashAnnualWan + signOn + stockNominalAnnualWan;
  const waterRatioPct =
    headlinePackageWan > 0
      ? ((signOn + stockNominalAnnualWan) / headlinePackageWan) * 100
      : 0;

  // City-specific social security & housing fund ceiling
  const socialCapMonthly = suggestCitySocialCap(item.city);
  const monthlyYuan = monthlyK * 1000;
  const cappedSocialMonthly = Math.min(monthlyYuan, socialCapMonthly);
  const cappedHousingMonthly = Math.min(monthlyYuan * housingBaseRatio, socialCapMonthly);

  const personalSocialWan = (cappedSocialMonthly * 12 * 0.105) / 10000;
  const personalHousingWan = (cappedHousingMonthly * 12 * (housingRate / 100)) / 10000;
  const totalHousingWan = personalHousingWan * 2;
  const rentDeductionWan = usedRentDeduction ? suggestCityRentDeductionWan(item.city) : 0;

  const baseDeductionsWan = 6 + personalSocialWan + personalHousingWan + rentDeductionWan;
  const mergedTaxableWan = Math.max(0, cashAnnualWan - baseDeductionsWan);
  const mergedTaxWan = calcChinaIncomeTaxWan(mergedTaxableWan);

  const fixedTaxableWan = Math.max(0, fixedCashWan - baseDeductionsWan);
  const separateTaxWan =
    calcChinaIncomeTaxWan(fixedTaxableWan) + calcSeparateBonusTaxWan(bonusCashWan);

  const annualTaxWan = usedSeparateBonusTax ? separateTaxWan : mergedTaxWan;
  const bonusTaxSavedWan = mergedTaxWan - separateTaxWan;
  const netCashWan = Math.max(0, cashAnnualWan - personalSocialWan - personalHousingWan - annualTaxWan);

  const welfareAnnualWan = (welfareY * 12) / 10000;
  const realAnnualValueWan = netCashWan + totalHousingWan + welfareAnnualWan;
  const livingAnnualWan = (livingY * 12) / 10000;
  const annualSavingsWan = realAnnualValueWan - livingAnnualWan;

  // 3-year real economic value: 3 years recurring value + after-tax sign-on (est. 80%) + 3yr discounted stock (est. 80% after tax)
  const threeYearRealWan =
    realAnnualValueWan * 3 +
    signOn * 0.8 +
    stockDiscountedAnnualWan * Math.min(3, stockYears) * 0.8;

  const hourlyWageYuan = (realAnnualValueWan * 10000) / (weeklyHours * 50);

  return {
    fixedCashWan: r1(fixedCashWan),
    bonusCashWan: r1(bonusCashWan),
    cashAnnualWan: r1(cashAnnualWan),
    stockNominalAnnualWan: r1(stockNominalAnnualWan),
    stockDiscountedAnnualWan: r1(stockDiscountedAnnualWan),
    headlinePackageWan: r1(headlinePackageWan),
    waterRatioPct: r0(waterRatioPct),
    socialCapMonthly,
    personalSocialWan: r1(personalSocialWan),
    personalHousingWan: r1(personalHousingWan),
    totalHousingWan: r1(totalHousingWan),
    rentDeductionWan: r2(rentDeductionWan),
    mergedTaxWan: r1(mergedTaxWan),
    separateTaxWan: r1(separateTaxWan),
    bonusTaxSavedWan: r2(bonusTaxSavedWan),
    usedSeparateBonusTax,
    usedRentDeduction,
    annualTaxWan: r1(annualTaxWan),
    netCashWan: r1(netCashWan),
    welfareAnnualWan: r1(welfareAnnualWan),
    realAnnualValueWan: r1(realAnnualValueWan),
    livingAnnualWan: r1(livingAnnualWan),
    annualSavingsWan: r1(annualSavingsWan),
    threeYearRealWan: r1(threeYearRealWan),
    hourlyWageYuan: r0(hourlyWageYuan),
  };
}

export const RADAR_AXIS_LABELS = [
  '3年总价值',
  '年净存款',
  '税后时薪',
  'WLB 舒适',
  '成长与稳定',
] as const;

export function computeOfferRadarSeries(
  offers: CompareOfferItem[],
  metricsList: OfferMetrics[]
): number[][] {
  if (!offers.length) return [];
  const max3y = Math.max(40, ...metricsList.map((m) => m.threeYearRealWan));
  const maxHourly = Math.max(80, ...metricsList.map((m) => m.hourlyWageYuan));
  const minSav = Math.min(0, ...metricsList.map((m) => m.annualSavingsWan));
  const maxSavSpan = Math.max(12, ...metricsList.map((m) => m.annualSavingsWan - minSav));

  return offers.map((o, i) => {
    const m = metricsList[i];
    const clamp = (v: number) => Math.max(8, Math.min(100, Math.round(v)));
    return [
      clamp((m.threeYearRealWan / max3y) * 100),
      clamp(((m.annualSavingsWan - minSav) / maxSavSpan) * 100),
      clamp((m.hourlyWageYuan / maxHourly) * 100),
      clamp(((o.score_wlb || 3) / 5) * 100),
      clamp((((o.score_growth || 3) * 0.65 + (o.score_stability || 3) * 0.35) / 5) * 100),
    ];
  });
}

export function computeCompositeScores(
  offers: CompareOfferItem[],
  metricsList: OfferMetrics[],
  preset: ComparePreset
): number[] {
  if (!offers.length) return [];

  const maxOf = (arr: number[], floor = 1) => Math.max(floor, ...arr);
  const max3y = maxOf(metricsList.map((m) => m.threeYearRealWan), 30);
  const maxCash = maxOf(metricsList.map((m) => m.cashAnnualWan), 15);
  const maxHourly = maxOf(metricsList.map((m) => m.hourlyWageYuan), 60);
  const minSav = Math.min(0, ...metricsList.map((m) => m.annualSavingsWan));
  const maxSav = maxOf(metricsList.map((m) => m.annualSavingsWan - minSav), 10);

  const weights: Record<
    ComparePreset,
    { y3: number; sav: number; cash: number; hourly: number; wlb: number; growth: number; stab: number; city: number }
  > = {
    balanced: { y3: 0.25, sav: 0.2, cash: 0.1, hourly: 0.15, wlb: 0.1, growth: 0.1, stab: 0.05, city: 0.05 },
    money: { y3: 0.38, sav: 0.32, cash: 0.15, hourly: 0.05, wlb: 0.03, growth: 0.04, stab: 0.02, city: 0.01 },
    wlb: { y3: 0.1, sav: 0.15, cash: 0.05, hourly: 0.3, wlb: 0.22, growth: 0.05, stab: 0.08, city: 0.05 },
    growth: { y3: 0.22, sav: 0.1, cash: 0.08, hourly: 0.05, wlb: 0.05, growth: 0.35, stab: 0.05, city: 0.1 },
  };
  const w = weights[preset];

  return offers.map((o, i) => {
    const m = metricsList[i];
    const sY3 = (m.threeYearRealWan / max3y) * 100;
    const sCash = (m.cashAnnualWan / maxCash) * 100;
    const sSav = ((m.annualSavingsWan - minSav) / maxSav) * 100;
    const sHourly = (m.hourlyWageYuan / maxHourly) * 100;
    const sWlb = ((o.score_wlb || 3) / 5) * 100;
    const sGrowth = ((o.score_growth || 3) / 5) * 100;
    const sStab = ((o.score_stability || 3) / 5) * 100;
    const sCity = ((o.score_city || 3) / 5) * 100;

    const total =
      sY3 * w.y3 +
      sSav * w.sav +
      sCash * w.cash +
      sHourly * w.hourly +
      sWlb * w.wlb +
      sGrowth * w.growth +
      sStab * w.stab +
      sCity * w.city;
    return Math.round(total);
  });
}

export function createEmptyOffer(idx: number): CompareOfferItem {
  return {
    id: `ofr_${Date.now()}_${idx}`,
    company_name: '',
    role: '',
    city: '上海',
    degree: '硕士',
    ownership: '民企',
    monthly_k: 20,
    months: 15,
    extra_bonus_wan: 0,
    monthly_allowance_yuan: 0,
    housing_rate_pct: 12,
    housing_base_ratio: 1,
    welfare_monthly_yuan: 0,
    sign_on_wan: 0,
    stock_total_wan: 0,
    stock_years: 4,
    stock_discount_pct: 70,
    weekly_hours: 48,
    monthly_living_yuan: 6800,
    separate_bonus_tax: true,
    housing_rent_deduction: true,
    score_wlb: 3,
    score_growth: 4,
    score_stability: 3,
    score_city: 4,
    note: '',
  };
}

export const DEMO_OFFERS: CompareOfferItem[] = [
  {
    id: 'demo_huawei',
    company_name: '华为',
    role: '嵌入式 / 软件开发 (14级)',
    city: '深圳',
    degree: '硕士',
    ownership: '民企',
    monthly_k: 25,
    months: 15,
    extra_bonus_wan: 0,
    monthly_allowance_yuan: 0,
    housing_rate_pct: 5,
    housing_base_ratio: 1,
    welfare_monthly_yuan: 500,
    sign_on_wan: 0,
    stock_total_wan: 0,
    stock_years: 4,
    stock_discount_pct: 70,
    weekly_hours: 54,
    monthly_living_yuan: 6200,
    separate_bonus_tax: true,
    housing_rent_deduction: true,
    score_wlb: 2,
    score_growth: 5,
    score_stability: 4,
    score_city: 4,
    note: '平台背书强、涨薪快，公积金5%，加班偏多',
  },
  {
    id: 'demo_bytedance',
    company_name: '字节跳动',
    role: '后端 / 算法研发',
    city: '上海',
    degree: '硕士',
    ownership: '民企',
    monthly_k: 28,
    months: 15,
    extra_bonus_wan: 0,
    monthly_allowance_yuan: 1500,
    housing_rate_pct: 12,
    housing_base_ratio: 1,
    welfare_monthly_yuan: 1800,
    sign_on_wan: 3,
    stock_total_wan: 12,
    stock_years: 4,
    stock_discount_pct: 70,
    weekly_hours: 56,
    monthly_living_yuan: 6800,
    separate_bonus_tax: true,
    housing_rent_deduction: true,
    score_wlb: 2,
    score_growth: 5,
    score_stability: 3,
    score_city: 4,
    note: '包三餐+房补1500+12%全额公积金，含签字费与期权',
  },
  {
    id: 'demo_sgcc',
    company_name: '国家电网',
    role: '省公司直属单位技术岗',
    city: '武汉',
    degree: '硕士',
    ownership: '央企',
    monthly_k: 13,
    months: 14,
    extra_bonus_wan: 2,
    monthly_allowance_yuan: 1200,
    housing_rate_pct: 12,
    housing_base_ratio: 1,
    welfare_monthly_yuan: 1500,
    sign_on_wan: 0,
    stock_total_wan: 0,
    stock_years: 4,
    stock_discount_pct: 70,
    weekly_hours: 42,
    monthly_living_yuan: 3600,
    separate_bonus_tax: true,
    housing_rent_deduction: true,
    score_wlb: 5,
    score_growth: 3,
    score_stability: 5,
    score_city: 4,
    note: '双休稳定、有食堂与补充公积金/年金、城市生活成本低',
  },
];
