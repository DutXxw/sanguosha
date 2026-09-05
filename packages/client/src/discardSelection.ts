/**
 * F012 批B 弃牌多选纯函数(2026-09-05)——门禁/确认/进度文案单源,
 * 组件纯展示(GameToolbar/HandArea),App 层接线(F011 AC-5 校准同款:
 * 接线保真=review 亲验+实机目验)。
 * req 消费单源=promptQueue[0](type='discard').minCards(AC-4,server
 * getDiscardRequirement 权威,client 不重算规则)。
 */

export interface DiscardToggleResult {
  /** toggle 后的多选集合(拒绝时=原引用恒等,React 免重渲染) */
  selected: string[];
  /** 超选被拒(已满 req 再点新牌);取消选择永不受限 */
  rejected: boolean;
}

/** 弃牌多选 toggle:已选→移除;未选→req 未满加入,已满拒绝(诉求③超选门禁) */
export function toggleForDiscard(selected: string[], cardId: string, req: number): DiscardToggleResult {
  if (selected.includes(cardId)) {
    return { selected: selected.filter((id) => id !== cardId), rejected: false };
  }
  if (selected.length >= req) {
    return { selected, rejected: true };
  }
  return { selected: [...selected, cardId], rejected: false };
}

/** 确认门禁:选中数===req 才可弃(欠选防误提交;req=0 降级态恒 false) */
export function canConfirmDiscard(selected: string[], req: number): boolean {
  return req > 0 && selected.length === req;
}

/** 工具栏进度文案「X/N」(OQ4 定案:prompt 条不加联动,工具栏承载) */
export function discardProgressLabel(selected: string[], req: number): string {
  return `${selected.length}/${req}`;
}
