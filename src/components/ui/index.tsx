"use client";
import { Component, type ReactNode, type ComponentProps } from "react";
import * as Modal from "@radix-ui/react-dialog";
import * as Tab from "@radix-ui/react-tabs";
const buttonVariants = {
  primary: "btn",
  secondary: "btn-secondary",
  danger: "btn-danger",
  ghost: "btn-ghost",
} as const;
export function Button({
  className = "",
  type = "button",
  variant = "primary",
  ...props
}: ComponentProps<"button"> & {
  variant?: keyof typeof buttonVariants;
}) {
  return (
    <button
      className={buttonVariants[variant] + (className ? " " + className : "")}
      type={type}
      {...props}
    />
  );
}
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={"ui-card " + className} {...props} />;
}
export function Badge({
  children,
  tone,
  className = "",
}: {
  children: ReactNode;
  tone?: "draft" | "in_review" | "changes_requested" | "revision_limit_reached" | "approved";
  className?: string;
}) {
  const toneClass = tone && tone !== "draft" ? ` pill-${tone}` : "";
  return (
    <span className={`pill${toneClass}${className ? " " + className : ""}`}>
      {children}
    </span>
  );
}
export function Dialog({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <Modal.Root>
      <Modal.Trigger className="btn">{label}</Modal.Trigger>
      <Modal.Portal>
        <Modal.Overlay className="fixed inset-0 z-40 bg-(--backdrop)" />
        <Modal.Content
          aria-describedby={undefined}
          className="fixed z-50 left-1/2 top-1/2 -translate-1/2 w-[92%] max-w-lg max-h-[90dvh] overflow-auto ui-card shadow-(--pop)"
        >
          <Modal.Title className="font-medium text-xl">{title}</Modal.Title>
          {children}
          <Modal.Close className="btn">Close</Modal.Close>
        </Modal.Content>
      </Modal.Portal>
    </Modal.Root>
  );
}
export function Tabs({
  items,
  label,
}: {
  items: { label: string; content: ReactNode }[];
  label: string;
}) {
  return (
    <Tab.Root defaultValue={items[0]?.label ?? ""}>
      <Tab.List aria-label={label} className="flex flex-wrap gap-2">
        {items.map((i) => (
          <Tab.Trigger
            className="min-h-11 rounded-full px-4 text-sm font-medium hover:bg-surface data-[state=active]:bg-ink data-[state=active]:text-raised"
            key={i.label}
            value={i.label}
          >
            {i.label}
          </Tab.Trigger>
        ))}
      </Tab.List>
      {items.map((i) => (
        <Tab.Content key={i.label} value={i.label}>
          {i.content}
        </Tab.Content>
      ))}
    </Tab.Root>
  );
}
export function Toast({
  children,
  onDismiss,
}: {
  children: ReactNode;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 max-w-[calc(100%-2rem)] z-50 bg-ink text-raised px-4 py-2 shadow-(--pop) rounded-(--card-radius)"
    >
      {children}
      <button className="min-h-11 px-2 underline focus-visible:outline-signal" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
export class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div role="alert">
        This section couldn’t load.{" "}
        <Button onClick={() => this.setState({ failed: false })}>
          Try again
        </Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
