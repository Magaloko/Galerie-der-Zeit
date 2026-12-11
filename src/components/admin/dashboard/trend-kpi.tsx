import Link from 'next/link';
import { ArrowUp, ArrowDown, Minus, ArrowUpRight } from 'lucide-react';
import type { TrendVergleich } from '@/lib/db/dashboard-v2';

interface Props {
  label: string;
  value: string;
  trend: TrendVergleich;
  vergleich: string;
  formatVergleich?: (n: number) => string;
  icon?: React.ElementType;
  href?: string;
}

export function TrendKpi({label,value,trend,vergleich,formatVergleich,icon:Icon,href}:Props) {
  const TrendIcon = trend.richtung === 'up' ? ArrowUp : trend.richtung === 'down' ? ArrowDown : Minus;
  const color = trend.richtung === 'up' ? '#28704f' : trend.richtung === 'down' ? '#a44823' : '#596b76';
  const previous = formatVergleich ? formatVergleich(trend.previous) : String(trend.previous);
  const content = <>
    <p className="classic-trend-label">{Icon && <Icon size={16} className="shrink-0" aria-hidden="true" />}<span>{label}</span>{href && <ArrowUpRight size={15} className="shrink-0 ml-auto" aria-hidden="true" />}</p>
    <p className="classic-trend-value">{value}</p>
    <p className="classic-trend-comparison"><span className="inline-flex items-center gap-1" style={{color}}><TrendIcon size={14} aria-hidden="true" />{trend.delta === 0 ? 'Без изменений' : `${trend.prozent > 0 ? '+' : ''}${trend.prozent}%`}</span><span>{vergleich}: {previous}</span></p>
  </>;
  return href ? <Link href={href} className="classic-trend-kpi block">{content}</Link> : <div className="classic-trend-kpi">{content}</div>;
}
