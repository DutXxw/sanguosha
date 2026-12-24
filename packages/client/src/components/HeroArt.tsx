/**
 * F019(体验优化⑯):程序化武将纹章——纹章器物剪影风,零外部图片依赖。
 *
 * 单一真相源:HERO_ART 注册表(heroId → 剪影),照 cardText.ts 先例。
 * 双向完整性护栏(HeroArt.test.tsx):STANDARD_HEROES id 集 = HERO_ART 键集
 * (批2 全量铺开后双向钉死——新武将漏配纹章/注册表垃圾键都即红)。
 * 降级语义保留:未注册 heroId(F003 自定义武将)渲染 fallback 节点
 * (调用方传入,如势力首字母),布局不破零崩溃。
 *
 * 主题化纪律:fill=currentColor,武将纹章色由消费方给(势力色/白色反白)。
 * 剪影原语自 CardArt 导入——武将招牌兵器与牌面武器同源单点维护。
 */
import React from 'react';
import {
  SwordGlyph,
  CrossedSwordsGlyph,
  ShieldGlyph,
  BowGlyph,
  FlameGlyph,
  SpearGlyph,
  PoleBladeGlyph,
  SnakeSpearGlyph,
  HalberdGlyph,
} from './CardArt';

/* ============ 武将专属纹章 ============ */

/** 曹操:倚天剑(剑镡宝珠) */
const CaoCaoCrest: React.FC = () => (
  <>
    <path d="M24 3 L26.5 8 L26.5 31 L21.5 31 L21.5 8 Z" />
    <path d="M15.5 31 L32.5 31 L32.5 34 L15.5 34 Z" />
    <circle cx="24" cy="26.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="M22.5 34 L25.5 34 L25.5 40 L22.5 40 Z" />
    <circle cx="24" cy="42.5" r="2.5" />
  </>
);

/** 诸葛亮:羽扇 */
const FanGlyph: React.FC = () => (
  <>
    <path d="M24 39 L10.5 14 M24 39 L37.5 14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M10.5 14 C18 6.5 30 6.5 37.5 14" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M24 39 L17 10.5 M24 39 L31 10.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M24 39 L24 45" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
  </>
);

/** 司马懿:鹰视狼顾(翔鹰剪影) */
const EagleGlyph: React.FC = () => (
  <>
    <path d="M22 23 C14 14.5 7.5 14 3.5 18.5 C9.5 20 15.5 23.5 21.5 27.5 Z" />
    <path d="M26 23 C34 14.5 40.5 14 44.5 18.5 C38.5 20 32.5 23.5 26.5 27.5 Z" />
    <path d="M22 22 L26 22 L26.5 33 L24 40 L21.5 33 Z" />
  </>
);

/** 界司马懿:鹰视狼顾+三点纹(F064:界反馈受每1点伤害各自可发动——鹰体上扬,翼下三点) */
const JieSimayiGlyph: React.FC = () => (
  <>
    <path d="M22 21 C14 12.5 7.5 12 3.5 16.5 C9.5 18 15.5 21.5 21.5 25.5 Z" />
    <path d="M26 21 C34 12.5 40.5 12 44.5 16.5 C38.5 18 32.5 21.5 26.5 25.5 Z" />
    <path d="M22 20 L26 20 L26.5 30 L24 36 L21.5 30 Z" />
    <circle cx="17" cy="41" r="2" />
    <circle cx="24" cy="42.5" r="2" />
    <circle cx="31" cy="41" r="2" />
  </>
);

/** 夏侯惇:独目(盲夏侯·盾上独眼) */
const ShieldEyeGlyph: React.FC = () => (
  <ShieldGlyph>
    <ellipse cx="24" cy="23.5" rx="7" ry="4.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <circle cx="24" cy="23.5" r="2.2" />
  </ShieldGlyph>
);

/** 郭嘉:遗计锦囊 */
const PouchGlyph: React.FC = () => (
  <>
    <path d="M18.5 14 L21.5 8.5 L26.5 8.5 L29.5 14 Z" />
    <path d="M18 17.5 L30 17.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M16 18 C11.5 24 11.5 33 16 38.5 C20 43.5 28 43.5 32 38.5 C36.5 33 36.5 24 32 18 Z" />
  </>
);

