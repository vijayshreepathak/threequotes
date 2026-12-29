/** Same shapes as the page that's coming, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <>
      <div className="bar ink carbon" style={{ height: "calc(4rem + 1px)" }} />
      <main className="wrap" aria-busy="true" aria-label="Loading">
        <div className="bone" style={{ height: "2.2rem", width: "13rem", margin: "2.5rem 0 1.5rem" }} />
        <div className="bone" style={{ height: "19rem" }} />
      </main>
    </>
  );
}
