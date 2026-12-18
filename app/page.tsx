import Link from "next/link";

const bugs = [
  { href: "/bugs/render", label: "Profile (crashes while rendering after a click)" },
  { href: "/bugs/click", label: "Cart (button handler throws)" },
  { href: "/bugs/async", label: "Products (failed fetch, unhandled rejection)" },
  { href: "/bugs/loop", label: "Tags (off-by-one in useEffect)" },
];

export default function Home() {
  return (
    <main>
      <h1>Self-healing shop</h1>
      <p>Each page below has a planted bug. Open one to send a live error to GlitchTip.</p>
      <ul>
        {bugs.map((b) => (
          <li key={b.href}>
            <Link href={b.href}>{b.label}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
