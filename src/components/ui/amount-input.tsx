"use client";

import { useRef, type ChangeEvent, type ComponentProps } from "react";
import { groupAmount, ungroupAmount, amountCaret } from "@/lib/amount-input";
import { Input } from "./input";

type Props = Omit<ComponentProps<typeof Input>, "onChange" | "value" | "defaultValue"> & {
  whole?: boolean;
  signed?: boolean;
  grouped?: boolean;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

export function AmountInput({
  name,
  value,
  defaultValue,
  onValueChange,
  disabled,
  form,
  maxLength,
  whole = false,
  signed = false,
  grouped = !whole,
  ...props
}: Props) {
  const submitted = useRef<HTMLInputElement>(null);
  const controlled = value !== undefined;
  const lastValue = useRef(defaultValue ?? "");
  const display = grouped ? groupAmount : (raw: string) => raw;

  function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const typed = input.value;
    const ungrouped = grouped ? ungroupAmount(typed) : typed;
    const allowed = whole ? /^\d*$/ : signed ? /^-?\d*(?:\.\d*)?$/ : /^\d*(?:\.\d*)?$/;
    const positionAfterEdit = input.selectionStart ?? typed.length;
    if (!allowed.test(ungrouped)) {
      const previous = display(value ?? submitted.current?.value ?? lastValue.current);
      const position = Math.max(0, positionAfterEdit - Math.max(0, typed.length - previous.length));
      input.value = previous;
      input.setSelectionRange(position, position);
      return;
    }
    const formatted = display(ungrouped);

    if (typed !== formatted) {
      const prefix = typed.slice(0, positionAfterEdit);
      const native = event.nativeEvent as InputEvent;
      const offset = prefix.replaceAll(",", "").length;
      const position = amountCaret(formatted, offset, native.inputType === "deleteContentForward");
      input.value = formatted;
      input.setSelectionRange(position, position);
    }

    lastValue.current = ungrouped;
    if (submitted.current && !controlled) submitted.current.value = ungrouped;
    onValueChange?.(ungrouped);
  }

  return (
    <>
      <Input
        {...props}
        type="text"
        inputMode={whole ? "numeric" : "decimal"}
        disabled={disabled}
        form={form}
        maxLength={
          maxLength === undefined || !grouped
            ? maxLength
            : maxLength + Math.floor((maxLength - 1) / 3)
        }
        value={controlled ? display(value) : undefined}
        defaultValue={controlled ? undefined : display(defaultValue ?? "")}
        onChange={change}
      />
      {name && (
        <input
          type="text"
          hidden
          readOnly
          name={name}
          disabled={disabled}
          form={form}
          ref={submitted}
          value={controlled ? ungroupAmount(value) : undefined}
          defaultValue={controlled ? undefined : ungroupAmount(defaultValue ?? "")}
        />
      )}
    </>
  );
}
