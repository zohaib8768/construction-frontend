"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
export function Logout() {
  const router = useRouter(); const [error, setError] = useState("");
  return <><button className="subtle" onClick={async () => {
    try { await api("/auth/logout", {method: "POST"}); router.push("/login"); router.refresh(); }
    catch (err) { setError((err as Error).message); }
  }}>Sign out</button>{error && <p role="alert">{error}</p>}</>;
}
