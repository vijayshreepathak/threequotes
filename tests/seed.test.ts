import { expect, it } from "vitest";
import { sql } from "@/lib/db";
import { listRequests } from "@/lib/requests";
import * as rq from "@/lib/requests";
import { DEMO, demoGuide, ensureDemo, topUpDemo } from "@/lib/seed";

it("puts back what the last demo visitor used, and keeps what they made", async () => {
  await ensureDemo();
  const [{ workspace_id: id }] = await sql("select workspace_id from users where email = $1", [DEMO.email]);
  const me = { workspaceId: id, name: "Demo" }, first = await demoGuide(id), count = (await listRequests(id)).length;
  await topUpDemo();
  expect((await listRequests(id)).length).toBe(count);
  await rq.openQuotes(me, first.sealed!);
  await rq.publish(me, first.draft!);
  await rq.createRequest({ ...me, name: "Claude" }, { title: "Made by a reviewer", items: [{ name: "Lamp", quantity: 1 }] });
  await sql("update requests set closes_at = now() - interval '1 day' where status = 'open' and title like 'Laptops%'");
  await Promise.all([topUpDemo(), topUpDemo()]);
  const again = await demoGuide(id);
  expect(again.sealed && again.vendor && again.draft).toBeTruthy();
  expect(again.sealed).not.toBe(first.sealed);
  expect((await listRequests(id)).map((r) => r.title)).toContain("Made by a reviewer");
  expect((await listRequests(id)).length).toBe(count + 4);
});
