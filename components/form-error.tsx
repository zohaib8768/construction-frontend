"use client";
import { useEffect, useRef } from "react";

export function FormError({ message, id }: { message: string; id: string }) {
  const element = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (message) element.current?.focus(); }, [message]);
  return message ? <p id={id} ref={element} tabIndex={-1} role="alert" className="error">{message}</p> : null;
}
