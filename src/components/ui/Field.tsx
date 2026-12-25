"use client";
import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";

export function Field({
  label,
  hint,
  type,
  ...input
}: ComponentProps<"input"> & {
  label: string;
  hint?: string | undefined;
}) {
  const id = useId();
  const [error, report] = useState("");
  const [visible, reveal] = useState(false);
  const secret = type === "password";
  function validate(el: HTMLInputElement) {
    const value = secret ? el.value : el.value.trim();
    const tooShort =
      (el.required || value) && value.length < Math.max(1, el.minLength);
    el.setCustomValidity(
      tooShort
        ? el.minLength > 1
          ? "Enter at least " + el.minLength + " characters."
          : "Enter a value."
        : "",
    );
    report(el.validationMessage);
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          {...input}
          id={id}
          type={secret && visible ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={error || hint ? id + "-help" : undefined}
          onBlur={(e) => validate(e.currentTarget)}
          onInvalid={(e) => validate(e.currentTarget)}
          onInput={(e) => {
            e.currentTarget.setCustomValidity("");
            if (error) report("");
          }}
        />
        {secret && (
          <button
            type="button"
            aria-label={visible ? "Hide characters" : "Show characters"}
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {(hint || error) && (
        <small id={id + "-help"} role={error ? "alert" : undefined}>
          {error || hint}
        </small>
      )}
    </div>
  );
}
