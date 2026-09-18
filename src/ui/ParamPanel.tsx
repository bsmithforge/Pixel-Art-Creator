import type { CSSProperties } from "react";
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
  const grouped = schema.some(spec => spec.group);
  const groups = schema.reduce<Array<{ name?: string; specs: ParamSpec[] }>>((out, spec) => {
    const name = spec.group;
    const existing = out.find(group => group.name === name);
    if (existing) existing.specs.push(spec);
    else out.push({ name, specs: [spec] });
    return out;
  }, []);

  return (
    <div className="param-panel">
      {groups.map((group, index) => (
        <section className={grouped ? "param-group" : undefined} key={group.name ?? index}>
          {grouped && group.name && <h3>{group.name}</h3>}
          <div className="param-group-controls">
            {group.specs.map((spec) => (
              <Control key={spec.key} spec={spec} value={values[spec.key] ?? spec.default} onChange={onChange} />
            ))}
          </div>
        </section>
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
  if (spec.type === "color") {
    const color = /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : String(spec.default);
    return (
      <label className="custom-color-row">
        <span>{spec.label}</span>
        <span className="custom-color-control">
          <input type="color" value={color} onChange={(event) => onChange(spec.key, event.target.value)} />
          <code>{color.toUpperCase()}</code>
        </span>
      </label>
    );
  }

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
    const options = spec.options ?? [];
    if (options.some(option => option.color)) {
      return (
        <fieldset className="param-row swatch-field">
          <legend>{spec.label}</legend>
          <div className="swatch-options" role="radiogroup" aria-label={spec.label}>
            {options.map(option => (
              <button
                key={option.value}
                type="button"
                className={`color-swatch ${option.custom ? "custom" : ""} ${String(value) === option.value ? "active" : ""}`}
                style={{ "--swatch-color": option.color } as CSSProperties}
                title={option.label}
                role="radio"
                aria-label={option.label}
                aria-checked={String(value) === option.value}
                onClick={() => onChange(spec.key, option.value)}
              >
                <span />
                {option.custom && <b aria-hidden="true">+</b>}
              </button>
            ))}
          </div>
          <div className="swatch-selection"><span>Selected</span>{options.find(option => option.value === String(value))?.label}</div>
          {spec.help && <p className="param-help">{spec.help}</p>}
        </fieldset>
      );
    }
    return (
      <div className="param-row">
        <label>{spec.label}</label>
        <select value={String(value)} onChange={(e) => onChange(spec.key, e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {spec.help && <p className="param-help">{spec.help}</p>}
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