/** 孙权:传国玉玺 */
const SealGlyph: React.FC = () => (
  <>
    <circle cx="24" cy="9" r="3" />
    <path d="M19.5 15.5 C19.5 10.5 28.5 10.5 28.5 15.5 L28.5 19 L19.5 19 Z" />
    <rect x="12" y="19" width="24" height="23" rx="2.5" />
  </>
);

/** 周瑜:赤壁火(与牌面火攻同源火焰) */
const ZhouYuCrest: React.FC = () => <FlameGlyph />;

/** 鲁肃:好施玉璧(敦厚赠璧) */
const JadeBiGlyph: React.FC = () => (
  <path
    fillRule="evenodd"
    d="M24 6 A18 18 0 1 0 24 42 A18 18 0 1 0 24 6 Z M24 17.5 A6.5 6.5 0 1 1 24 30.5 A6.5 6.5 0 1 1 24 17.5 Z"
  />
);

/** 甘宁:锦帆铃(铃铛) */
const BellGlyph: React.FC = () => (
  <>
    <path d="M21.5 11.5 C21.5 7.5 26.5 7.5 26.5 11.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M15.5 29 C15.5 17 18 10.5 24 10.5 C30 10.5 32.5 17 32.5 29 L36 33.5 L12 33.5 Z" />
    <circle cx="24" cy="38.5" r="3" />
  </>
);

/** 张角:黄天九节杖(杖+符幡) */
const StaffGlyph: React.FC = () => (
  <>
    <path d="M19 44 L19 7" fill="none" stroke="currentColor" strokeWidth="3" />
    <circle cx="19" cy="5" r="2.8" />
    <path d="M19 11 L37 15.5 L19 22 Z" />
  </>
);

/** 华佗:药葫芦 */
const GourdGlyph: React.FC = () => (
  <>
    <path d="M24 8 L24 4.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="24" cy="15" r="6.8" />
    <circle cx="24" cy="31" r="10.5" />
  </>
);

/** 貂蝉:闭月(新月) */
const MoonGlyph: React.FC = () => (
  <path d="M29 4.5 C17 8.5 9.5 19.5 12.5 30.5 C14.5 38.5 21.5 43.5 29 44.5 C20 40.5 15 31.5 18 21.5 C20 13.5 24 7.5 29 4.5 Z" />
);

/** F021:黄盖——铁鞭(苦肉负伤的老将铁鞭) */
const IronWhipGlyph: React.FC = () => (
  <>
    <rect x="21.5" y="6" width="5" height="26" rx="2" />
    <rect x="19.5" y="32" width="9" height="4" rx="1.5" />
    <circle cx="24" cy="41" r="3.2" />
  </>
);

/** F021:孙尚香——弓(枭姬善射,弓腰姬) */
const XiangjiBow: React.FC = () => (
  <>
    <path d="M14 8 C34 14 34 34 14 40" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M14 8 L14 40" stroke="currentColor" strokeWidth="2" />
    <path d="M14 8 L38 24 L14 40" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </>
);

/** F021:吕蒙——书卷(白衣渡江,士别三日) */
const ScrollGlyph: React.FC = () => (
  <>
    <rect x="10" y="14" width="28" height="20" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <path d="M15 20 L33 20 M15 26 L33 26 M15 32 L27 32" stroke="currentColor" strokeWidth="2" />
  </>
);

/** F026:庞统——连环铁锁(双环相扣,凤雏连环控场) */
const ChainLinkGlyph: React.FC = () => (
  <>
    <rect x="6" y="18" width="22" height="12" rx="6" fill="none" stroke="currentColor" strokeWidth="3" />
    <rect x="20" y="18" width="22" height="12" rx="6" fill="none" stroke="currentColor" strokeWidth="3" />
  </>
);

