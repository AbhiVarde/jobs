export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full">
      <div className="max-w-5xl mx-auto py-4 text-center text-sm text-muted-foreground space-y-1">
        <p>© {currentYear} Jobs. All rights reserved.</p>

        <p>
          Built & maintained by{" "}
          <a
            href="https://abhivarde.in"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Abhi Varde
          </a>{" "}
          ·{" "}
          <a
            href="https://github.com/AbhiVarde"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            GitHub
          </a>{" "}
          ·{" "}
          <a
            href="https://x.com/varde_abhi"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            X
          </a>
        </p>
      </div>
    </footer>
  );
}
