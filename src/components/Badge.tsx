export function OwnershipBadge({ ownership }: { ownership?: string }) {
  if (!ownership) return null;
  const isSoe = /央企|国企|国有|事业|科研院所|政策性银行/.test(ownership);
  return (
    <span className={`badge ${isSoe ? 'badge-soe' : 'badge-priv'}`}>
      {ownership}
    </span>
  );
}

export function SourceBadge({ source }: { source: string }) {
  if (source.includes('真实Offer')) {
    return <span className="badge badge-accent">{source}</span>;
  }
  if (source.includes('重点')) {
    return <span className="badge badge-pay">{source}</span>;
  }
  return <span className="badge badge-neutral">{source}</span>;
}

export function TierBadge({ tier }: { tier?: string }) {
  if (!tier || tier === '其他') return null;
  const isTop = tier === '985' || tier === '211';
  return (
    <span className={`badge ${isTop ? 'badge-accent' : 'badge-neutral'}`}>
      {tier}
    </span>
  );
}

export function PayBadge({ text }: { text?: string }) {
  if (!text) return null;
  return <span className="badge badge-pay">{text}</span>;
}
