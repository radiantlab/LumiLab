import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="grid min-h-0 flex-1 place-content-center gap-2 text-center text-muted-foreground">
      <p>There is no page at this address.</p>
      <Link className="underline hover:text-foreground" href="/pipeline">
        Go to the image generator
      </Link>
    </div>
  );
}
