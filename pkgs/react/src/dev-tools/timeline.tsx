import { useMemo, type CSSProperties } from 'react';
import { Timeline, type TimelineItem, type TimelineLane } from '../widgets/timeline';
import type { Delivery } from './deliveries';
import { palette } from './time';

export const deliveryId = (delivery: Delivery) => `${delivery.lane}:${delivery.messageNumber}`;

type Props = {
  events: readonly Delivery[];
  originMs: number;
  selected?: Delivery;
  onPreview: (event?: Delivery) => void;
  onPin: (event?: Delivery) => void;
};

/** Map observable deliveries to points; capture and inspection stay DevTools-owned. */
export const DeliveryTimeline = ({ events, originMs, selected, onPreview, onPin }: Props) => {
  const { lanes, items, deliveries } = useMemo(() => {
    const known = new Map<string, TimelineLane>();
    const deliveries = new Map<string, Delivery>();
    const items: TimelineItem[] = [];
    for (const event of events) {
      if (!known.has(event.lane))
        known.set(event.lane, {
          id: event.lane,
          label: event.lane,
          color: palette[known.size % palette.length],
        });
      const id = deliveryId(event);
      deliveries.set(id, event);
      items.push({ kind: 'point', id, laneId: event.lane, label: event.lane, timeMs: event.time });
    }
    return { lanes: [...known.values()], items, deliveries };
  }, [events]);
  return (
    <div
      style={
        {
          '--color-paper': '#18191c',
          '--color-paper-2': '#202125',
          '--color-ink': '#f4f4f5',
          '--color-muted': '#a1a1aa',
          '--color-rule': '#3f3f46',
          '--color-accent': '#5eead4',
          '--color-accent-wash': '#163b38',
          '--color-success': '#5eead4',
        } as CSSProperties
      }
    >
      <Timeline
        lanes={lanes}
        items={items}
        originMs={originMs}
        timeLabel="Observables"
        emptyLabel="Waiting for the first observable delivery…"
        selectedId={selected ? deliveryId(selected) : null}
        showDetails={false}
        onSelect={id => onPin(id ? deliveries.get(id) : undefined)}
        onPreview={id => onPreview(id ? deliveries.get(id) : undefined)}
      />
    </div>
  );
};
