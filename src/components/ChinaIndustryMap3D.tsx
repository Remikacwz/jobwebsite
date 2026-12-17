import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Globe2,
  Layers,
  Maximize2,
  RotateCcw,
  Sparkles,
  ZoomIn,
} from 'lucide-react';
import { api, type RegionIndustryChainResponse } from '../api/client';
import {
  CHINA_HOTSPOT_COORDS,
  CHINA_MAP_VIEWBOX,
  CHINA_PROVINCES,
  type ChinaClusterId,
} from '../data/chinaMapPaths';
import {
  CHINA_PROVINCE_META,
  type ChinaProvinceMeta,
  type ProvinceSubCityPin,
} from '../data/chinaProvincesMeta';
import { CompanyLogo } from './CompanyMonogram';

interface ClusterSpec {
  id: ChinaClusterId;
  shortName: string;
  title: string;
  regionQuery: string;
  citiesTag: string;
  camera: { cx: number; cy: number; zoom: number };
  subCities: ProvinceSubCityPin[];
  industries: Array<{ id: string; label: string }>;
}

const INDUSTRY_LABELS: Record<string, string> = {
  all: '全省重点',
  ai_llm: 'AI 大模型',
  internet_software: '互联网软件',
  semiconductor: '芯片半导体',
  auto_ev: '新能源汽车',
  robotics_auto: '机器人自动化',
  energy_power: '能源电力',
  defense_aero: '国防军工',
  equipment_mfg: '装备制造',
  chemical_materials: '化工材料',
  finance_bank: '银行金融',
  pharma_medical: '医药医疗',
  telecom_carrier: '通信运营',
  consumer_ecom: '消费电商',
};

const MACRO_GROUP_ORDER = ['华东', '华北', '华南', '华中', '西南', '西北', '东北', '港澳台'] as const;

const CLUSTERS: ClusterSpec[] = [
  {
    id: 'yangtze',
    shortName: '长三角',
    title: '长三角 · 芯片与智能制造集群',
    regionQuery: '长三角',
    citiesTag: '上海 · 苏州 · 杭州 · 南京 · 合肥',
    camera: { cx: 458, cy: 282, zoom: 2.45 },
    subCities: [
      { name: '上海', x: 479.8, y: 276.7, dx: 22, dy: -8 },
      { name: '苏州', x: 471.2, y: 277.3, dx: 2, dy: -26 },
      { name: '杭州', x: 469.0, y: 289.7, dx: 20, dy: 20 },
      { name: '南京', x: 453.1, y: 271.2, dx: -16, dy: -22 },
      { name: '合肥', x: 438.7, y: 276.0, dx: -28, dy: 14 },
    ],
    industries: [
      { id: 'semiconductor', label: '芯片半导体' },
      { id: 'robotics_auto', label: '机器人自动化' },
      { id: 'ai_llm', label: 'AI 大模型' },
      { id: 'auto_ev', label: '新能源汽车' },
    ],
  },
  {
    id: 'jingjinji',
    shortName: '京津冀',
    title: '京津冀 · AI 大模型与总部枢纽',
    regionQuery: '北京',
    citiesTag: '北京 · 天津',
    camera: { cx: 416, cy: 192, zoom: 2.35 },
    subCities: [
      { name: '北京', x: 419.6, y: 184.0, dx: -24, dy: -20 },
      { name: '天津', x: 427.6, y: 192.5, dx: 24, dy: 16 },
    ],
    industries: [
      { id: 'ai_llm', label: 'AI 与大模型' },
      { id: 'internet_software', label: '互联网软件' },
      { id: 'energy_power', label: '能源电力电网' },
      { id: 'defense_aero', label: '国防军工' },
    ],
  },
  {
    id: 'pearl',
    shortName: '珠三角',
    title: '粤港澳大湾区 · 硬件与互联高地',
    regionQuery: '深圳',
    citiesTag: '深圳 · 广州 · 东莞',
    camera: { cx: 412, cy: 374, zoom: 2.6 },
    subCities: [
      { name: '深圳', x: 418.8, y: 385.2, dx: 24, dy: 16 },
      { name: '广州', x: 409.8, y: 379.3, dx: -28, dy: -16 },
      { name: '东莞', x: 415.1, y: 380.1, dx: 22, dy: -20 },
    ],
    industries: [
      { id: 'internet_software', label: '互联网软件' },
      { id: 'auto_ev', label: '新能源汽车' },
      { id: 'semiconductor', label: '芯片半导体' },
      { id: 'finance_bank', label: '银行金融' },
    ],
  },
  {
    id: 'central',
    shortName: '华中',
    title: '华中 · 光电芯片与新能源车谷',
    regionQuery: '武汉',
    citiesTag: '武汉 · 长沙',
    camera: { cx: 404, cy: 306, zoom: 2.3 },
    subCities: [
      { name: '武汉', x: 412.3, y: 293.3, dx: 22, dy: -16 },
      { name: '长沙', x: 401.5, y: 321.6, dx: -24, dy: 18 },
    ],
    industries: [
      { id: 'auto_ev', label: '新能源汽车' },
      { id: 'semiconductor', label: '芯片半导体' },
      { id: 'telecom_carrier', label: '通信与光电子' },
    ],
  },
  {
    id: 'chengyu',
    shortName: '川渝',
    title: '川渝 · 航空航天与西南研发中心',
    regionQuery: '成都',
    citiesTag: '成都 · 重庆',
    camera: { cx: 316, cy: 302, zoom: 2.2 },
    subCities: [
      { name: '成都', x: 313.4, y: 297.1, dx: -26, dy: -16 },
      { name: '重庆', x: 337.7, y: 309.7, dx: 24, dy: 16 },
    ],
    industries: [
      { id: 'defense_aero', label: '国防军工航天' },
      { id: 'internet_software', label: '软件与研发' },
      { id: 'semiconductor', label: '电子芯片' },
    ],
  },
  {
    id: 'northwest',
    shortName: '西北',
    title: '西北 · 航天院所与能源电力重镇',
    regionQuery: '西安',
    citiesTag: '西安',
    camera: { cx: 358, cy: 252, zoom: 2.3 },
    subCities: [{ name: '西安', x: 358.6, y: 253.7, dx: 24, dy: -16 }],
    industries: [
      { id: 'defense_aero', label: '航天军工院所' },
      { id: 'energy_power', label: '能源电力' },
      { id: 'semiconductor', label: '半导体与通信' },
    ],
  },
];

