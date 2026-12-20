"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_DIVISIONS,
  initialRequests,
  initialUsers,
  nextNomor,
  today,
  type TrialRequest,
  type TrialUser,
} from "@/lib/demo";
import { SignInScreen, SignUpScreen, type SignUpPayload } from "./AuthScreens";
import Dashboard from "./Dashboard";
import type { NewRequestDraft } from "./RequestForm";

export type TrialScreen = "signin" | "signup" | "app";

export default function TrialApp({ initialScreen }: { initialScreen: TrialScreen }) {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<TrialScreen>(initialScreen);
  const [users, setUsers] = useState<TrialUser[]>(initialUsers);
  const [requests, setRequests] = useState<TrialRequest[]>(initialRequests);
  const [divisions, setDivisions] = useState<string[]>(DEFAULT_DIVISIONS);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 text-sm text-white/50">
        Memuat mode trial…
      </div>
    );
  }

  const currentUser = sessionId ? (users.find((u) => u.id === sessionId) ?? null) : null;

  function handleSignIn(identifier: string, password: string): string | null {
    const key = identifier.trim().toLowerCase();
    if (!key) return "Masukkan username atau email.";
    const found = users.find(
      (u) => u.username.toLowerCase() === key || u.email.toLowerCase() === key,
    );
    if (!found) return "Akun tidak ditemukan. Periksa username/email, atau buat akun baru.";
    if (found.password && found.password !== password) return "Password salah.";
    setSessionId(found.id);
    setScreen("app");
    return null;
  }

  function handleQuickLogin(username: string) {
    const found = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!found) return;
    setSessionId(found.id);
    setScreen("app");
  }

  function handleSignUp(payload: SignUpPayload): string | null {
    const uname = payload.username.trim();
    const email = payload.email.trim();
    if (users.some((u) => u.username.toLowerCase() === uname.toLowerCase())) {
      return "Username sudah dipakai. Pilih username lain.";
    }
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      return "Email sudah terdaftar. Gunakan email lain atau Sign In.";
    }
    const newUser: TrialUser = {
      id: `u-${Date.now()}`,
      nama: payload.nama || uname,
      username: uname,
      email,
      division: payload.division,
      role: payload.role,
      password: payload.password,
      signatureName: payload.signatureName,
      financeSameAsHRD: payload.financeSameAsHRD,
      access: {},
    };
    setUsers((prev) => [...prev, newUser]);
    setSessionId(newUser.id);
    setScreen("app");
    return null;
  }

  function handleLogout() {
    setSessionId(null);
    setScreen("signin");
  }

  function updateUser(id: string, patch: Partial<TrialUser>) {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  }

  function updateRequest(id: string, patch: Partial<TrialRequest>) {
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function addRequest(draft: NewRequestDraft) {
    if (!currentUser) return;
    const dateIso = today();
    const owner = currentUser;
    setRequests((prev) => {
      const req: TrialRequest = {
        id: `r-${Date.now()}`,
        no: nextNomor(prev, draft.kategori, dateIso),
        ownerUsername: owner.username,
        nama: owner.nama,
        divisi: owner.division,
        kategori: draft.kategori,
        keperluan: draft.keperluan,
        nik: draft.nik,
        tanggalPengeluaran: draft.tanggalPengeluaran,
        nominal: draft.items.reduce((sum, it) => sum + it.nominal, 0),
        status: "pending_hrd",
        tanggal: dateIso,
        items: draft.items,
      };
      return [req, ...prev];
    });
  }

  function addDivision(name: string): string | null {
    const clean = name.trim();
    if (!clean) return "Nama divisi tidak boleh kosong.";
    if (divisions.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      return "Divisi tersebut sudah ada.";
    }
    setDivisions((prev) => [...prev, clean]);
    return null;
  }

  function removeDivision(name: string) {
    setDivisions((prev) => prev.filter((d) => d !== name));
  }

  if (screen === "app" && currentUser) {
    return (
      <Dashboard
        user={currentUser}
        users={users}
        requests={requests}
        divisions={divisions}
        onLogout={handleLogout}
        onUpdateUser={updateUser}
        onUpdateRequest={updateRequest}
        onAddRequest={addRequest}
        onAddDivision={addDivision}
        onRemoveDivision={removeDivision}
      />
    );
  }

  if (screen === "signup") {
    return (
      <SignUpScreen
        divisions={divisions}
        onCreate={handleSignUp}
        onCancel={() => setScreen("signin")}
        onGoSignIn={() => setScreen("signin")}
      />
    );
  }

  return (
    <SignInScreen
      users={users}
      onSignIn={handleSignIn}
      onQuickLogin={handleQuickLogin}
      onGoSignUp={() => setScreen("signup")}
    />
  );
}
