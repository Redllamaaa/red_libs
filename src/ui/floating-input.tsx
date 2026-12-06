import { cn } from "./utils";
import { useId, useState } from "react";

interface FloatingInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function FloatingInput({
  label,
  className,
  id,
  ...props
}: FloatingInputProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const [focused, setFocused] = useState(false);
  const [uncontrolledHasValue, setUncontrolledHasValue] = useState(
    () => !!props.defaultValue,
  );

  const isControlled = props.value !== undefined;
  const hasValue = isControlled
    ? props.value !== "" && props.value !== undefined && props.value !== null
    : uncontrolledHasValue;

  return (
    <div className="relative">
      <input
        id={inputId}
        className={cn(
          "peer w-full px-4 py-3 border rounded-lg bg-transparent outline-none",
          "border-border focus:border-primary transition-colors",
          className,
        )}
        placeholder=" "
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          if (!isControlled) setUncontrolledHasValue(e.target.value !== "");
        }}
        onChange={(e) => {
          if (!isControlled) setUncontrolledHasValue(e.target.value !== "");
          props.onChange?.(e);
        }}
        {...props}
      />
      <label
        htmlFor={inputId}
        className={cn(
          "absolute left-4 top-3 text-muted-foreground transition-all duration-200 pointer-events-none",
          "peer-focus:-top-2.5 peer-focus:left-3 peer-focus:text-xs peer-focus:bg-background peer-focus:px-1",
          "peer-focus:text-primary",
          (focused || hasValue) && "-top-2.5 left-3 text-xs bg-background px-1",
        )}
      >
        {label}
      </label>
    </div>
  );
}
