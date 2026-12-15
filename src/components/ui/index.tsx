"use client";
import { Component, type ReactNode, type ComponentProps } from "react";
import * as Modal from "@radix-ui/react-dialog";
import * as Tab from "@radix-ui/react-tabs";
export function Button({
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button">) {
  return <button className={"btn " + className} type={type} {...props} />;
}
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={"bg-white border border-line rounded-2xl p-6 " + className}
      {...props}
    />
  );
}
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-paper px-3 py-1 text-sm font-semibold">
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
        <Modal.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Modal.Content
          aria-describedby={undefined}
          className="fixed z-50 left-1/2 top-1/2 -translate-1/2 w-[92%] max-w-md max-h-[90vh] overflow-auto bg-white rounded-xl p-6"
        >
          <Modal.Title className="font-bold text-xl">{title}</Modal.Title>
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
      <Tab.List aria-label={label}>
        {items.map((i) => (
          <Tab.Trigger
            className="p-3 data-[state=active]:underline"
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
      className="fixed bottom-4 right-4 z-50 bg-ink text-white p-4 rounded-lg"
    >
      {children}
      <button className="p-2 underline" onClick={onDismiss}>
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
