import type { GenParams, ParamSpec, ParamValue } from "../core/gen/types";

export function ParamPanel({
  schema,
  values,
  onChange,
}: {
  schema: ParamSpec[];
  values: GenParams;
  onChange: (key: string, value: ParamValue) => void;
}) {
  return (
    <div className="param-panel">
      {schema.map((spec) => (
        <Control key={spec.key} spec={spec} value={values[spec.key] ?? spec.default} onChange={onChange} />
      ))}
    </div>
  );
}

function Control({
  spec,
  value,
  onChange,
}: {
  spec: ParamSpec;
  value: ParamValue;
  onChange: (key: string, value: ParamValue) => void;
}) {
  if (spec.type === "toggle") {
    return (
      <label className="param-row param-toggle">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(spec.key, e.target.checked)}
        />
        <span>{spec.label}</span>
      </label>
    );
  }

  if (spec.type === "enum") {
    return (
      <div className="param-row">
        <label>{spec.label}</label>
        <select value={String(value)} onChange={(e) => onChange(spec.key, e.target.value)}>
          {(spec.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const step = spec.step ?? (spec.type === "int" ? 1 : 0.01);
  const num = Number(value);
  return (
    <div className="param-row">
      <div className="param-label-row">
        <label>{spec.label}</label>
        <span className="param-value">{spec.type === "float" ? num.toFixed(2) : num}</span>
      </div>
      <input
        type="range"
        min={spec.min}
        max={spec.max}
        step={step}
        value={num}
        onChange={(e) => {
          const v = Number(e.target.value);
          onChange(spec.key, spec.type === "int" ? Math.round(v) : v);
        }}
      />
    </div>
  );
}
