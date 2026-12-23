import "./flip7.css";

export default function Flip7Layout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flip7 mx-auto max-w-lg pt-8 pb-[calc(2rem+var(--safe-bottom))] pl-[calc(1rem+var(--safe-left))] pr-[calc(1rem+var(--safe-right))]">
      {children}
    </main>
  );
}
