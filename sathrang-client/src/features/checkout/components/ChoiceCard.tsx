import type { ReactNode } from 'react';

type Props = {
  name: string;
  value: string;
  checked: boolean;
  onSelect: (value: string) => void;
  children: ReactNode;
};

/** A radio button drawn as a card. The whole card is the label, so it is easy to tap. */
export function ChoiceCard({ name, value, checked, onSelect, children }: Props) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-surface-raised p-4 has-checked:border-primary has-checked:bg-surface">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onSelect(value)}
        className="mt-1"
      />
      <span className="block">{children}</span>
    </label>
  );
}
