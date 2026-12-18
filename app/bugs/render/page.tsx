"use client";

import { useState } from "react";

type User = { name: string; profile?: { displayName: string } };

const user: User = { name: "ada" };

function Greeting({ user }: { user: User }) {
  return <p>Welcome back, {(user.profile?.displayName ?? user.name).toUpperCase()}</p>;
}

export default function ProfilePage() {
  const [open, setOpen] = useState(false);
  return (
    <main>
      <h1>Profile</h1>
      <button onClick={() => setOpen(true)}>Show profile</button>
      {open && <Greeting user={user} />}
    </main>
  );
}
