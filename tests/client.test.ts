import { describe, expect, it } from "vitest";

import { createClient } from "../src/index";
import { field, logo, withMock } from "./helpers";

const CREATED = '{"public_id":"p1","link":"/post/p1"}';
const ROW = '{"title":"T","slug":"t","body":"B","category":"GUIDE","summary":"","cover":null,"is_featured":false,"is_unlisted":false,"language":"en","updated_at":null,"author":null,"published_at":"2026-12-01T00:00:00"}';

describe("micropost", () => {
  it("sends a form with the token", async () => {
    await withMock(201, CREATED, async (client, seen) => {
      const post = await client.micropost.create({ title: "Hello", body: "First post" });
      expect(post).toEqual({ public_id: "p1", link: "/post/p1" });
      expect([seen.line, seen.token]).toEqual(["POST /api/v1/client/micropost", "test-token"]);
      expect(seen.body).toContain(field("title", "Hello"));
      expect(seen.body).toContain(field("post_type", "TEXT"));
      expect(seen.body).toContain(field("allow_comments", "true"));
      expect(seen.body).toContain(field("is_draft", "false"));
    });
  });

  it("sends a file", async () => {
    await withMock(201, CREATED, async (client, seen) => {
      await client.micropost.create({ title: "Hello", body: "Nice", postType: "MEDIA", file: logo });
      expect(seen.body).toContain(field("post_type", "MEDIA"));
      expect(seen.body).toContain('name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nabc\r\n');
    });
  });

  it("names the post in the body on delete and vote", async () => {
    await withMock(204, "", async (client, seen) => {
      await client.micropost.delete("p1");
      expect([seen.line, seen.body]).toEqual(["DELETE /api/v1/client/micropost", '{"public_id":"p1"}']);
    });
    await withMock(200, '{"user_voted":true}', async (client, seen) => {
      expect((await client.micropost.vote("p1")).user_voted).toBe(true);
      expect([seen.line, seen.body]).toEqual(["PATCH /api/v1/client/micropost/vote", '{"public_id":"p1"}']);
    });
  });
});

describe("job", () => {
  it("sends the company, the job and the logo", async () => {
    await withMock(201, '{"slug":"dev-acme"}', async (client, seen) => {
      const job = await client.job.createWithCompany({
        companyName: "Acme", companyDescription: "Tools", companyWebsite: "https://acme.example",
        jobTitle: "Dev", jobDescription: "Code", jobHowToApply: "By mail", companyLogo: logo, jobLocation: "HYBRID",
      });
      expect(job.slug).toBe("dev-acme");
      expect(seen.line).toBe("POST /api/v1/client/job");
      expect(seen.body).toContain(field("company_name", "Acme"));
      expect(seen.body).toContain(field("job_location", "HYBRID"));
      expect(seen.body).toContain(field("job_pay_in_cryptocurrency", "false"));
      expect(seen.body).toContain('name="company_logo"; filename="a.png"');
    });
  });

  it("names the job in the body on delete", async () => {
    await withMock(204, "", async (client, seen) => {
      await client.job.delete("dev-acme");
      expect([seen.line, seen.body]).toEqual(["DELETE /api/v1/client/job", '{"slug":"dev-acme"}']);
    });
  });
});

describe("blog", () => {
  it("lists with filters and reads an article without a cover", async () => {
    await withMock(200, `{"list":[${ROW}],"total_list":1,"total_pages":1}`, async (client, seen) => {
      const page = await client.blog.list({ category: "GUIDE", skip: 0, limit: 5 });
      expect(page.list[0]?.cover).toBeNull();
      expect(seen.line).toBe("GET /api/v1/client/admin/blog/list?category=GUIDE&skip=0&limit=5");
    });
  });

  it("gets by slug and gives null when there is none", async () => {
    await withMock(200, ROW, async (client, seen) => {
      expect((await client.blog.get("t"))?.title).toBe("T");
      expect(seen.line).toBe("GET /api/v1/client/admin/blog?slug=t");
    });
    await withMock(200, "null", async (client) => {
      expect(await client.blog.get("none")).toBeNull();
    });
  });
});

it("raises the message of the API with its status", async () => {
  await withMock(401, '{"detail":"USER-API-TOKEN is not valid"}', async (client) => {
    await expect(client.micropost.vote("p1")).rejects.toMatchObject({
      name: "LetitApiError", status: 401, message: "USER-API-TOKEN is not valid",
    });
  });
});

it.skipIf(!process.env.LETIT_TEST_TOKEN)("live smoke, read only", async () => {
  const client = createClient({ apiKey: process.env.LETIT_TEST_TOKEN ?? "" });
  expect((await client.blog.list({ limit: 1 })).total_list).toBeGreaterThanOrEqual(0);
});
