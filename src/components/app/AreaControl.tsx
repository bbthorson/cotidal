import { useId, type ReactNode } from 'react';
import { area as copy, axes } from '@/lib/copy';
import { AXIS_END, DISTANCE, type Area } from '@/lib/map/area';
import { formatAxis, formatCoordinate } from '@/lib/map/coordinates';

/**
 * Which part of the map the list is about (docs/design-system.md,
 * Coordinates): a coordinate and a distance, circled on the map as they
 * change. Only over a list; what has a coordinate of its own (a drink, a
 * person) says it in a `Readout` instead, where nothing can be changed.
 */
export function AreaControl({
  area,
  open,
  onOpen,
  onChange,
}: {
  area: Area | null;
  open: boolean;
  /** Open or shut. Opening it with nothing chosen starts from the reader's own ground. */
  onOpen: (open: boolean) => void;
  onChange: (area: Area | null) => void;
}) {
  const id = useId();
  return (
    <div data-testid="map-area" className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onOpen(!open)}
        className="flex min-h-11 w-full items-center gap-3 text-left focus-ring-inset"
      >
        <span className="label-caps">{copy.label}</span>
        <span className="font-condensed text-ui font-semibold tabular-nums text-foreground">
          {area ? copy.chosen(formatCoordinate(area.x, area.y), area.distance) : copy.anywhere}
        </span>
        <span className="link-go ml-auto">{open ? copy.done : copy.change}</span>
      </button>
      {open && area && (
        <div id={id} className="pb-2">
          <Slide label={copy.x} from={axes.rich} to={axes.crisp} min={-AXIS_END} max={AXIS_END} value={area.x} said={formatAxis(area.x, 'x')} onChange={(x) => onChange({ ...area, x })} />
          <Slide label={copy.y} from={axes.savory} to={axes.sweet} min={-AXIS_END} max={AXIS_END} value={area.y} said={formatAxis(area.y, 'y')} onChange={(y) => onChange({ ...area, y })} />
          <Slide label={copy.distance} from={copy.near} to={copy.far} min={DISTANCE.min} max={DISTANCE.max} value={area.distance} said={copy.within(area.distance)} onChange={(distance) => onChange({ ...area, distance })} />
          <button type="button" onClick={() => onChange(null)} className="link-quiet">
            {copy.clear}
          </button>
        </div>
      )}
    </div>
  );
}

function Slide({ label, from, to, min, max, value, said, onChange }: {
  label: string;
  from: ReactNode;
  to: ReactNode;
  min: number;
  max: number;
  value: number;
  said: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <span aria-hidden="true" className="label-caps w-14 shrink-0">{from}</span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={said}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(ev) => onChange(Number(ev.target.value))}
        className="h-11 min-w-0 flex-1 cursor-pointer accent-secondary"
      />
      <span aria-hidden="true" className="label-caps w-14 shrink-0 text-right">{to}</span>
    </div>
  );
}