// F027 荀彧驱虎:羽扇挥虎意——斜置羽扇骨+三道虎纹(王佐谋士的驱策象)
const TigerFanGlyph: React.FC = () => (
  <>
    <path d="M14 34 L34 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M10 22 Q22 20 30 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M16 27 Q26 24 34 13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M12 16 Q20 15 26 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

/** F036 批4b:颜良文丑——双狼獠(虎狼兄弟,对称弯牙并立) */
const TwinFangGlyph: React.FC = () => (
  <>
    <path d="M16 7 C9.5 15 8 27 12.5 41 C15.5 33 17.5 21 18.5 11 Z" />
    <path d="M32 7 C38.5 15 40 27 35.5 41 C32.5 33 30.5 21 29.5 11 Z" />
  </>
);

/** F039 批5a:曹仁——据守城盾(盾面带城垛,坚壁据守待机;主题化纪律 fill=currentColor) */
const BastionShieldGlyph: React.FC = () => (
  <>
    <path d="M10 12 L16 12 L16 8 L21 8 L21 12 L27 12 L27 8 L32 8 L32 12 L38 12 L38 25 C38 35 31.5 41.5 24 44 C16.5 41.5 10 35 10 25 Z" />
  </>
);

/** F039 批5b:大乔——双扇(对开团扇,国色娇柔中藏锋;主题化纪律 fill=currentColor) */
const TwinFanGlyph: React.FC = () => (
  <>
    <path d="M22 6 L26 6 L26 24 L22 24 Z M22 26 L26 26 L26 44 L22 44 Z" transform="rotate(20 24 25)" />
    <path d="M22 6 L26 6 L26 24 L22 24 Z M22 26 L26 26 L26 44 L22 44 Z" transform="rotate(-20 24 25)" />
  </>
);

/** F039 批5c:曹丕——冕冠(魏文帝三峰冕冠+冠带,行殇收牌之主;主题化纪律 fill=currentColor) */
const ImperialCrownGlyph: React.FC = () => (
  <>
    <path d="M10 32 L13 14 L19 26 L24 10 L29 26 L35 14 L38 32 Z" />
    <rect x="10" y="34" width="28" height="4" />
    <rect x="12" y="40" width="24" height="3" />
  </>
);

/** F051 修单:界赵云——龙胆鳞枪(斜枪缠龙鳞弧,龙胆进阶+涯角翻顶;与标准赵云
 *  SpearGlyph 直枪同族 differentiated;主题化纪律 fill=currentColor) */
const JieLongdanGlyph: React.FC = () => (
  <>
    <path d="M17 43 L33 13 L36.5 15 L20.5 45 Z" />
    <path d="M33 13 L38 3 L43 8 L36.5 15 Z" />
    <path d="M6 24 C10 15 18 10 26 10 C21 14 16 19 13 27 C11 26 8 25 6 24 Z" />
  </>
);

/** F052 批1:界关羽——青龙偃月刀+♦️锋(武圣①红牌当杀+②♦️杀无距离;与标准关羽
 *  PoleBladeGlyph 立刀同族 differentiated:斜刀+方片锋钉;主题化纪律 fill=currentColor) */
const JieWushengGlyph: React.FC = () => (
  <>
    <path d="M16 44 L30 10" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M30 10 C31 3 38 0 45 3 C41 5 39 9 40 14 C36 11 33 11 30 10 Z" />
    <path d="M30 10 L25 4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M23 34 L29 40 L23 46 L17 40 Z" />
  </>
);

/** F053:界大乔——界版双扇+♦锋(国色界版限一次双分支;与标准大乔 TwinFanGlyph
 *  双扇同族 differentiated:扇心方片钉;主题化纪律 fill=currentColor) */
const JieGuoseGlyph: React.FC = () => (
  <>
    <path d="M22 6 L26 6 L26 24 L22 24 Z M22 26 L26 26 L26 44 L22 44 Z" transform="rotate(20 24 25)" />
    <path d="M22 6 L26 6 L26 24 L22 24 Z M22 26 L26 26 L26 44 L22 44 Z" transform="rotate(-20 24 25)" />
    <path d="M24 20 L27.5 24 L24 28 L20.5 24 Z" />
  </>
);

/** N-F062-2:界曹操——倚天剑二叉锋(界奸雄「摸一张牌/获得牌」二选一;与标准曹操
 *  CaoCaoCrest 立剑同族 differentiated:剑顶分叉双锋钉;主题化纪律 fill=currentColor) */
const JieJianxiongGlyph: React.FC = () => (
  <>
    <path d="M21.5 15 L26.5 15 L26.5 31 L21.5 31 Z" />
    <path d="M15.5 31 L32.5 31 L32.5 34 L15.5 34 Z" />
    <path d="M24 15 L18.5 5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M24 15 L29.5 5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M17.5 9 L21.5 13 L16.5 14 Z" />
    <path d="M30.5 9 L26.5 13 L31.5 14 Z" />
    <path d="M22.5 34 L25.5 34 L25.5 40 L22.5 40 Z" />
    <circle cx="24" cy="42.5" r="2.5" />
  </>
);

/** heroId → 武将纹章注册表(21 全量,F019 批2 + F021 批1 增补)。
 *  键集 = STANDARD_HEROES id(双向护栏钉死),增将须同步配纹章。 */
export const HERO_ART: Record<string, React.FC> = {
  // === 蜀 ===
  liubei: CrossedSwordsGlyph, // 雌雄双股剑(批1 样本)
  guanyu: PoleBladeGlyph, // 青龙偃月刀
  jieguanyu: JieWushengGlyph, // 偃月刀+♦️锋(F052 批1:武圣②方片杀无距离)
  jiedaqiao: JieGuoseGlyph, // 界版双扇+♦锋(F053:国色界版限一次双分支)
  zhangfei: SnakeSpearGlyph, // 丈八蛇矛
  zhaoyun: SpearGlyph, // 亮银枪
  jiezhaoyun: JieLongdanGlyph, // 龙胆鳞枪(F051 修单补配:交付漏配,完整性护栏接住=dist 陈旧假绿暴露)
  zhugeliang: FanGlyph, // 羽扇
  huangzhong: BowGlyph, // 百步穿杨之弓
  // === 魏 ===
  caocao: CaoCaoCrest, // 倚天剑
  jiecaocao: JieJianxiongGlyph, // 倚天剑二叉锋(N-F062-2 修单补配:界奸雄二选一,交付漏配完整性护栏接住)
  simayi: EagleGlyph, // 鹰视狼顾
  jiesimayi: JieSimayiGlyph, // 鹰体上扬+翼下三点纹(F064:界反馈每点伤害各自可发动)
  xiahoudun: ShieldEyeGlyph, // 盲夏侯独目盾
  guojia: PouchGlyph, // 遗计锦囊
  caoren: BastionShieldGlyph, // 据守城盾(F039 批5a)
  caopi: ImperialCrownGlyph, // 文帝冕冠(F039 批5c)
  // === 吴 ===
  sunquan: SealGlyph, // 传国玉玺
  zhouyu: ZhouYuCrest, // 赤壁火
  lusu: JadeBiGlyph, // 好施玉璧
  ganning: BellGlyph, // 锦帆铃
  jieganning: BellGlyph, // 界版同纹章(F054:奇袭继承+奋威限定技,锦帆铃铃纹不变)
  daqiao: TwinFanGlyph, // 国色双扇(F039 批5b)
  huanggai: IronWhipGlyph, // 铁鞭(F021)
  sunshangxiang: XiangjiBow, // 弓腰姬之弓(F021)
  pangtong: ChainLinkGlyph, // 连环铁锁(F026)
  xunyu: TigerFanGlyph, // 驱虎羽扇(F027)
  lvmeng: ScrollGlyph, // 书卷(F021)
  // === 群 ===
  zhangjiao: StaffGlyph, // 黄天九节杖
  huatuo: GourdGlyph, // 药葫芦
  lvbu: HalberdGlyph, // 方天画戟
  diaochan: MoonGlyph, // 闭月
  yanliangwenchou: TwinFangGlyph, // 双狼獠(F036 批4b)
};

/**
 * 武将纹章:命中渲染 SVG;未命中(自定义武将)渲染 fallback ReactNode
 * (调用方控制降级形态)。三点位消费:PlayerSeat avatar(反白)/
 * HeroSelectOverlay / LineupSelectOverlay(势力色)。
 */
export const HeroArt: React.FC<{ heroId: string; fallback?: React.ReactNode }> = ({
  heroId,
  fallback,
}) => {
  const Glyph = HERO_ART[heroId];
  if (!Glyph) return <>{fallback ?? null}</>;
  return (
    <svg
      className="sg-hero-art"
      viewBox="0 0 48 48"
      fill="currentColor"
      role="img"
      aria-label={heroId}
    >
      <Glyph />
    </svg>
  );
};
