import { ECONOMY_ITEMS, FACTIONS, questGems, type EconomyItemDef, type QuestDef } from '@aethelore/shared';

const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;

export function gearBonus(def?: EconomyItemDef): string {
  return [
    def?.hpPct ? `+${percent(def.hpPct)} max HP` : '',
    def?.damageReduction ? `${percent(def.damageReduction)} less damage taken` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function GearBonus({ def }: { def?: EconomyItemDef }) {
  const text = gearBonus(def);
  return text ? <div className="text-xs font-bold text-sky-300">{text}</div> : null;
}

export function QuestRewards({ quest, completedCount }: { quest: QuestDef; completedCount: number }) {
  const { gold, xp, cp, factionRep, itemIds } = quest.rewards;
  const gems = questGems(quest, completedCount);
  return (
    <div className="text-xs text-emerald-300">
      Rewards: {gold}g · {xp} XP · {cp} CP
      {gems ? ` · ${gems} Gems${quest.daily || quest.viaNpc ? '' : ' (first time only)'}` : ''}
      {factionRep && ` · ${factionRep.amount} ${FACTIONS[factionRep.factionId]?.name ?? 'faction'} Rep`}
      {itemIds?.map((id, index) => {
        const bonus = gearBonus(ECONOMY_ITEMS[id]);
        return (
          <span key={`${id}_${index}`}>
            {' · '}
            {ECONOMY_ITEMS[id]?.name ?? 'Unknown item'}
            {bonus && ` (${bonus})`}
          </span>
        );
      })}
    </div>
  );
}