type MapSelection =
  | { kind: 'cluster'; clusterId: ChinaClusterId }
  | { kind: 'province'; adcode: number };

function makeArcPath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const lift = Math.min(54, Math.max(18, dist * 0.24));
  return `M${a.x},${a.y} Q${mx.toFixed(1)},${(my - lift).toFixed(1)} ${b.x},${b.y}`;
}

const VIEW_CX = CHINA_MAP_VIEWBOX.width / 2; // 300
const VIEW_CY = CHINA_MAP_VIEWBOX.height / 2; // 230

export function ChinaIndustryMap3D({
  onSelectEmployer,
  onOpenRegionIndustry,
}: {
  onSelectEmployer: (name: string) => void;
  onOpenRegionIndustry: (region: string, industry: string, mode: 'table' | 'chain') => void;
}) {
  const [selection, setSelection] = useState<MapSelection>({
    kind: 'cluster',
    clusterId: 'yangtze',
  });
  const [isZoomed, setIsZoomed] = useState(false);
  const [selectedSubCity, setSelectedSubCity] = useState<string | null>(null);
  const [hoveredCluster, setHoveredCluster] = useState<ChinaClusterId | null>(null);
  const [hoveredAdcode, setHoveredAdcode] = useState<number | null>(null);
  const [provincePickerOpen, setProvincePickerOpen] = useState(false);
  const [industryId, setIndustryId] = useState<string>('semiconductor');
  const [chainData, setChainData] = useState<RegionIndustryChainResponse | null>(null);
  const [chainLoading, setChainLoading] = useState(false);
  const [tilt, setTilt] = useState({ rx: 24, ry: -2 });
  const cacheRef = useRef<Map<string, RegionIndustryChainResponse>>(new Map());

  const groupedProvinces = useMemo(() => {
    const map = new Map<string, ChinaProvinceMeta[]>();
    for (const g of MACRO_GROUP_ORDER) map.set(g, []);
    for (const meta of Object.values(CHINA_PROVINCE_META)) {
      const list = map.get(meta.group);
      if (list) list.push(meta);
    }
    return MACRO_GROUP_ORDER.map((g) => ({
      group: g,
      provinces: map.get(g) || [],
    }));
  }, []);

  const activeCluster =
    selection.kind === 'cluster'
      ? CLUSTERS.find((c) => c.id === selection.clusterId) || CLUSTERS[0]
      : null;

  const activeProvince: ChinaProvinceMeta | null =
    selection.kind === 'province' ? CHINA_PROVINCE_META[selection.adcode] || null : null;

  const activeShortName = activeProvince ? activeProvince.shortName : activeCluster!.shortName;
  const activeRegionBase = activeProvince ? activeProvince.shortName : activeCluster!.regionQuery;
  const effectiveRegionQuery = selectedSubCity || activeRegionBase;

  const activeCamera = activeProvince ? activeProvince.camera : activeCluster!.camera;
  const activeSubCities = activeProvince ? activeProvince.subCities : activeCluster!.subCities;

  const activeIndustries = useMemo(() => {
    if (activeProvince) {
      const isSpecialRegion = ['北京', '天津', '上海', '重庆', '香港', '澳门'].includes(
        activeProvince.shortName
      );
      return activeProvince.industries.map((id) => ({
        id,
        label: id === 'all' ? (isSpecialRegion ? '全城重点' : '全省重点') : INDUSTRY_LABELS[id] || id,
      }));
    }
    return activeCluster!.industries;
  }, [activeProvince, activeCluster]);

  const activeTitle = activeProvince
    ? `${activeProvince.shortName} · 省级产业链与重点名录`
    : activeCluster!.title;

  const activeCitiesTag = activeProvince
    ? activeProvince.subCities.map((c) => c.name).join(' · ')
    : activeCluster!.citiesTag;

  // Clicking one of the 6 macro hub pills / beacons zooms into that cluster
  function handleFocusCluster(nextId: ChinaClusterId) {
    const isSameAndZoomed =
      selection.kind === 'cluster' &&
      selection.clusterId === nextId &&
      isZoomed &&
      !selectedSubCity;
    if (isSameAndZoomed) {
      handleResetCamera();
      return;
    }
    setSelection({ kind: 'cluster', clusterId: nextId });
    setSelectedSubCity(null);
    setIsZoomed(true);
    setProvincePickerOpen(false);
    const target = CLUSTERS.find((c) => c.id === nextId);
    if (target) {
      setIndustryId(target.industries[0].id);
    }
  }

  // Clicking ANY of the 34 provinces on the 3D China Map (or 34-province picker) flies directly onto that province!
  function handleFocusProvince(adcode: number) {
    const meta = CHINA_PROVINCE_META[adcode];
    if (!meta) return;
    const isSameAndZoomed =
      selection.kind === 'province' &&
      selection.adcode === adcode &&
      isZoomed &&
      !selectedSubCity;
    if (isSameAndZoomed) {
      handleResetCamera();
      return;
    }
    setSelection({ kind: 'province', adcode });
    setSelectedSubCity(null);
    setIsZoomed(true);
    setProvincePickerOpen(false);
    setIndustryId(meta.industries[0] || 'all');
  }

  function handleResetCamera() {
    setIsZoomed(false);
    setSelectedSubCity(null);
  }

  function handleToggleZoom() {
    if (isZoomed) {
      handleResetCamera();
    } else {
      setIsZoomed(true);
    }
  }

  // Fetch live industry chain directory for active (region/province/subCity, industry)
  useEffect(() => {
    const key = `${effectiveRegionQuery}|${industryId}`;
    const cached = cacheRef.current.get(key);
    if (cached) {
      setChainData(cached);
      setChainLoading(false);
      return;
    }

    let alive = true;
    setChainLoading(true);
    api
      .regionIndustryChain({ region: effectiveRegionQuery, industry: industryId })
      .then((res) => {
        if (!alive) return;
        cacheRef.current.set(key, res);
        setChainData(res);
      })
      .catch(() => {
        if (alive) setChainData(null);
      })
      .finally(() => {
        if (alive) setChainLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [effectiveRegionQuery, industryId]);

  function handleMapMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const baseRx = isZoomed ? 15 : 24;
    const damp = isZoomed ? 0.52 : 1;
    setTilt({
      rx: +(baseRx - ny * 7 * damp).toFixed(2),
      ry: +(nx * 9 * damp).toFixed(2),
    });
  }

  function handleMapMouseLeave() {
    setTilt({ rx: isZoomed ? 15 : 24, ry: isZoomed ? 0 : -2 });
    setHoveredCluster(null);
    setHoveredAdcode(null);
  }

  useEffect(() => {
    setTilt({ rx: isZoomed ? 15 : 24, ry: isZoomed ? 0 : -2 });
  }, [isZoomed]);

  // Exact SVG camera transform mapping active cluster or province center -> dead center of 600x460 viewport
  const camZoom = isZoomed ? activeCamera.zoom : 1;
  const camTx = isZoomed ? +(VIEW_CX - activeCamera.cx * camZoom).toFixed(1) : 0;
  const camTy = isZoomed ? +(VIEW_CY - activeCamera.cy * camZoom).toFixed(1) : 0;
  const invPinScale = isZoomed ? +(1 / Math.pow(camZoom, 0.78)).toFixed(3) : 1;

  // Origin coordinate for glowing national supply-chain arcs
  const activeOriginCoord = activeProvince
    ? {
        x: activeProvince.subCities[0]?.x ?? activeProvince.camera.cx,
        y: activeProvince.subCities[0]?.y ?? activeProvince.camera.cy,
      }
    : CHINA_HOTSPOT_COORDS[activeCluster!.id];

  const hoveredProvinceMeta = hoveredAdcode != null ? CHINA_PROVINCE_META[hoveredAdcode] : null;
  const topCategories = (chainData?.categories || [])
    .filter((cat) => cat.companies && cat.companies.length > 0)
    .slice(0, 3);

  return (
    <div className="cmap3d-shell">
      {/* Top Studio Header */}
      <div className="cmap3d-head">
        <div>
          <span className="cmap3d-eyebrow">
            <Sparkles size={11} color="var(--gold-bright)" /> 3D CHINA · ALL 34 PROVINCES ATLAS
          </span>
          <h3>中国三维产业链全景地图</h3>
        </div>
        <div className="cmap3d-head-actions">
          <button
            type="button"
            className={`cmap3d-allprov-btn ${provincePickerOpen ? 'is-open' : ''}`}
            onClick={() => setProvincePickerOpen((v) => !v)}
            aria-expanded={provincePickerOpen}
          >
            <Globe2 size={11} />
            <span>{activeProvince ? `已选·${activeProvince.shortName}` : '全国34省'}</span>
            <ChevronDown size={11} className={provincePickerOpen ? 'is-rot' : ''} />
          </button>
          <button
            type="button"
            className="eatlas-velvet-all"
            onClick={() => onOpenRegionIndustry(effectiveRegionQuery, industryId, 'chain')}
          >
            完整地图 <ArrowUpRight size={12} />
          </button>
        </div>
      </div>

      {/* Expandable Nationwide 34-Province Quick-Fly Matrix (All 8 Macro Regions) */}
      {provincePickerOpen && (
        <div className="cmap3d-prov-drawer" role="region" aria-label="全国 34 省市快速飞跃">
          <div className="cmap3d-prov-drawer-head">
            <span>覆盖全国 34 省市 · 点击任意省市直接飞跃放大</span>
            <button
              type="button"
              className="cmap3d-prov-close"
              onClick={() => setProvincePickerOpen(false)}
            >
              收起
            </button>
          </div>
          <div className="cmap3d-prov-groups">
            {groupedProvinces.map((g) => (
              <div key={g.group} className="cmap3d-prov-row">
                <span className="cmap3d-prov-group-label">{g.group}</span>
                <div className="cmap3d-prov-chips">
                  {g.provinces.map((p) => {
                    const isPicked =
                      selection.kind === 'province' && selection.adcode === p.adcode;
                    return (
                      <button
                        key={p.adcode}
                        type="button"
                        className={`cmap3d-prov-chip ${isPicked ? 'active' : ''}`}
                        onClick={() => handleFocusProvince(p.adcode)}
                      >
                        {p.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6-Region Macro Hub Shortcuts (1-Tap Cluster Camera Fly-In) */}
      <div className="cmap3d-cluster-strip" role="tablist" aria-label="快速聚焦六大经济区都市圈">
        {CLUSTERS.map((c) => {
          const isClusterSelected = selection.kind === 'cluster' && selection.clusterId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={isClusterSelected}
              className={`cmap3d-cluster-pill ${isClusterSelected ? 'active' : ''}`}
              onClick={() => handleFocusCluster(c.id)}
              onMouseEnter={() => setHoveredCluster(c.id)}
              onMouseLeave={() => setHoveredCluster(null)}
            >
              <i className="cmap3d-pill-dot" aria-hidden="true" />
              <span>{c.shortName}</span>
            </button>
          );
        })}
      </div>

      {/* Sculptural 3D Perspective Extruded China Relief Map with Smooth Camera Zoom Rig */}
      <div
        className={`cmap3d-stage ${isZoomed ? 'is-zoomed' : ''}`}
        onMouseMove={handleMapMouseMove}
        onMouseLeave={handleMapMouseLeave}
        onClick={(e) => {
          if (isZoomed && e.target === e.currentTarget) {
            handleResetCamera();
          }
        }}
      >
        <div className="cmap3d-stage-glow" aria-hidden="true" />

        {/* Floating Camera HUD Overlay (Live Hover Whisper + Status + One-Click Reset / Zoom) */}
        <div className="cmap3d-cam-hud">
          <span className={`cmap3d-cam-status num ${isZoomed ? 'is-focused' : ''}`}>
            {hoveredProvinceMeta
              ? isZoomed
                ? `点击飞跃 · ${hoveredProvinceMeta.shortName}`
                : `${hoveredProvinceMeta.shortName} · 点击放大查看产业链`
              : isZoomed
              ? `聚焦 · ${selectedSubCity || activeShortName} ${camZoom.toFixed(1)}×`
              : '全景中国 · 点击任意省份或都市圈放大'}
          </span>

          <div className="cmap3d-cam-actions">
            {isZoomed ? (
              <button
                type="button"
                className="cmap3d-cam-btn is-reset"
                onClick={handleResetCamera}
                title="返回中国全景视角"
              >
                <RotateCcw size={11} />
                <span>返回全景</span>
              </button>
            ) : (
              <button
                type="button"
                className="cmap3d-cam-btn"
                onClick={handleToggleZoom}
                title={`聚焦放大 ${activeShortName}`}
              >
                <ZoomIn size={11} />
                <span>放大{activeShortName}</span>
              </button>
            )}
          </div>
        </div>

        <div
          className="cmap3d-plane"
          style={{
            transform: `perspective(960px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
        >
          <svg
            viewBox={`0 0 ${CHINA_MAP_VIEWBOX.width} ${CHINA_MAP_VIEWBOX.height}`}
            className="cmap3d-svg"
            role="img"
            aria-label="中国全国 34 省市三维产业链交互地图"
          >
            <defs>
              <linearGradient id="cmapTopBase" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#35184d" />
                <stop offset="55%" stopColor="#261038" />
                <stop offset="100%" stopColor="#1b0a29" />
              </linearGradient>
              <linearGradient id="cmapClusterIdle" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#522476" />
                <stop offset="100%" stopColor="#34144c" />
              </linearGradient>
              <linearGradient id="cmapClusterActive" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#b04cc2" />
                <stop offset="55%" stopColor="#83358e" />
                <stop offset="100%" stopColor="#d7a04b" />
              </linearGradient>
              <linearGradient id="cmapArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f5d487" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#c97be0" stopOpacity="0.35" />
              </linearGradient>
              <linearGradient id="cmapPillarActive" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#f5d487" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#fff3cb" stopOpacity="0.98" />
              </linearGradient>
            </defs>

            {/* Camera Transform Rig: Smooth 60fps Pan + Zoom */}
            <g
              className="cmap3d-camera-rig"
              style={{
                transform: `translate(${camTx}px, ${camTy}px) scale(${camZoom})`,
              }}
            >
              {/* Layer 1: Lightweight Dual-Step Cast Ground Shadow */}
              <g transform="translate(5, 16)" opacity={isZoomed ? 0.28 : 0.42}>
                {CHINA_PROVINCES.map((p) => (
                  <path key={`sh1_${p.adcode}`} d={p.d} fill="#06010c" />
                ))}
              </g>
              <g transform="translate(9, 22)" opacity={isZoomed ? 0.14 : 0.22}>
                {CHINA_PROVINCES.map((p) => (
                  <path key={`sh2_${p.adcode}`} d={p.d} fill="#06010c" />
                ))}
              </g>

              {/* Layer 2: Multi-Step 3D Physical Extruded Relief Thickness */}
              {[
                { dy: 11, fill: '#190826' },
                { dy: 8, fill: '#280e3d' },
                { dy: 5, fill: '#3b1657' },
                { dy: 2.5, fill: '#522176' },
              ].map((ext) => (
                <g
                  key={`ext_${ext.dy}`}
                  transform={`translate(0, ${ext.dy})`}
                  opacity={isZoomed ? 0.85 : 1}
                >
                  {CHINA_PROVINCES.map((p) => (
                    <path
                      key={`e_${ext.dy}_${p.adcode}`}
                      d={p.d}
                      fill={ext.fill}
                      stroke={ext.fill}
                      strokeWidth="0.8"
                    />
                  ))}
                </g>
              ))}

              {/* Layer 3: Illuminated Top Ceramic-Plum Provincial Surface (ALL 34 PROVINCES CLICKABLE!) */}
              <g>
                {CHINA_PROVINCES.map((p) => {
                  const isClusterHub = p.cluster !== 'other';
                  const isSelected =
                    selection.kind === 'province'
                      ? p.adcode === selection.adcode
                      : p.cluster === selection.clusterId;
                  const isHover =
                    hoveredAdcode === p.adcode ||
                    (isClusterHub && hoveredCluster != null && p.cluster === hoveredCluster);
                  const dimNonSelected = isZoomed && !isSelected;

                  return (
                    <path
                      key={`top_${p.adcode}`}
                      d={p.d}
                      className={`cmap3d-province is-interactive ${isClusterHub ? 'is-hotspot' : ''} ${
                        isSelected ? 'is-active' : ''
                      } ${isHover ? 'is-hover' : ''}`}
                      fill={
                        isSelected
                          ? 'url(#cmapClusterActive)'
                          : isHover
                          ? '#672a90'
                          : isClusterHub
                          ? 'url(#cmapClusterIdle)'
                          : 'url(#cmapTopBase)'
                      }
                      fillOpacity={dimNonSelected ? (isHover ? 0.72 : 0.36) : 1}
                      stroke={
                        isSelected
                          ? 'rgba(245, 212, 135, 0.96)'
                          : isHover
                          ? 'rgba(245, 212, 135, 0.65)'
                          : isClusterHub
                          ? 'rgba(245, 212, 135, 0.34)'
                          : 'rgba(222, 198, 240, 0.22)'
                      }
                      strokeWidth={
                        isSelected
                          ? isZoomed
                            ? 0.85
                            : 1.35
                          : isHover
                          ? isZoomed
                            ? 0.7
                            : 1.05
                          : 0.65
                      }
                      transform={isSelected ? `translate(0, ${isZoomed ? -5.5 : -4.5})` : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFocusProvince(p.adcode);
                      }}
                      onMouseEnter={() => setHoveredAdcode(p.adcode)}
                      onMouseLeave={() => setHoveredAdcode((prev) => (prev === p.adcode ? null : prev))}
                    >
                      <title>{`${p.name} · 点击放大查看产业链名录`}</title>
                    </path>
                  );
                })}
              </g>

              {/* Layer 4: Luminous Supply-Chain Arcs connecting Active Province/Cluster to National Hubs */}
              <g
                pointerEvents="none"
                opacity={isZoomed ? 0.24 : 1}
                style={{ transition: 'opacity 0.45s ease' }}
              >
                {CLUSTERS.filter(
                  (c) => !(selection.kind === 'cluster' && c.id === selection.clusterId)
                ).map((c) => {
                  const target = CHINA_HOTSPOT_COORDS[c.id];
                  if (Math.hypot(target.x - activeOriginCoord.x, target.y - activeOriginCoord.y) < 16) {
                    return null;
                  }
                  return (
                    <path
                      key={`arc_${selection.kind}_${activeShortName}_${c.id}`}
                      d={makeArcPath(activeOriginCoord, target)}
                      fill="none"
                      stroke="url(#cmapArcGrad)"
                      strokeWidth={isZoomed ? 0.75 : 1.2}
                      strokeDasharray="4 4"
                      className="cmap3d-arc"
                    />
                  );
                })}
              </g>

              {/* Layer 5A: Macro 6-Cluster Beacons + Active Individual Province Beacon (Overview Mode Only) */}
              {!isZoomed && (
              <g>
                {CLUSTERS.map((c) => {
                  const pt = CHINA_HOTSPOT_COORDS[c.id];
                  const isSelected = selection.kind === 'cluster' && c.id === selection.clusterId;
                  const pillarH = isSelected ? 34 : 16;
                  const yBase = isSelected ? pt.y - 4.5 : pt.y;
                  const labelOffsetX =
                    c.id === 'yangtze'
                      ? 14
                      : c.id === 'jingjinji'
                      ? 14
                      : c.id === 'pearl'
                      ? 14
                      : c.id === 'central'
                      ? -44
                      : c.id === 'chengyu'
                      ? -44
                      : -42;
                  const labelOffsetY = c.id === 'central' ? 8 : -pillarH - 2;

                  return (
                    <g
                      key={`beacon_${c.id}`}
                      className={`cmap3d-beacon ${isSelected ? 'is-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFocusCluster(c.id);
                      }}
                      onMouseEnter={() => setHoveredCluster(c.id)}
                      onMouseLeave={() => setHoveredCluster(null)}
                    >
                      {isSelected && (
                        <>
                          <ellipse
                            cx={pt.x}
                            cy={yBase}
                            rx="16"
                            ry="9"
                            fill="none"
                            stroke="#f5d487"
                            strokeWidth="1.2"
                            className="cmap3d-pulse-ring"
                          />
                          <ellipse
                            cx={pt.x}
                            cy={yBase}
                            rx="8"
                            ry="4.5"
                            fill="rgba(245, 212, 135, 0.35)"
                          />
                        </>
                      )}

                      <line
                        x1={pt.x}
                        y1={yBase}
                        x2={pt.x}
                        y2={yBase - pillarH}
                        stroke={isSelected ? 'url(#cmapPillarActive)' : 'rgba(245, 212, 135, 0.55)'}
                        strokeWidth={isSelected ? 2.4 : 1.35}
                        strokeLinecap="round"
                      />

                      {isSelected && (
                        <circle
                          cx={pt.x}
                          cy={yBase - pillarH}
                          r={10.5}
                          fill="rgba(245, 212, 135, 0.28)"
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={yBase - pillarH}
                        r={isSelected ? 4.8 : 3.2}
                        fill={isSelected ? '#fff6dc' : '#f5d487'}
                        stroke="#83358e"
                        strokeWidth={isSelected ? 1.5 : 0.8}
                      />

                      <g transform={`translate(${pt.x + labelOffsetX}, ${yBase + labelOffsetY})`}>
                        <rect
                          x="-4"
                          y="-12"
                          width={c.shortName.length * 12 + 12}
                          height="18"
                          rx="9"
                          fill={isSelected ? 'rgba(245, 212, 135, 0.96)' : 'rgba(18, 7, 28, 0.82)'}
                          stroke={isSelected ? '#ffffff' : 'rgba(245, 212, 135, 0.42)'}
                          strokeWidth="0.9"
                        />
                        <text
                          x={c.shortName.length * 6 + 2}
                          y="1"
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight={isSelected ? '800' : '650'}
                          fill={isSelected ? '#1a0926' : '#f6edff'}
                        >
                          {c.shortName}
                        </text>
                      </g>
                    </g>
                  );
                })}

                {/* When a standalone province is selected and user zooms back out to panorama, keep its golden beacon lit! */}
                {!isZoomed && activeProvince && (
                  <g
                    className="cmap3d-beacon is-active"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsZoomed(true);
                    }}
                  >
                    {(() => {
                      const pt = activeOriginCoord;
                      const yBase = pt.y - 4.5;
                      const pillarH = 30;
                      const pillW = Math.max(40, activeProvince.shortName.length * 12 + 16);
                      return (
                        <>
                          <ellipse
                            cx={pt.x}
                            cy={yBase}
                            rx="14"
                            ry="8"
                            fill="none"
                            stroke="#f5d487"
                            strokeWidth="1.2"
                            className="cmap3d-pulse-ring"
                          />
                          <line
                            x1={pt.x}
                            y1={yBase}
                            x2={pt.x}
                            y2={yBase - pillarH}
                            stroke="url(#cmapPillarActive)"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                          <circle
                            cx={pt.x}
                            cy={yBase - pillarH}
                            r="9.5"
                            fill="rgba(245, 212, 135, 0.28)"
                            pointerEvents="none"
                          />
                          <circle
                            cx={pt.x}
                            cy={yBase - pillarH}
                            r="4.5"
                            fill="#fff6dc"
                            stroke="#83358e"
                            strokeWidth="1.4"
                          />
                          <g transform={`translate(${pt.x}, ${yBase - pillarH - 12})`}>
                            <rect
                              x={-pillW / 2}
                              y="-10"
                              width={pillW}
                              height="19"
                              rx="9.5"
                              fill="rgba(245, 212, 135, 0.96)"
                              stroke="#ffffff"
                              strokeWidth="1"
                            />
                            <text
                              x="0"
                              y="3"
                              textAnchor="middle"
                              fontSize="10.5"
                              fontWeight="800"
                              fill="#1a0926"
                            >
                              {activeProvince.shortName}
                            </text>
                          </g>
                        </>
                      );
                    })()}
                  </g>
                )}
              </g>
              )}

              {/* Layer 5B: Zoomed Sub-City Precision Pins (Works for ALL 34 Provinces & 6 Clusters!) */}
              {isZoomed && (
                <g className="cmap3d-subcities">
                  {activeSubCities.map((sc, sIdx) => {
                    const isPickedCity =
                      selectedSubCity === sc.name || (!selectedSubCity && sIdx === 0);
                    const yBase = sc.y - 5.5;
                    const pillarH = (isPickedCity ? 18 : 11) * invPinScale;
                    const lx = sc.dx * invPinScale;
                    const ly = sc.dy * invPinScale;
                    const pillW = Math.max(40, sc.name.length * 12 + 16);

                    return (
                      <g
                        key={`sub_${activeShortName}_${sc.name}`}
                        className="cmap3d-beacon cmap3d-subcity-pin"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSubCity((prev) => (prev === sc.name ? null : sc.name));
                        }}
                      >
                        {isPickedCity && (
                          <ellipse
                            cx={sc.x}
                            cy={yBase}
                            rx={10 * invPinScale}
                            ry={5.5 * invPinScale}
                            fill="none"
                            stroke="#f5d487"
                            strokeWidth={1.1 * invPinScale}
                            className="cmap3d-pulse-ring"
                          />
                        )}

                        <line
                          x1={sc.x}
                          y1={yBase}
                          x2={sc.x}
                          y2={yBase - pillarH}
                          stroke="url(#cmapPillarActive)"
                          strokeWidth={1.6 * invPinScale}
                          strokeLinecap="round"
                        />

                        <line
                          x1={sc.x}
                          y1={yBase - pillarH}
                          x2={sc.x + lx}
                          y2={yBase - pillarH + ly * 0.55}
                          stroke="rgba(245, 212, 135, 0.52)"
                          strokeWidth={0.75 * invPinScale}
                        />

                        {isPickedCity && (
                          <circle
                            cx={sc.x}
                            cy={yBase - pillarH}
                            r={8.2 * invPinScale}
                            fill="rgba(245, 212, 135, 0.3)"
                            pointerEvents="none"
                          />
                        )}
                        <circle
                          cx={sc.x}
                          cy={yBase - pillarH}
                          r={(isPickedCity ? 3.8 : 2.8) * invPinScale}
                          fill={isPickedCity ? '#fff8df' : '#f5d487'}
                          stroke="#83358e"
                          strokeWidth={1.1 * invPinScale}
                        />

                        <g
                          transform={`translate(${sc.x + lx}, ${yBase - pillarH + ly * 0.55}) scale(${invPinScale})`}
                        >
                          <rect
                            x={-pillW / 2}
                            y="-10"
                            width={pillW}
                            height="19"
                            rx="9.5"
                            fill={
                              selectedSubCity === sc.name
                                ? '#f5d487'
                                : isPickedCity
                                ? 'rgba(245, 212, 135, 0.92)'
                                : 'rgba(18, 6, 28, 0.88)'
                            }
                            stroke={isPickedCity ? '#ffffff' : 'rgba(245, 212, 135, 0.55)'}
                            strokeWidth="1"
                          />
                          <text
                            x="0"
                            y="3"
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight={isPickedCity ? '800' : '650'}
                            fill={isPickedCity ? '#190826' : '#fff6e4'}
                          >
                            {sc.name}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>
              )}
            </g>

            {/* Standard South China Sea Inset Box */}
            <g
              transform="translate(506, 366)"
              opacity={isZoomed ? 0.2 : 0.82}
              style={{ transition: 'opacity 0.4s ease' }}
              pointerEvents="none"
            >
              <rect
                x="0"
                y="0"
                width="68"
                height="80"
                rx="6"
                fill="rgba(16, 6, 26, 0.65)"
                stroke="rgba(245, 212, 135, 0.28)"
                strokeWidth="0.9"
              />
              <path
                d="M12,18 Q18,14 23,19 Q18,24 12,18 Z"
                fill="#35184d"
                stroke="rgba(245, 212, 135, 0.35)"
                strokeWidth="0.7"
              />
              <path
                d="M14,32 L13,44 M15,54 L20,64 M28,70 L39,71 M48,66 L54,57 M57,46 L58,35 M57,24 L59,14"
                fill="none"
                stroke="rgba(245, 212, 135, 0.65)"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <text
                x="34"
                y="76"
                textAnchor="middle"
                fontSize="8"
                fill="rgba(245, 212, 135, 0.65)"
              >
                南海诸岛
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Live Regional / Provincial / Sub-City Industry Chain Directory Drawer */}
      <div className="cmap3d-directory">
        <div className="cmap3d-dir-top">
          <div className="cmap3d-dir-title-wrap">
            <strong>
              {selectedSubCity ? `${selectedSubCity} · 城市产业链企业目录` : activeTitle}
            </strong>
            {selectedSubCity ? (
              <button
                type="button"
                className="cmap3d-subcity-clear"
                onClick={() => setSelectedSubCity(null)}
              >
                <Maximize2 size={10} /> 查看整个{activeShortName}
              </button>
            ) : (
              <span>{activeCitiesTag}</span>
            )}
          </div>

          <div className="cmap3d-ind-pills" role="tablist" aria-label="切换区域产业链方向">
            {activeIndustries.map((ind) => (
              <button
                key={ind.id}
                type="button"
                role="tab"
                aria-selected={industryId === ind.id}
                className={`cmap3d-ind-pill ${industryId === ind.id ? 'active' : ''}`}
                onClick={() => setIndustryId(ind.id)}
              >
                {ind.label}
              </button>
            ))}
          </div>
        </div>

        <div
          key={`${effectiveRegionQuery}_${industryId}`}
          className={`cmap3d-chain-list live-swap-fade ${chainLoading ? 'is-loading' : ''}`}
        >
          {topCategories.length > 0 ? (
            topCategories.map((seg) => (
              <div key={seg.name} className="cmap3d-chain-seg">
                <div className="cmap3d-seg-head">
                  <span className="cmap3d-seg-name">
                    <Layers size={11} color="var(--gold-bright)" />
                    {seg.name}
                  </span>
                  <span className="cmap3d-seg-count num">{seg.count} 家</span>
                </div>
                <div className="cmap3d-seg-companies">
                  {Array.from(new Map(seg.companies.map((c) => [c.name.trim(), c])).values())
                    .slice(0, 4)
                    .map((co) => (
                      <button
                        key={co.name}
                        type="button"
                        className="cmap3d-co-chip"
                        onClick={() => onSelectEmployer(co.name)}
                        title={`查看 ${co.name} 岗薪与校招档案`}
                      >
                        <CompanyLogo
                          name={co.name}
                          logoUrl={co.logo_url}
                          logoDomain={co.logo_domain}
                          officialSite={co.official_site}
                          ownership={co.ownership}
                          size="xs"
                          variant="velvet"
                        />
                        <span className="cmap3d-co-name">{co.name}</span>
                        {co.pay_badge && (
                          <small className="cmap3d-co-pay num">
                            {co.pay_badge
                              .split(/[·|]/)[0]
                              .replace(/^(往届(?:Offer|硕|本)?中位|公开行情|中位)\s*/i, '')}
                          </small>
                        )}
                      </button>
                    ))}
                </div>
              </div>
            ))
          ) : (
            <div className="cmap3d-chain-empty">
              {chainLoading ? (
                '正在加载该地区产业链企业目录…'
              ) : industryId !== 'all' ? (
                <button
                  type="button"
                  className="cmap3d-subcity-clear"
                  onClick={() => setIndustryId('all')}
                >
                  该细分行业样本较少 · 点击切换「{activeShortName}重点全行业」
                </button>
              ) : (
                '点击下方进入该区域完整待遇表与企业名录'
              )}
            </div>
          )}
        </div>

        <div className="cmap3d-dir-foot">
          <span className="num">
            {chainData?.total_companies
              ? `${effectiveRegionQuery} · 收录 ${chainData.total_companies} 家重点企业`
              : `${effectiveRegionQuery} · 实时产业链检索`}
          </span>
          <div className="cmap3d-dir-links">
            <button
              type="button"
              className="cmap3d-dir-btn"
              onClick={() => onOpenRegionIndustry(effectiveRegionQuery, industryId, 'table')}
            >
              本硕待遇表
            </button>
            <button
              type="button"
              className="cmap3d-dir-btn is-gold"
              onClick={() => onOpenRegionIndustry(effectiveRegionQuery, industryId, 'chain')}
            >
              完整产业链目录 <ArrowUpRight size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
