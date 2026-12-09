import Link from "next/link";
export default function NotFound() {
  return (
    <div className="px-4 pt-40 text-center">
      <h1 className="text-4xl font-bold">404</h1>
      <p className="mt-2 text-muted">Ova drama ili stranica ne postoji.</p>
      <Link href="/" className="mt-6 inline-block rounded-md bg-accent px-5 py-2 font-semibold">Natrag na početnu</Link>
    </div>
  );
}
