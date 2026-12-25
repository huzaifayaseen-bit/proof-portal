import { Columns2 } from "lucide-react";

export function ComparisonSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="comparison-slider">
      <span aria-hidden="true" style={{ left: value + "%" }} />
      <Columns2
        size={18}
        aria-hidden="true"
        style={{ left: `clamp(20px, ${value}%, 100% - 20px)` }}
      />
      <input
        aria-label={label}
        type="range"
        value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </div>
  );
}
